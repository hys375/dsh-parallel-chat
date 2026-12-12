/* Parallel Chat — the two slot surfaces: header entry and the frame-wide overlay. */
function PcHeaderEntry(props) {
  const sessionId = props && props.sessionId ? String(props.sessionId) : null
  /* The badge counts this conversation's own chats, never every chat of the workspace. */
  const count = pcUseStore(state => state.children.filter(child => (child.parentId || '') === (sessionId || '')).length)
  const panelOpen = pcUseStore(state => state.panelOpen)
  const [creating, setCreating] = React.useState(false)
  const rootRef = React.useRef(null)

  /* The docked view measures this node's header band, so it follows the sidebar collapse. */
  React.useEffect(() => {
    pcRuntime.headerAnchor = rootRef.current
    return () => {
      if (pcRuntime.headerAnchor === rootRef.current) pcRuntime.headerAnchor = null
    }
  }, [])

  React.useEffect(() => {
    if (sessionId) pcSetActiveSession(sessionId)
  }, [sessionId])

  async function handleCreate() {
    if (creating || !sessionId) return
    setCreating(true)
    try {
      await pcCreateParallelChat(sessionId)
    } catch (error) {
      pcNotify(`${pcText.createFailed}: ${pcErrorMessage(error)}`)
    } finally {
      setCreating(false)
    }
  }

  return h(
    'div',
    { className: 'pc-header-entry', ref: rootRef },
    h(
      'button',
      {
        type: 'button',
        className: 'pc-header-button',
        title: pcText.entryCreate,
        disabled: creating || !sessionId,
        onClick: handleCreate,
      },
      pcIcon('parallel', 14),
      h('span', { className: 'pc-header-label' }, pcText.entryCreate),
      count > 0 ? h('span', { className: 'pc-count-badge' }, String(count)) : null,
    ),
    h(
      'button',
      {
        type: 'button',
        className: `pc-header-button is-compact${panelOpen ? ' is-active' : ''}`,
        title: pcText.entryPanel,
        'aria-label': pcText.entryPanel,
        onClick: () => pcTogglePanel(),
      },
      pcIcon('panel', 15),
    ),
  )
}

/* Memoized window entry: dragging one window must not reconcile every other conversation. */
const PcWindowEntry = React.memo(PcFloatingWindow)

function PcSurface(props) {
  /* A primitive key keeps this surface out of every drag/resize/z-order update.
     Each entry carries its owner conversation so another chat's windows never render here. */
  const openKey = pcUseStore(state =>
    state.order
      .filter(id => Boolean(state.windows[id] && state.windows[id].open))
      .map(id => {
        const child = state.children.find(item => item.id === id)
        return `${id}@${(child && child.parentId) || ''}`
      })
      .join('|'),
  )
  const scope = pcUseStore(state => state.activeSessionId || '')
  const panelOpen = pcUseStore(state => state.panelOpen)
  const notice = pcUseStore(state => state.notice)
  /* Stable embed identity so the memoized windows never remount on a surface render. */
  const embedRef = React.useRef(null)
  if (props && props.SessionProvider) {
    embedRef.current = {
      SessionProvider: props.SessionProvider,
      renderSlot: props.renderSlot,
      renderFactorySlot: props.renderFactorySlot,
    }
  }
  const embed = embedRef.current
  const openIds = React.useMemo(() => {
    if (!openKey) return []
    return openKey
      .split('|')
      .filter(entry => entry.slice(entry.lastIndexOf('@') + 1) === scope)
      .map(entry => entry.slice(0, entry.lastIndexOf('@')))
  }, [openKey, scope])
  return h(
    React.Fragment,
    null,
    openIds.map(id => h(PcWindowEntry, { key: id, id, embed })),
    panelOpen ? h(PcPanel, { key: 'parallel-chat-panel' }) : null,
    notice ? h('div', { key: 'parallel-chat-notice', className: 'pc-toast', style: { pointerEvents: 'none', zIndex: 9600 } }, notice.text) : null,
  )
}

/** True when the event target is a text field (shortcuts must not steal typing). */
function pcIsEditableTarget(target) {
  if (!target || typeof target !== 'object') return false
  const tag = String(target.tagName || '').toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.isContentEditable === true
}

function pcHandleShortcut(event) {
  if (!event) return
  if (String(event.key || '') === 'Escape' && !pcIsEditableTarget(event.target)) {
    const active = pcDockActiveId()
    if (active) {
      event.preventDefault()
      pcToggleDock(active)
    }
    return
  }
  if (!event.altKey || !(event.ctrlKey || event.metaKey)) return
  const key = String(event.key || '').toLowerCase()
  if (key === 'p') {
    event.preventDefault()
    pcTogglePanel()
    return
  }
  if (key === 'n') {
    event.preventDefault()
    const source = pcGetState().activeSessionId
    pcCreateParallelChat(source)
      .then(() => pcOpenPanel())
      .catch(error => pcNotify(`${pcText.createFailed}: ${pcErrorMessage(error)}`))
  }
}
