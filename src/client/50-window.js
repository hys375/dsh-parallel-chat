/* Parallel Chat — one conversation window (floating or docked into the chat area). */

/** The eight resize handles: four edges and four corners. */
const PC_RESIZE_DIRECTIONS = ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se']

function pcClampPosition(geometry) {
  const { width, height } = pcViewport()
  const maxX = Math.max(0, width - Math.max(220, geometry.w) - 4)
  const maxY = Math.max(0, height - 44)
  return {
    x: Math.max(0, Math.min(geometry.x, maxX)),
    y: Math.max(0, Math.min(geometry.y, maxY)),
  }
}

function pcClampGeometry(geometry) {
  const { width, height } = pcViewport()
  const w = Math.max(300, Math.min(geometry.w, Math.max(300, width - 24)))
  const h = Math.max(200, Math.min(geometry.h, Math.max(200, height - 24)))
  const position = pcClampPosition({ x: geometry.x, y: geometry.y, w, h })
  return { x: position.x, y: position.y, w, h }
}

/**
 * Resize one floating window from an edge or corner, keeping it at least
 * 300x200, inside the viewport, and anchored to the opposite edge.
 */
function pcResizeGeometry(base, direction, dx, dy) {
  const { width: viewportWidth, height: viewportHeight } = pcViewport()
  const minWidth = 300
  const minHeight = 200
  const maxWidth = Math.max(minWidth, viewportWidth - 24)
  const maxHeight = Math.max(minHeight, viewportHeight - 24)
  const dir = String(direction || 'se')
  let { x, y, w, h } = base

  if (dir.includes('e')) w = base.w + dx
  if (dir.includes('s')) h = base.h + dy
  if (dir.includes('w')) {
    w = base.w - dx
    x = base.x + dx
  }
  if (dir.includes('n')) {
    h = base.h - dy
    y = base.y + dy
  }

  if (w < minWidth) {
    if (dir.includes('w')) x -= minWidth - w
    w = minWidth
  }
  if (h < minHeight) {
    if (dir.includes('n')) y -= minHeight - h
    h = minHeight
  }
  if (w > maxWidth) {
    if (dir.includes('w')) x += w - maxWidth
    w = maxWidth
  }
  if (h > maxHeight) {
    if (dir.includes('n')) y += h - maxHeight
    h = maxHeight
  }

  /* Never let a resize push the title bar off screen. */
  x = Math.max(0, Math.min(x, Math.max(0, viewportWidth - 160)))
  y = Math.max(0, Math.min(y, Math.max(0, viewportHeight - 44)))
  return { x, y, w, h }
}

/**
 * The conversation header band the plugin's entry lives in.
 * Docking uses its rectangle, so the dock follows the sidebar collapse and resize.
 */
function pcHeaderBandRect(anchor) {
  let node = anchor
  let band = null
  const viewportWidth = window.innerWidth || 0
  for (let depth = 0; node && depth < 8; depth += 1) {
    const rect = node.getBoundingClientRect()
    if (rect && rect.width > 320 && rect.height > 0 && rect.height < 160) {
      band = rect
      if (viewportWidth && rect.width > viewportWidth * 0.82) break
    }
    node = node.parentElement
  }
  return band
}

/** Bounding rect of the first visible element matching `selector`, or null. */
function pcVisibleRect(selector, minWidth, minHeight) {
  const nodes = document.querySelectorAll(selector)
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    const rect = node.getBoundingClientRect()
    if (rect && rect.width >= (minWidth || 1) && rect.height >= (minHeight || 1)) return rect
  }
  return null
}

/**
 * The conversation pane rectangle, in viewport coordinates, excluding the session header row and
 * the app chrome: the scroll body plus the composer, which is the region the chat actually owns.
 * Windows are `position: fixed`, so these numbers go straight into left/top/width/height.
 */
