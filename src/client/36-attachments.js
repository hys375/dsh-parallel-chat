/* Parallel Chat — message attachments.
 *
 * Durable image and file references carry no URL: the bytes are read through the
 * retained session (`binding.session.readAttachment`) and turned into a browser URL,
 * exactly the way the main conversation renders its historical images. URLs are
 * cached per session + attachment and revoked when that session leaves the workbench.
 */
function pcAttachmentId(ref) {
  if (!ref || typeof ref !== 'object') return ''
  const value = ref.attachmentId || ref.id || ''
  return typeof value === 'string' ? value : String(value || '')
}

function pcAttachmentName(ref, fallback) {
  if (ref && typeof ref.name === 'string' && ref.name) return ref.name
  if (ref && typeof ref.mediaType === 'string' && ref.mediaType) return ref.mediaType
  return fallback || pcText.attachmentFile
}

function pcFormatBytes(bytes) {
  const value = typeof bytes === 'number' && Number.isFinite(bytes) && bytes >= 0 ? bytes : null
  if (value === null) return ''
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(value < 10 * 1024 ? 1 : 0)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

function pcAttachmentCache() {
  if (!pcRuntime.attachmentUrls) pcRuntime.attachmentUrls = new Map()
  return pcRuntime.attachmentUrls
}

function pcAttachmentCacheKey(sessionId, ref) {
  return `${String(sessionId)}\u0000${pcAttachmentId(ref)}`
}

function pcBytesToBase64(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + chunk))
  }
  try {
    return btoa(binary)
  } catch (error) {
    return ''
  }
}

/** Turn raw attachment bytes into a URL the browser can render. */
function pcAttachmentUrl(bytes, mediaType) {
  try {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined') {
      const copy = Uint8Array.from(bytes)
      return URL.createObjectURL(new Blob([copy.buffer], { type: mediaType }))
    }
  } catch (error) {
    console.error('[parallel-chat] blob URL creation failed', error)
  }
  const base64 = pcBytesToBase64(bytes)
  return base64 ? `data:${mediaType};base64,${base64}` : ''
}

/** Read one attachment through the retained session and cache its browser URL. */
function pcLoadAttachment(sessionId, ref) {
  const key = String(sessionId)
  const id = pcAttachmentId(ref)
  if (!key || !id) return Promise.reject(new Error(pcText.attachmentUnavailable))
  const cache = pcAttachmentCache()
  const cacheKey = pcAttachmentCacheKey(key, ref)
  const cached = cache.get(cacheKey)
  if (cached) return cached.promise
  const entry = { url: '', promise: null, bytes: null, mediaType: '' }
  entry.promise = pcRetain(key)
    .then(binding => {
      const session = binding && binding.session
      if (!session || typeof session.readAttachment !== 'function') {
        throw new Error(pcText.attachmentUnavailable)
      }
      return session.readAttachment(ref)
    })
    .then(result => {
      const value = pcUnwrapRemote(result)
      if (!value || !value.data) throw new Error(pcText.attachmentUnavailable)
      const bytes = value.data instanceof Uint8Array ? value.data : Uint8Array.from(value.data)
      const mediaType = (value.attachment && value.attachment.mediaType) || ref.mediaType || 'application/octet-stream'
      const url = pcAttachmentUrl(bytes, mediaType)
      if (!url) throw new Error(pcText.attachmentUnavailable)
      entry.url = url
      entry.bytes = bytes
      entry.mediaType = mediaType
      return url
    })
    .catch(error => {
      cache.delete(cacheKey)
      throw error
    })
  cache.set(cacheKey, entry)
  return entry.promise
}

/** Revoke every cached attachment URL of one session (called when its window leaves). */
function pcReleaseAttachmentUrls(sessionId) {
  const prefix = `${String(sessionId)}\u0000`
  const cache = pcAttachmentCache()
  for (const [key, entry] of Array.from(cache.entries())) {
    if (!key.startsWith(prefix)) continue
    cache.delete(key)
    if (!entry || !entry.url) continue
    try {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function' && entry.url.startsWith('blob:')) {
        URL.revokeObjectURL(entry.url)
      }
    } catch (error) {
      /* revoking a dead URL is harmless */
    }
  }
}

