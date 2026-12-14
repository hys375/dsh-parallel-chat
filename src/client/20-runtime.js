/* Parallel Chat — runtime bridge to DSH client services.
 *
 * Everything here talks only to documented services: `sessions` (fork / retain /
 * prompt / cancel / rename), `uiConversation` (assembled chat snapshots) and
 * `uiWorkspace` (navigate to a session in the main column). Retained references are
 * owned by this module and released when a chat leaves the workbench.
 */
const pcRuntime = {
  ctx: null,
  services: Object.create(null),
  /** sessionId → { ref, binding, error } */
  refs: new Map(),
  /** sessionId → ConversationBinding | null */
  conversationBindings: new Map(),
  /** The conversation header entry node, used to measure the docked pane. */
  headerAnchor: null,
}

function pcService(name) {
  const cached = pcRuntime.services[name]
  if (cached) return cached
  const ctx = pcRuntime.ctx
  if (!ctx) return null
  try {
    const value = ctx.get(name)
    if (value) {
      pcRuntime.services[name] = value
      return value
    }
  } catch (error) {
    console.error(`[parallel-chat] service "${name}" is not available`, error)
  }
  return null
}

function pcAttachRuntime(ctx) {
  pcRuntime.ctx = ctx
  for (const name of Object.keys(pcRuntime.services)) delete pcRuntime.services[name]
  for (const name of ['sessions', 'uiConversation', 'uiWorkspace']) pcService(name)
  pcRuntime.conversationBindings.clear()
}

function pcErrorMessage(error) {
  if (!error) return 'unknown error'
  if (typeof error === 'string') return error
  if (typeof error.message === 'string' && error.message) return error.message
  if (typeof error.reason === 'string' && error.reason) return error.reason
  try {
    return JSON.stringify(error)
  } catch (nested) {
    return String(error)
  }
}

/** Unwrap a remote result envelope into a value or a thrown error. */
function pcUnwrapRemote(result) {
  if (result && typeof result === 'object' && 'ok' in result) {
    if (result.ok === false) throw new Error(pcErrorMessage(result.error))
    return result.value
  }
  return result
}

function pcRetainedEntry(sessionId) {
  return pcRuntime.refs.get(String(sessionId)) || null
}

function pcRetainedBinding(sessionId) {
  const entry = pcRetainedEntry(sessionId)
  return entry && entry.binding ? entry.binding : null
}

/** The live SessionReference we hold for a child session (what SessionProvider wants). */
function pcSessionReference(sessionId) {
  const entry = pcRetainedEntry(sessionId)
  return entry && entry.ref ? entry.ref : null
}

/** Session ids the client currently knows about, or null when the list is not ready. */
function pcKnownSessionIds(sessions) {
  try {
    const list = sessions && sessions.list
    const snapshot = typeof list.getSnapshot === 'function' ? list.getSnapshot() : list
    const byId = snapshot && snapshot.byId ? snapshot.byId : null
    if (!byId || typeof byId !== 'object') return null
    const ids = Object.keys(byId)
    return ids.length ? new Set(ids) : null
  } catch (error) {
    return null
  }
}

function pcIsUnknownSession(error) {
  const text = pcErrorMessage(error).toLowerCase()
  return text.includes('unknown session') || text.includes('session not found')
}

/**
 * Own a client-side session reference (loading its history once) and return the binding.
 * Repeated calls for the same session reuse one reference.
 */
async function pcRetain(sessionId) {
  const key = String(sessionId)
  if (!key) throw new Error(pcText.serviceUnavailable)
  const existing = pcRuntime.refs.get(key)
  if (existing) {
    if (existing.error) throw existing.error
    return existing.binding
  }
  const sessions = pcService('sessions')
  if (!sessions) throw new Error(pcText.serviceUnavailable)
  let reference = null
  /* DSH 0.3 only computes the Conversation (and the `chat` target it backs) for references
     that retain the owner-declared `conversation` facet; omitting it yields an empty transcript. */
  const retainOptions = { source: 'controllerOperation', facets: { conversation: true } }
  try {
    reference = sessions.retain(key, retainOptions)
  } catch (error) {
    if (pcIsUnknownSession(error)) {
      // The session may just not be listed yet (a fresh fork); refresh once before giving up.
      try {
        if (typeof sessions.refresh === 'function') await sessions.refresh()
      } catch (refreshError) {
        /* keep the original failure */
      }
      try {
        reference = sessions.retain(key, retainOptions)
      } catch (retryError) {
        const failure = pcIsUnknownSession(retryError)
          ? new Error(`${pcText.windowUnavailable}: ${pcText.sessionGone}`)
          : new Error(`${pcText.windowUnavailable}: ${pcErrorMessage(retryError)}`)
        throw failure
      }
    } else {
      throw new Error(`${pcText.windowUnavailable}: ${pcErrorMessage(error)}`)
    }
  }
  const entry = { ref: reference, binding: reference.binding || null, error: null }
  pcRuntime.refs.set(key, entry)
  if (!entry.binding) {
    try {
      entry.binding = await reference.ready
    } catch (error) {
      entry.error = new Error(`${pcText.windowUnavailable}: ${pcErrorMessage(error)}`)
      throw entry.error
    }
  }
  if (!entry.binding) {
    entry.error = new Error(pcText.windowUnavailable)
    throw entry.error
  }
  return entry.binding
}