function pcDockGeometry() {
  const viewportWidth = window.innerWidth || 0
  const viewportHeight = window.innerHeight || 0
  const pane = pcVisibleRect('[data-conversation-content][data-conversation-region="chat"]', 200, 160)
  const scroll = pane ? null : pcVisibleRect('[data-conversation-scroll]', 200, 120)
  const composer = scroll ? pcVisibleRect('[data-composer-seat]', 200, 24) : null
  let region = null
  if (pane) {
    region = { left: pane.left, top: pane.top, width: pane.width, height: pane.height }
  } else if (scroll) {
    const bottom = composer ? Math.max(scroll.bottom, composer.bottom) : scroll.bottom
    region = { left: scroll.left, top: scroll.top, width: scroll.width, height: Math.max(160, bottom - scroll.top) }
  } else {
    region = {
      left: Math.max(0, Math.round(viewportWidth * 0.06)),
      top: Math.max(0, Math.round(viewportHeight * 0.08)),
      width: Math.max(320, Math.round(viewportWidth * 0.88)),
      height: Math.max(240, Math.round(viewportHeight * 0.84)),
    }
  }
  const left = Math.max(0, Math.min(region.left, viewportWidth - 280))
  const top = Math.max(0, Math.min(region.top, viewportHeight - 220))
  return {
    left,
    top,
    width: Math.max(280, Math.min(region.width, viewportWidth - left)),
    height: Math.max(220, Math.min(region.height, viewportHeight - top)),
  }
}

function PcThinking(props) {
  return h(
    'div',
    { className: `pc-thinking${props.active ? '' : ' is-done'}` },
    h('span', { className: 'pc-thinking-label' }, props.label || pcText.thinking),
    h('span', { className: 'pc-thinking-dots' }, h('i'), h('i'), h('i')),
  )
}

function PcReasoning(props) {
  const text = typeof props.text === 'string' ? props.text : ''
  const tools = Array.isArray(props.tools) ? props.tools : []
  const [open, setOpen] = React.useState(false)
  const hasBody = Boolean(text) || tools.length > 0
  if (!hasBody) return null
  const label = text ? pcText.reasoning : `${pcText.toolCall} (${tools.length})`
  return h(
    'div',
    { className: `pc-reasoning${open ? ' is-open' : ''}` },
    h(
      'button',
      {
        type: 'button',
        className: 'pc-reasoning-toggle',
        onClick: () => setOpen(!open),
        'aria-expanded': open ? 'true' : 'false',
      },
      h('span', { className: 'pc-reasoning-chevron' }, open ? '▾' : '▸'),
      h('span', { className: 'pc-reasoning-label' }, label),
      text && tools.length > 0 ? h('span', { className: 'pc-reasoning-count' }, `${tools.length}`) : null,
      props.streaming ? h(PcThinking, { active: true, label: '' }) : null,
    ),
    open
      ? h(
          'div',
          { className: 'pc-reasoning-body' },
          text ? h('div', { className: 'pc-reasoning-text' }, text) : null,
          tools.length
            ? h(
                'div',
                { className: 'pc-message-tools' },
                tools.map((name, index) =>
                  h('span', { key: `${name}-${index}`, className: 'pc-tool-chip' }, `${pcText.toolCall}: ${name}`),
                ),
              )
            : null,
        )
      : null,
  )
}

function PcMessageBubble(props) {
  const message = props.message
  const role = message.role === 'user' ? 'user' : message.role === 'notice' ? 'notice' : 'assistant'
  const attachments = Array.isArray(message.attachments) ? message.attachments : []
  const text = typeof message.text === 'string' ? message.text : ''
  const reasoning = typeof message.reasoning === 'string' ? message.reasoning : ''
  const tools = Array.isArray(message.tools) ? message.tools : []
  const thinking = role === 'assistant' && !text && !reasoning && !tools.length
  // Markdown is parsed per text value: streaming re-renders only when the text changes.
  const content = React.useMemo(() => (role === 'notice' ? [text] : pcRenderMarkdown(text)), [text, role])
  return h(
    'article',
    {
      className: `pc-turn is-${role}${message.streaming ? ' is-streaming' : ''}`,
      'data-parallel-chat-message': message.id || '',
    },
    h(
      'div',
      { className: 'pc-turn-bubble' },
      reasoning || tools.length
        ? h(PcReasoning, {
            text: reasoning,
            tools,
            streaming: message.streaming === true && !text,
          })
        : null,
      text
        ? h('div', { className: `pc-message-text${role === 'notice' ? ' is-plain' : ''}` }, content)
        : null,
      message.streaming && !text && !reasoning && !tools.length ? h(PcThinking, { active: true }) : null,
      thinking && !message.streaming ? h(PcThinking, { active: false, label: pcText.emptyAnswer }) : null,
      attachments.length
        ? h(PcAttachmentList, { sessionId: props.sessionId, items: attachments, onPreview: props.onPreview })
        : null,
      message.interrupted ? h('span', { className: 'pc-message-flag' }, pcText.statusStopped || '⏹') : null,
    ),
  )
}