/** Load one attachment for rendering; returns `{ url, error, loading }`. */
function pcUseAttachment(sessionId, ref) {
  const id = pcAttachmentId(ref)
  const [state, setState] = React.useState({ url: '', error: null, loading: Boolean(id) })
  React.useEffect(() => {
    if (!id) {
      setState({ url: '', error: null, loading: false })
      return () => {}
    }
    let cancelled = false
    const cached = pcAttachmentCache().get(pcAttachmentCacheKey(String(sessionId), ref))
    if (cached && cached.url) {
      setState({ url: cached.url, error: null, loading: false })
      return () => {
        cancelled = true
      }
    }
    setState({ url: '', error: null, loading: true })
    pcLoadAttachment(String(sessionId), ref)
      .then(url => {
        if (!cancelled) setState({ url, error: null, loading: false })
      })
      .catch(error => {
        if (!cancelled) setState({ url: '', error: error instanceof Error ? error : new Error(pcErrorMessage(error)), loading: false })
      })
    return () => {
      cancelled = true
    }
  }, [String(sessionId), id])
  return state
}

/** Save one attachment to disk through a temporary anchor. */
function pcDownloadAttachment(sessionId, ref) {
  return pcLoadAttachment(String(sessionId), ref).then(url => {
    const entry = pcAttachmentCache().get(pcAttachmentCacheKey(String(sessionId), ref))
    const name = pcAttachmentName(ref)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = name
    anchor.rel = 'noreferrer'
    anchor.style.display = 'none'
    if (entry && entry.bytes) {
      try {
        const blob = new Blob([Uint8Array.from(entry.bytes).buffer], { type: entry.mediaType || 'application/octet-stream' })
        anchor.href = URL.createObjectURL(blob)
        const blobUrl = anchor.href
        document.body.appendChild(anchor)
        anchor.click()
        document.body.removeChild(anchor)
        setTimeout(() => {
          try {
            URL.revokeObjectURL(blobUrl)
          } catch (error) {
            /* already gone */
          }
        }, 4000)
        return true
      } catch (error) {
        /* fall through to the cached object URL */
      }
    }
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    return true
  })
}

function PcImageAttachment(props) {
  const { sessionId, reference, onPreview } = props
  const state = pcUseAttachment(sessionId, reference)
  const name = pcAttachmentName(reference, pcText.attachmentImage)
  if (state.url) {
    return h(
      'button',
      {
        type: 'button',
        className: 'pc-attachment-image',
        title: `${name} · ${pcText.attachmentImagePreview}`,
        onClick: () => {
          if (typeof onPreview === 'function') onPreview({ url: state.url, name })
          else if (typeof window !== 'undefined' && typeof window.open === 'function') window.open(state.url, '_blank', 'noopener')
        },
      },
      h('img', { src: state.url, alt: name, loading: 'lazy' }),
    )
  }
  return h(
    'span',
    { className: `pc-attachment-file is-image${state.loading ? ' is-loading' : ''}`, title: name },
    h('span', { className: 'pc-attachment-glyph' }, '🖼'),
    h('span', { className: 'pc-attachment-body' }, h('span', { className: 'pc-attachment-name' }, name),
      h('span', { className: 'pc-attachment-meta' }, state.error ? pcText.attachmentUnavailable : pcFormatBytes(reference && reference.bytes))),
  )
}

function PcFileAttachment(props) {
  const { sessionId, reference } = props
  const [error, setError] = React.useState(null)
  const name = pcAttachmentName(reference)
  const bytes = reference && reference.bytes
  const meta = [pcFormatBytes(bytes), pcText.attachmentDownload].filter(Boolean).join(' · ')
  function handleClick(event) {
    event.preventDefault()
    setError(null)
    pcDownloadAttachment(sessionId, reference).catch(failure => setError(pcErrorMessage(failure)))
  }
  return h(
    'button',
    {
      type: 'button',
      className: `pc-attachment-file${error ? ' is-error' : ''}`,
      title: error || `${name} — ${pcText.attachmentDownload}`,
      onClick: handleClick,
    },
    h('span', { className: 'pc-attachment-glyph' }, '📄'),
    h(
      'span',
      { className: 'pc-attachment-body' },
      h('span', { className: 'pc-attachment-name' }, name),
      h('span', { className: 'pc-attachment-meta' }, error || meta),
    ),
    error ? null : h('span', { className: 'pc-attachment-download', 'aria-hidden': 'true' }, '⤓'),
  )
}

function PcAttachmentList(props) {
  const items = Array.isArray(props.items) ? props.items : []
  if (!items.length) return null
  return h(
    'div',
    { className: 'pc-attachments' },
    items.map((item, index) => h(
      'div',
      { key: `attachment-${index}`, className: 'pc-attachment' },
      item.kind === 'image'
        ? h(PcImageAttachment, { sessionId: props.sessionId, reference: item.ref, onPreview: props.onPreview })
        : h(PcFileAttachment, { sessionId: props.sessionId, reference: item.ref }),
    )),
  )
}