function pcRelease(sessionId) {
  const key = String(sessionId)
  const entry = pcRuntime.refs.get(key)
  pcRuntime.conversationBindings.delete(key)
  pcReleaseAttachmentUrls(key)
  if (!entry) return
  pcRuntime.refs.delete(key)
  try {
    if (entry.ref && typeof entry.ref.release === 'function') entry.ref.release()
  } catch (error) {
    console.error('[parallel-chat] releasing a session reference failed', error)
  }
}

function pcReleaseAll() {
  for (const key of Array.from(pcRuntime.refs.keys())) pcRelease(key)
}

/**
 * Warm only the windows the user will actually see at startup. Closed chats load on demand
 * (their window mounting calls pcRetain), so a big workbench no longer pays for every
 * session's transcript right after a reload.
 */
function pcWarmRestoredChildren() {
  const state = pcGetState()
  const known = pcKnownSessionIds(pcService('sessions'))
  for (const child of state.children) {
    if (pcIsPendingId(child.id) || child.pending === true) continue
    if (known && !known.has(child.id)) {
      console.warn(`[parallel-chat] restored session ${child.id} is no longer known to DSH`)
      pcUpdateChild(child.id, { stale: true })
      continue
    }
    const record = state.windows[child.id]
    if (!record || record.open !== true) continue
    pcRetain(child.id).catch(error => {
      console.error(`[parallel-chat] restored session ${child.id} could not be loaded`, error)
    })
  }
}

/**
 * Fork the given (or currently open) conversation into an independent child session.
 * Falls back to the newest completed turn prefix, which is DSH's native fork boundary.
 */
async function pcCreateParallelChat(sourceSessionId) {
  const sessions = pcService('sessions')
  if (!sessions) throw new Error(pcText.serviceUnavailable)
  const source = typeof sourceSessionId === 'string' && sourceSessionId
    ? sourceSessionId
    : pcGetState().activeSessionId
  if (!source) throw new Error(pcText.noSource)
  if (pcGetState().children.length >= PC_MAX_CHILDREN) throw new Error(pcText.tooMany)
  const title = pcNextChildName()
  /* Forking copies the whole transcript on the host: for a big conversation that takes a
     moment. Open the window right away with a placeholder child that previews the parent
     (the fork inherits exactly that history), then swap in the real session id. */
  const pendingId = pcNewPendingId()
  pcAddChild({ id: pendingId, parentId: source, title, autoTitle: true, pending: true })
  pcOpenWindow(pendingId)
  let childId = ''
  try {
    /* DSH 0.3 records the child as a side conversation of the source: it stays out of the
       main session list and its lineage is owned by the host (older hosts ignore the field). */
    childId = String(await sessions.fork({ sessionId: source, origin: 'side' }))
  } catch (error) {
    pcRemoveChild(pendingId)
    throw error
  }
  const swapped = pcReplaceChildId(pendingId, childId)
  if (!swapped) {
    // The placeholder was removed while the fork was in flight: keep the chat, just closed.
    pcAddChild({ id: childId, parentId: source, title, autoTitle: true })
    pcCloseWindow(childId)
  }
  // Children stay out of the DSH session list until "open in main view" asks for them.
  pcHideChild(childId)
  pcRenameSession(childId, title, { autoTitle: true }).catch(error => {
    console.error('[parallel-chat] naming the new child failed', error)
  })
  pcRetain(childId).catch(error => {
    console.error('[parallel-chat] new child session could not be loaded', error)
  })
  return pcFindChild(childId)
}