function PcMessageList(props) {
  const messages = props.messages || []
  const streaming = props.streaming || null
  const busy = props.busy === true
  const scrollRef = React.useRef(null)
  const stickRef = React.useRef(true)
  const streamingText = streaming ? streaming.text : ''
  React.useEffect(() => {
    const element = scrollRef.current
    if (!element || !stickRef.current) return
    element.scrollTop = element.scrollHeight
  }, [messages.length, streamingText, busy])
  function handleScroll() {
    const element = scrollRef.current
    if (!element) return
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight
    stickRef.current = distance < 60
  }
  const empty = messages.length === 0 && !streaming && !busy
  return h(
    'div',
    { className: 'pc-message-list', ref: scrollRef, onScroll: handleScroll },
    empty ? h('p', { className: 'pc-empty-hint' }, pcText.windowEmpty) : null,
    messages.map(message => h(PcMessageBubble, { key: message.id, message, sessionId: props.sessionId, onPreview: props.onPreview })),
    streaming ? h(PcMessageBubble, { key: streaming.id, message: streaming, sessionId: props.sessionId, onPreview: props.onPreview }) : null,
    busy && !streaming ? h(PcThinking, { active: true }) : null,
  )
}

/**
 * Shown while the host is still forking (or the fresh child is still loading its transcript).
 * The parent's own chat target is already in memory, so this appears in the same frame as
 * the click; the fork inherits exactly this history.
 */
function PcPendingBody(props) {
  const sourceId = String(props.sourceId || '')
  const chat = pcUseChat(sourceId)
  const view = React.useMemo(() => pcMessagesFromChat(chat), [chat])
  const recent = React.useMemo(() => view.messages.slice(-12), [view])
  return h(
    'div',
    { className: 'pc-pending', role: 'status', 'aria-live': 'polite' },
    h(
      'div',
      { className: 'pc-pending-note' },
      h('span', { className: 'pc-pending-dots', 'aria-hidden': 'true' }, h('span', null), h('span', null), h('span', null)),
      h('span', { className: 'pc-pending-label' }, pcText.preparing),
    ),
    recent.length
      ? h(
          'div',
          { className: 'pc-pending-transcript', 'aria-hidden': 'true' },
          h(PcMessageList, { messages: recent, sessionId: sourceId }),
        )
      : null,
  )
}

function PcComposer(props) {
  const sessionId = props.sessionId
  const [draft, setDraft] = React.useState('')
  const [error, setError] = React.useState(null)
  const [busySend, setBusySend] = React.useState(false)
  const [attachments, setAttachments] = React.useState([])
  const [uploading, setUploading] = React.useState(false)
  const textareaRef = React.useRef(null)
  const fileInputRef = React.useRef(null)
  async function addFiles(files) {
    const list = Array.prototype.slice.call(files || []).filter(Boolean)
    if (list.length === 0) return
    setUploading(true)
    setError(null)
    try {
      const uploaded = []
      for (const file of list) uploaded.push(await pcUploadAttachment(sessionId, file))
      setAttachments(current => current.concat(uploaded))
    } catch (failure) {
      setError(`${pcText.attachFailed}: ${pcErrorMessage(failure)}`)
    } finally {
      setUploading(false)
    }
  }
  async function submit() {
    const text = draft.trim()
    if ((text.length === 0 && attachments.length === 0) || busySend || uploading) return
    setBusySend(true)
    setError(null)
    try {
      await pcSendMessage(sessionId, text, attachments)
      setDraft('')
      setAttachments([])
    } catch (failure) {
      setError(pcErrorMessage(failure))
    } finally {
      setBusySend(false)
    }
  }
  function handleKeyDown(event) {
    if (event.key !== 'Enter' || event.shiftKey) return
    if (event.nativeEvent && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) return
    event.preventDefault()
    submit()
  }
  function handlePaste(event) {
    const items = event.clipboardData ? event.clipboardData.files : null
    if (!items || items.length === 0) return
    event.preventDefault()
    addFiles(items)
  }
  return h(
    'div',
    { className: 'pc-composer' },
    error ? h('p', { className: 'pc-error-line' }, `${pcText.sendFailed}: ${error}`) : null,
    attachments.length === 0
      ? null
      : h(
          'div',
          { className: 'pc-attachment-strip' },
          attachments.map((item, index) =>
            h(
              'span',
              { key: `${item.name || 'file'}-${index}`, className: 'pc-attachment-chip' },
              h('span', { className: 'pc-attachment-name' }, item.name || item.kind),
              h(
                'button',
                {
                  type: 'button',
                  className: 'pc-attachment-remove',
                  'aria-label': pcText.attachRemove,
                  onClick: () => setAttachments(current => current.filter((_, position) => position !== index)),
                },
                '×',
              ),
            ),
          ),
        ),
    h(
      'div',
      { className: 'pc-composer-row' },
      h('input', {
        ref: fileInputRef,
        type: 'file',
        multiple: true,
        className: 'pc-file-input',
        'aria-hidden': 'true',
        tabIndex: -1,
        onChange: event => {
          const files = event.target.files
          addFiles(files)
          event.target.value = ''
        },
      }),
      h(PcIconButton, {
        icon: 'plus',
        label: pcText.attach,
        disabled: uploading,
        onClick: () => {
          const input = fileInputRef.current
          if (input) input.click()
        },
      }),
      h('textarea', {
        ref: textareaRef,
        className: 'pc-composer-input',
        rows: 1,
        value: draft,
        placeholder: uploading ? pcText.attachSending : pcText.windowPlaceholder,
        spellCheck: false,
        onChange: event => setDraft(event.target.value),
        onKeyDown: handleKeyDown,
        onPaste: handlePaste,
      }),
      h(PcIconButton, {
        icon: 'send',
        label: pcText.windowSend,
        tone: 'primary',
        disabled: busySend || uploading || (draft.trim().length === 0 && attachments.length === 0),
        onClick: submit,
      }),
    ),
  )
}