const PC_HIDE_STYLE_ID = 'dsh-parallel-chat-hide'

/**
 * Keep hidden children out of the DSH session list.
 *
 * The list has no filtering hook, so the only reversible seam is a stylesheet of
 * exact row selectors — one rule per hidden id, on rows DSH already marked with
 * `data-row-key="session:<id>"`. Nothing else is styled or removed.
 */
function pcSyncSidebarHiding() {
  if (typeof document === 'undefined' || !document.head) return
  let style = document.getElementById(PC_HIDE_STYLE_ID)
  const ids = Object.keys(pcGetState().hidden || {})
  if (ids.length === 0) {
    if (style) style.remove()
    return
  }
  if (!style) {
    style = document.createElement('style')
    style.id = PC_HIDE_STYLE_ID
    document.head.appendChild(style)
  }
  style.textContent = ids
    .map(id => '[data-row-key="session:' + String(id).replace(/["\\]/g, '') + '"]{display:none}'
    )
    .join('\n')
}

function pcClearSidebarHiding() {
  if (typeof document === 'undefined' || !document.head) return
  const style = document.getElementById(PC_HIDE_STYLE_ID)
  if (style) style.remove()
}

/** Next default child label: "子对话 N" / "Chat N", numbered after the highest sibling. */
function pcNextChildName() {
  const base = pcText.childName || 'Chat'
  let highest = 0
  const pattern = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*(\\d+)$')
  for (const child of pcGetState().children) {
    const match = pattern.exec(String(child.title || ''))
    if (match) highest = Math.max(highest, Number(match[1]) || 0)
  }
  return base + ' ' + (highest + 1)
}

/** First usable line of a prompt, trimmed to a short session title. */
function pcTitleFromPrompt(text) {
  const first = String(text == null ? '' : text)
    .split(/\r?\n/)
    .map(line => line.trim())
    .find(line => line.length > 0)
  if (!first) return ''
  return first.length > 24 ? first.slice(0, 23) + '…' : first
}

/**
 * Name an auto-named child after its first own question. Forked turns are skipped:
 * the first snapshot records how many user turns arrived with the fork, and only a
 * later user message may name the child.
 */
function pcMaybeAutoTitle(sessionId, messages, ready) {
  const child = pcFindChild(String(sessionId))
  if (!child || child.autoTitle !== true) return
  /* DSH 0.3 reports an empty transcript until the retained conversation has loaded; seeding
     from that transient empty list would later let an inherited user turn rename the child. */
  if (ready === false) return
  const list = Array.isArray(messages) ? messages : []
  const users = list.filter(message => message && message.role === 'user')
  if (typeof child.seedUsers !== 'number') {
    pcUpdateChild(child.id, { seedUsers: users.length })
    return
  }
  if (users.length <= child.seedUsers) return
  const title = pcTitleFromPrompt(users[child.seedUsers].text)
  if (!title) return
  pcRenameSession(child.id, title).catch(error => {
    console.error('[parallel-chat] auto naming failed', error)
  })
  pcUpdateChild(child.id, { autoTitle: false })
}

async function pcSendMessage(sessionId, text, attachments) {
  const trimmed = String(text == null ? '' : text).trim()
  const parts = []
  const list = Array.isArray(attachments) ? attachments : []
  for (const item of list) {
    if (!item) continue
    if (item.receiptId) parts.push({ type: 'file', receiptId: item.receiptId })
    else if (item.kind === 'image' && item.data) {
      parts.push({ type: 'image', mediaType: item.mediaType, data: item.data, name: item.name })
    }
  }
  if (trimmed) parts.push({ type: 'text', text: trimmed })
  if (parts.length === 0) return null
  const binding = await pcRetain(sessionId)
  const result = await binding.session.prompt(parts, 'queue')
  pcUnwrapRemote(result)
  return result
}

/** Upload one picked file for this session and describe it as a prompt content part. */
async function pcUploadAttachment(sessionId, file) {
  const service = pcService('fileUpload')
  if (!service) throw new Error(pcText.uploadUnavailable)
  const isImage = typeof file.type === 'string' && file.type.startsWith('image/')
  if (isImage && typeof service.uploadImage === 'function') {
    const value = pcUnwrapRemote(await service.uploadImage(String(sessionId), file, file.type, file.name))
    const receiptId = value && value.receiptId ? value.receiptId : null
    if (receiptId) return { kind: 'file', receiptId, name: file.name }
    return { kind: 'image', mediaType: file.type, data: await pcFileBase64(file), name: file.name }
  }
  if (typeof service.upload !== 'function') throw new Error(pcText.uploadUnavailable)
  const value = pcUnwrapRemote(await service.upload(String(sessionId), file, file.name))
  const receiptId = value && value.receiptId ? value.receiptId : null
  if (!receiptId) throw new Error(pcText.uploadUnavailable)
  return { kind: 'file', receiptId, name: file.name }
}

function pcFileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error || new Error('read failed'))
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.readAsDataURL(file)
  })
}

async function pcStopSession(sessionId) {
  const binding = await pcRetain(sessionId)
  pcUnwrapRemote(await binding.session.cancel())
}

async function pcRenameSession(sessionId, title, options) {
  const trimmed = String(title == null ? '' : title).trim()
  if (!trimmed) return
  const binding = await pcRetain(sessionId)
  pcUnwrapRemote(await binding.session.rename(trimmed))
  // A default name stays replaceable by the first question; a user rename does not.
  const autoTitle = Boolean(options && options.autoTitle === true)
  pcUpdateChild(String(sessionId), { title: trimmed, autoTitle })
}

/**
 * Hand one chat over to the main conversation column: the child returns to the DSH
 * session list and leaves the workbench, so it no longer shows a parallel window.
 */
function pcOpenInMain(sessionId) {
  const workspace = pcService('uiWorkspace')
  if (!workspace || typeof workspace.openSession !== 'function') {
    throw new Error(pcText.serviceUnavailable)
  }
  const key = String(sessionId)
  // Opening the conversation in the main column also restores it to the session list.
  pcShowChild(key)
  workspace.openSession(sessionId)
  pcDetachChild(key)
}

/** Drop one chat from the workbench; its session lives on in the main column. */
function pcDetachChild(sessionId) {
  const key = String(sessionId)
  if (!pcFindChild(key)) return
  pcRemoveChild(key)
  // Release our retained view only after React has unmounted the window's provider.
  setTimeout(() => pcRelease(key), 0)
  pcNotify(pcText.detached)
}

async function pcArchiveSession(sessionId) {
  const workspace = pcService('uiWorkspace')
  if (!workspace || typeof workspace.archiveSession !== 'function') {
    throw new Error(pcText.serviceUnavailable)
  }
  try {
    await workspace.archiveSession(sessionId)
  } catch (error) {
    // DSH refuses to archive a session that still has activity; stop it first, as the UI does.
    const code = error && error.rpcError ? error.rpcError.code : ''
    if (code !== 'workspace/session-active') throw error
    await workspace.archiveSession(sessionId, { stopActivity: true })
  }
}

/** Remove one chat from the workbench: close its window, release the reference. */
function pcDropChild(sessionId, options) {
  const key = String(sessionId)
  pcRelease(key)
  pcRemoveChild(key)
  if (options && options.archive) {
    pcArchiveSession(key).catch(error => {
      console.error('[parallel-chat] archiving the session failed', error)
    })
  }
}

async function pcCopyText(text) {
  const value = String(text == null ? '' : text)
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch (error) {
    console.error('[parallel-chat] clipboard write failed', error)
  }
  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', 'readonly')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(area)
    return copied
  } catch (error) {
    console.error('[parallel-chat] clipboard fallback failed', error)
    return false
  }
}

/** Live title/state of a session in the Host catalog, when the row is known there. */
function pcSessionRow(sessionId) {
  const sessions = pcService('sessions')
  if (!sessions || !sessions.list) return null
  try {
    const snapshot = sessions.list.getSnapshot ? sessions.list.getSnapshot() : sessions.list.get()
    const row = snapshot && snapshot.byId ? snapshot.byId[String(sessionId)] : null
    return row || null
  } catch (error) {
    return null
  }
}

function pcSessionLabel(child) {
  if (child.title) return child.title
  const row = pcSessionRow(child.id)
  if (row && (row.title || row.displayTitle)) return row.title || row.displayTitle
  return pcText.unnamed
}

function pcParentLabel(child) {
  if (!child.parentId) return ''
  const row = pcSessionRow(child.parentId)
  if (row && (row.title || row.displayTitle)) return row.title || row.displayTitle
  return ''
}