function PcFloatingWindow(props) {
  const id = String(props.id)
  const record = pcUseStore(state => state.windows[id] || null)
  const child = pcUseStore(state => state.children.find(item => item.id === id) || null)
  const children = pcUseStore(state => state.children)
  const rootRef = React.useRef(null)
  const gestureRef = React.useRef(null)
  const dockingRef = React.useRef(false)
  const bindingState = pcUseBinding(id)
  const session = pcUseSessionState(bindingState.binding)
  const messageState = pcUseMessages(id, bindingState.binding)
  const [actionError, setActionError] = React.useState(null)
  const [preview, setPreview] = React.useState(null)
  const docked = Boolean(record && record.mode === 'dock')
  /* Primitive key: re-render on any dock set / active change without unstable arrays. */
  const dockKey = pcUseStore(state =>
    Object.keys(state.windows)
      .filter(key => state.windows[key] && state.windows[key].open && state.windows[key].mode === 'dock')
      .sort()
      .join('|') + '#' + (state.dockActiveId || ''),
  )
  const dockedIds = dockKey ? pcDockedIds() : []
  const activeDockId = pcDockActiveId()
  const activeInPane = !docked || activeDockId === id
  const [dockRect, setDockRect] = React.useState(null)
  const embed = props.embed || null
  /* An optimistic pending id has no DSH session behind it yet (the fork RPC is in flight). */
  const pendingChild = pcIsPendingId(id) || Boolean(child && child.pending === true)
  const embeddable = pcEmbedAvailable(embed) && !bindingState.error && !pendingChild && Boolean(pcSessionReference(id))

  /* Docking measures the conversation pane, so the sidebar collapse and resizes follow. */
  React.useLayoutEffect(() => {
    if (!docked) {
      setDockRect(null)
      return () => {}
    }
    function measure() {
      setDockRect(pcDockGeometry())
    }
    measure()
    window.addEventListener('resize', measure)
    let resizeObserver = null
    let mutationObserver = null
    const watched = document.querySelector('[data-conversation-content][data-conversation-region="chat"]')
      || document.querySelector('[data-conversation-scroll]')
    if (watched && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(measure)
      resizeObserver.observe(watched)
    }
    const frame = document.querySelector('[data-sidebar-collapsed], [data-sidebar-drawer], [data-animating]')
    if (frame && typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(measure)
      mutationObserver.observe(frame, {
        attributes: true,
        attributeFilter: [
          'data-sidebar-collapsed',
          'data-sidebar-drawer',
          'data-sidebar-instant',
          'data-dragging',
          'data-animating',
          'data-rightbar-collapsed',
          'style',
        ],
      })
    }
    const timer = setInterval(measure, 1000)
    return () => {
      window.removeEventListener('resize', measure)
      if (resizeObserver) resizeObserver.disconnect()
      if (mutationObserver) mutationObserver.disconnect()
      clearInterval(timer)
    }
  }, [docked])

  if (!record || !child) return null

  const label = pcSessionLabel(child)
  const running = pcSessionBusy(session)
  const state = running ? 'running' : bindingState.error || session.lastAgentError ? 'error' : 'idle'
  const queued = pcQueuedCount(session)
  const statusLabel = running ? pcText.statusRunning : bindingState.error ? pcText.statusError : pcText.statusIdle
  const messages = messageState.messages
  const streaming = messageState.streaming
  const agentError = session.lastAgentError

  const transcriptReady = session.openState === 'open' && (messages.length > 0 || session.blank === true)
  /* A freshly forked child shows the parent's transcript preview until its own copy is
     readable, so the hand-off from the placeholder window has no empty flash. */
  const warming = !pendingChild && child.warming === true && !transcriptReady && !bindingState.error
  const showPending = pendingChild || warming
  const warmingFlag = child.warming === true
  React.useEffect(() => {
    if (!warmingFlag) return undefined
    if (transcriptReady) {
      pcUpdateChild(id, { warming: false })
      return undefined
    }
    const timer = setTimeout(() => pcUpdateChild(id, { warming: false }), 8000)
    return () => clearTimeout(timer)
  }, [id, warmingFlag, transcriptReady])
  React.useEffect(() => {
    pcMaybeAutoTitle(id, messages, transcriptReady)
  }, [messages, transcriptReady])

  function handlePointerDown(event) {
    if (docked) return
    if (event.button !== 0) return
    const target = event.target
    if (target && typeof target.closest === 'function' && target.closest('.pc-no-drag')) return
    const element = rootRef.current
    if (!element) return
    pcFocusWindow(id)
    pcHoldPersist()
    const rect = element.getBoundingClientRect()
    gestureRef.current = {
      mode: 'move',
      startX: event.clientX,
      startY: event.clientY,
      baseX: rect.left,
      baseY: rect.top,
      baseW: rect.width,
      baseH: rect.height,
      next: null,
    }
    if (element.setPointerCapture) {
      try {
        element.setPointerCapture(event.pointerId)
      } catch (error) {
        /* capture is an optimisation only */
      }
    }
  }

  function handleResizeDown(event) {
    if (docked) return
    if (event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    const element = rootRef.current
    if (!element) return
    const direction = (event.currentTarget && event.currentTarget.dataset
      ? event.currentTarget.dataset.dir
      : '') || 'se'
    pcFocusWindow(id)
    pcHoldPersist()
    element.classList.add('is-resizing')
    const rect = element.getBoundingClientRect()
    gestureRef.current = {
      mode: 'resize',
      direction,
      startX: event.clientX,
      startY: event.clientY,
      baseX: rect.left,
      baseY: rect.top,
      baseW: rect.width,
      baseH: rect.height,
      next: null,
    }
    if (element.setPointerCapture) {
      try {
        element.setPointerCapture(event.pointerId)
      } catch (error) {
        /* capture is an optimisation only */
      }
    }
  }

  function handlePointerMove(event) {
    const gesture = gestureRef.current
    const element = rootRef.current
    if (!gesture || !element) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY
    if (gesture.mode === 'move') {
      const position = pcClampPosition({
        x: gesture.baseX + dx,
        y: gesture.baseY + dy,
        w: gesture.baseW,
        h: gesture.baseH,
      })
      element.style.left = `${position.x}px`
      element.style.top = `${position.y}px`
      gesture.next = { ...(gesture.next || {}), x: position.x, y: position.y }
      return
    }
    const geometry = pcResizeGeometry({
      x: gesture.baseX,
      y: gesture.baseY,
      w: gesture.baseW,
      h: gesture.baseH,
    }, gesture.direction || 'se', dx, dy)
    element.style.left = `${geometry.x}px`
    element.style.top = `${geometry.y}px`
    element.style.width = `${geometry.w}px`
    element.style.height = `${geometry.h}px`
    gesture.next = { x: geometry.x, y: geometry.y, w: geometry.w, h: geometry.h }
  }

  function handlePointerUp(event) {
    const gesture = gestureRef.current
    gestureRef.current = null
    const element = rootRef.current
    if (element) element.classList.remove('is-resizing')
    if (element && element.releasePointerCapture) {
      try {
        element.releasePointerCapture(event.pointerId)
      } catch (error) {
        /* already released */
      }
    }
    if (gesture && gesture.next) pcPatchWindow(id, gesture.next)
    if (gesture) pcReleasePersist()
  }

  async function handleStop() {
    setActionError(null)
    try {
      await pcStopSession(id)
    } catch (error) {
      setActionError(pcErrorMessage(error))
    }
  }

  function handleExpand() {
    if (child.parentId) pcSetActiveSession(child.parentId)
    try {
      pcOpenInMain(id)
    } catch (error) {
      setActionError(pcErrorMessage(error))
    }
  }

  function handleBackToParent() {
    if (!child.parentId) return
    if (docked) pcToggleDock(id)
    try {
      pcOpenInMain(child.parentId)
    } catch (error) {
      setActionError(pcErrorMessage(error))
    }
  }

  const collapsed = record.collapsed === true
  const style = docked
    ? {
        left: dockRect ? `${dockRect.left}px` : undefined,
        top: dockRect ? `${dockRect.top}px` : undefined,
        width: dockRect ? `${dockRect.width}px` : undefined,
        height: collapsed ? undefined : dockRect ? `${dockRect.height}px` : undefined,
        zIndex: pcWindowZ(record),
        pointerEvents: 'auto',
        display: activeInPane ? undefined : 'none',
      }
    : {
        left: `${record.x}px`,
        top: `${record.y}px`,
        width: `${record.w}px`,
        height: record.minimized || collapsed ? undefined : `${record.h}px`,
        zIndex: pcWindowZ(record),
        pointerEvents: 'auto',
      }

  return h(
    'section',
    {
      ref: rootRef,
      className: `pc-window${docked ? ' is-docked' : ''}${docked && !activeInPane ? ' is-hidden-tab' : ''}${record.minimized && !docked ? ' is-minimized' : ''}${collapsed ? ' is-collapsed' : ''}${dockRect ? ' is-measured' : ''}`,
      style,
      onPointerDown: () => pcFocusWindow(id),
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerUp,
      'data-parallel-chat-window': id,
      'data-parallel-chat-mode': docked ? 'dock' : 'float',
    },
    docked && activeInPane && dockedIds.length > 1
      ? h(
          'div',
          { className: 'pc-dock-tabs pc-no-drag', role: 'tablist' },
          dockedIds.map(tabId => {
            const tabChild = children.find(item => item.id === tabId)
            const tabLabel = tabChild ? pcSessionLabel(tabChild) : pcText.unnamed
            return h(
              'div',
              {
                key: tabId,
                className: `pc-dock-tab${tabId === id ? ' is-active' : ''}`,
              },
              h(
                'button',
                {
                  type: 'button',
                  className: 'pc-dock-tab-label',
                  role: 'tab',
                  'aria-selected': tabId === id ? 'true' : 'false',
                  title: tabLabel,
                  onClick: () => pcSetDockActive(tabId),
                },
                tabLabel,
              ),
              h(PcIconButton, {
                icon: 'close',
                label: pcText.actionUndock,
                onClick: () => pcToggleDock(tabId),
              }),
            )
          }),
        )
      : null,
    h(
      'header',
      { className: 'pc-window-header', onPointerDown: handlePointerDown },
      h(
        'div',
        { className: 'pc-window-heading' },
        h(PcStatusDot, { state, label: statusLabel }),
        h('span', { className: 'pc-window-title', title: label }, label),
        queued > 0 ? h('span', { className: 'pc-badge' }, `${pcText.statusQueued} ${queued}`) : null,
      ),
      h(
        'div',
        { className: 'pc-window-actions pc-no-drag' },
        running
          ? h(PcIconButton, { icon: 'stop', label: pcText.actionStop, tone: 'danger', onClick: handleStop })
          : null,
        !pendingChild && child.parentId
          ? h(PcIconButton, { icon: 'back', label: pcText.actionBackToParent, onClick: handleBackToParent })
          : null,
        !pendingChild
          ? h(PcIconButton, { icon: 'external', label: pcText.actionExpand, onClick: handleExpand })
          : null,
        h(PcIconButton, {
          icon: docked ? 'windowed' : 'maximize',
          label: docked ? pcText.actionUndock : pcText.actionDock,
          onClick: () => pcToggleDock(id),
        }),
        h(PcIconButton, {
          icon: record.collapsed ? 'chevron-down' : 'chevron-up',
          label: record.collapsed ? pcText.actionExpandBody : pcText.actionCollapse,
          onClick: () => pcToggleCollapsed(id),
        }),
        h(PcIconButton, { icon: 'close', label: pcText.windowClose, onClick: () => pcCloseWindow(id) }),
      ),
    ),
    record.minimized && !docked
      ? null
      : h(
          'div',
          { className: `pc-window-body${record.collapsed ? ' is-collapsed' : ''}` },
          h(
            'div',
            { className: `pc-window-content${embeddable ? ' is-embedded' : ''}` },
            bindingState.error
              ? h(
                  'div',
                  { className: 'pc-error-card' },
                  h('p', { className: 'pc-error-line' }, `${pcText.windowUnavailable}: ${pcErrorMessage(bindingState.error)}`),
                  h(
                    'div',
                    { className: 'pc-error-card-actions' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'pc-text-button',
                        onClick: () => pcDropChild(id),
                      },
                      pcText.actionRemove,
                    ),
                    h(
                      'button',
                      { type: 'button', className: 'pc-text-button', onClick: () => pcCloseWindow(id) },
                      pcText.windowClose,
                    ),
                  ),
                )
              : null,
            agentError
              ? h('p', { className: 'pc-error-line' }, `${pcText.statusError}: ${pcErrorMessage(agentError)}`)
              : null,
            actionError ? h('p', { className: 'pc-error-line' }, actionError) : null,
            embeddable && !showPending
              ? h(
                  'div',
                  { className: 'pc-embed' },
                  h(
                    embed.SessionProvider,
                    { session: pcSessionReference(id) },
                    embed.renderSlot(PC_EMBED_SLOT, {}),
                  ),
                )
              : showPending
                ? h(PcPendingBody, { sourceId: child.parentId })
                : h(
                  React.Fragment,
                  null,
                  h(PcMessageList, {
                    messages,
                    streaming,
                    busy: running,
                    sessionId: id,
                    onPreview: item => setPreview(item),
                  }),
                  h(PcComposer, { sessionId: id }),
                ),
          ),
          preview
            ? h(
                'div',
                {
                  className: 'pc-lightbox',
                  role: 'dialog',
                  'aria-label': pcText.attachmentImagePreview,
                  onClick: () => setPreview(null),
                },
                h('img', { className: 'pc-lightbox-image', src: preview.url, alt: preview.name || '' }),
                preview.name ? h('span', { className: 'pc-lightbox-caption' }, preview.name) : null,
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'pc-lightbox-close',
                    'aria-label': pcText.windowClose,
                    onClick: event => {
                      event.stopPropagation()
                      setPreview(null)
                    },
                  },
                  '×',
                ),
              )
            : null,
          docked
            ? null
            : PC_RESIZE_DIRECTIONS.map(direction =>
                h('span', {
                  key: `resize-${direction}`,
                  className: `pc-resize-handle is-${direction}`,
                  'data-dir': direction,
                  'data-parallel-chat-resize': direction,
                  onPointerDown: handleResizeDown,
                  title: '',
                }),
              ),
        ),
  )
}
