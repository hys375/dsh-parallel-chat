/* Parallel Chat — management panel listing every forked conversation, grouped under its parent. */

/** The conversation pane the panel should stay inside (same anchor the dock measures). */
function pcPanelGeometry() {
  const rect = pcDockGeometry()
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth || rect.width : rect.width
  const width = Math.max(280, Math.min(392, rect.width - 24, viewportWidth - 32))
  return {
    left: Math.max(8, rect.left + rect.width - width - 12),
    top: Math.max(8, rect.top + 12),
    width,
    height: Math.max(220, rect.height - 24),
  }
}

function PcPanelMenu(props) {
  const child = props.child
  const running = props.running
  const disabled = props.disabled
  const items = props.items
  return h(
    'div',
    {
      className: 'pc-menu',
      style: { left: `${props.x}px`, top: `${props.y}px` },
      onPointerDown: event => event.stopPropagation(),
      role: 'menu',
      'data-parallel-chat-menu': child.id,
    },
    items.map(item =>
      h(
        'button',
        {
          key: item.key,
          type: 'button',
          role: 'menuitem',
          className: `pc-menu-item${item.tone === 'danger' ? ' is-danger' : ''}`,
          disabled: item.disabled === true,
          onClick: () => {
            props.onClose()
            item.run()
          },
        },
        h('span', { className: 'pc-menu-icon' }, pcIcon(item.icon, 14)),
        h('span', { className: 'pc-menu-label' }, item.label),
      ),
    ),
  )
}

function PcPanelItem(props) {
  const child = props.child
  const bindingState = pcUseBinding(child.id)
  const session = pcUseSessionState(bindingState.binding)
  const messageState = pcUseMessages(child.id, bindingState.binding)
  const record = pcUseStore(state => state.windows[child.id] || null)
  const [renaming, setRenaming] = React.useState(false)
  const [draftTitle, setDraftTitle] = React.useState(child.title)
  const [error, setError] = React.useState(null)
  const [menu, setMenu] = React.useState(null)

  React.useEffect(() => {
    if (!menu) return undefined
    const close = () => setMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [menu])

  const transcriptReady = session.openState === 'open' && (messageState.messages.length > 0 || session.blank === true)
  React.useEffect(() => {
    pcMaybeAutoTitle(child.id, messageState.messages, transcriptReady)
  }, [messageState.messages, transcriptReady])

  const label = pcSessionLabel(child)
  const parentLabel = pcParentLabel(child)
  const running = pcSessionBusy(session)
  const failed = Boolean(bindingState.error || session.lastAgentError)
  const status = running ? 'running' : failed ? 'error' : 'idle'
  const statusLabel = running ? pcText.statusRunning : failed ? pcText.statusError : pcText.statusIdle
  const queued = pcQueuedCount(session)
  const isOpen = Boolean(record && record.open)
  const lastAnswer = pcLastAnswer(messageState.messages, messageState.streaming)
  const lastUser = pcLastUserText(messageState.messages)

  async function run(action) {
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(pcErrorMessage(failure))
    }
  }

  function commitRename() {
    const next = draftTitle.trim()
    setRenaming(false)
    if (!next || next === label) {
      setDraftTitle(child.title)
      return
    }
    run(() => pcRenameSession(child.id, next))
  }

  function handleCopy() {
    run(async () => {
      const copied = await pcCopyText(lastAnswer || '')
      if (!copied) throw new Error(pcText.copyFailed)
    })
  }

  function handleRegenerate() {
    if (!lastUser) return
    run(() => pcSendMessage(child.id, lastUser))
  }

  function handleRemove() {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(pcText.confirmRemove)) return
    // Deleting a chat means it must not come back: stop it, archive it, drop the record.
    pcDropChild(child.id, { archive: true })
  }

  function handleArchive() {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(pcText.confirmArchive)) return
    pcDropChild(child.id, { archive: true })
  }

  function startRename() {
    setDraftTitle(child.title || label)
    setRenaming(true)
  }

  const menuItems = [
    { key: 'toggle', icon: isOpen ? 'minimize' : 'panel', label: isOpen ? pcText.actionHide : pcText.actionOpen, run: () => pcToggleWindow(child.id) },
    { key: 'expand', icon: 'external', label: pcText.actionExpand, run: () => run(() => pcOpenInMain(child.id)) },
    { key: 'copy', icon: 'copy', label: pcText.actionCopy, disabled: !lastAnswer, run: handleCopy },
    { key: 'regen', icon: 'refresh', label: pcText.actionRegenerate, disabled: running || !lastUser, run: handleRegenerate },
    { key: 'stop', icon: 'stop', label: pcText.actionStop, tone: 'danger', disabled: !running, run: () => run(() => pcStopSession(child.id)) },
    { key: 'rename', icon: 'pencil', label: pcText.actionRename, run: startRename },
    { key: 'archive', icon: 'archive', label: pcText.actionArchive, run: handleArchive },
    { key: 'remove', icon: 'trash', label: pcText.actionRemove, tone: 'danger', run: handleRemove },
  ]

  const metaParts = []
  metaParts.push(`${pcText.createdPrefix} ${pcFormatDate(child.createdAt)}`)
  metaParts.push(statusLabel)
  if (queued > 0) metaParts.push(`${pcText.statusQueued} ${queued}`)

  function openMenu(event) {
    event.preventDefault()
    event.stopPropagation()
    const width = 210
    const height = menuItems.length * 30 + 12
    const x = Math.min(Math.max(8, event.clientX), Math.max(8, (window.innerWidth || 0) - width - 8))
    const y = Math.min(Math.max(8, event.clientY), Math.max(8, (window.innerHeight || 0) - height - 8))
    setMenu({ x, y })
  }

  return h(
    'article',
    {
      className: `pc-panel-item${isOpen ? ' is-open' : ''}`,
      onContextMenu: openMenu,
      title: parentLabel ? `${pcText.parentPrefix}: ${parentLabel}` : label,
      'data-parallel-chat-row': child.id,
    },
    h(
      'div',
      { className: 'pc-panel-item-head' },
      h(PcStatusDot, { state: status, label: statusLabel }),
      renaming
        ? h('input', {
            className: 'pc-panel-title-input',
            value: draftTitle,
            autoFocus: true,
            spellCheck: false,
            onChange: event => setDraftTitle(event.target.value),
            onBlur: commitRename,
            onKeyDown: event => {
              if (event.key === 'Enter') {
                event.preventDefault()
                commitRename()
              }
              if (event.key === 'Escape') {
                setDraftTitle(child.title)
                setRenaming(false)
              }
            },
          })
        : h(
            'button',
            {
              type: 'button',
              className: 'pc-panel-item-title',
              title: isOpen ? label : `${pcText.actionOpen}: ${label}`,
              onClick: () => {
                if (!isOpen) pcOpenWindow(child.id)
                else pcFocusWindow(child.id)
              },
            },
            label,
          ),
      h(PcIconButton, { icon: 'panel', label: pcText.actionMenu, onClick: event => openMenu(event) }),
    ),
    h('div', { className: 'pc-panel-item-meta' }, metaParts.join(' · ')),
    error ? h('p', { className: 'pc-error-line' }, error) : null,
    h(
      'div',
      { className: 'pc-panel-item-actions' },
      h(PcIconButton, {
        icon: isOpen ? 'minimize' : 'panel',
        label: isOpen ? pcText.actionHide : pcText.actionOpen,
        onClick: () => pcToggleWindow(child.id),
      }),
      h(PcIconButton, {
        icon: 'external',
        label: pcText.actionExpand,
        onClick: () => run(async () => pcOpenInMain(child.id)),
      }),
      h(PcIconButton, { icon: 'copy', label: pcText.actionCopy, disabled: !lastAnswer, onClick: handleCopy }),
      h(PcIconButton, { icon: 'refresh', label: pcText.actionRegenerate, disabled: running || !lastUser, onClick: handleRegenerate }),
      h(PcIconButton, { icon: 'stop', label: pcText.actionStop, tone: 'danger', disabled: !running, onClick: () => run(() => pcStopSession(child.id)) }),
      h(PcIconButton, { icon: 'pencil', label: pcText.actionRename, onClick: startRename }),
      h(PcIconButton, { icon: 'archive', label: pcText.actionArchive, onClick: handleArchive }),
      h(PcIconButton, { icon: 'trash', label: pcText.actionRemove, tone: 'danger', onClick: handleRemove }),
    ),
    menu
      ? h(PcPanelMenu, {
          child,
          x: menu.x,
          y: menu.y,
          running,
          disabled: false,
          items: menuItems,
          onClose: () => setMenu(null),
        })
      : null,
  )
}

function PcPanelGroup(props) {
  const group = props.group
  const [collapsed, setCollapsed] = React.useState(false)
  return h(
    'section',
    { className: `pc-panel-group${collapsed ? ' is-collapsed' : ''}`, 'data-parallel-chat-group': group.key },
    h(
      'button',
      {
        type: 'button',
        className: 'pc-panel-group-head',
        onClick: () => setCollapsed(value => !value),
        title: collapsed ? pcText.panelExpandGroup : pcText.panelCollapseGroup,
        'aria-expanded': collapsed ? 'false' : 'true',
      },
      h('span', { className: 'pc-panel-group-caret' }, pcIcon(collapsed ? 'chevron-down' : 'chevron-up', 12)),
      h('span', { className: 'pc-panel-group-icon' }, pcIcon('panel', 13)),
      h('span', { className: 'pc-panel-group-title' }, group.label),
      h('span', { className: 'pc-panel-group-count' }, group.items.length),
    ),
    collapsed ? null : h('div', { className: 'pc-panel-group-body' }, group.items.map(child => h(PcPanelItem, { key: child.id, child }))),
  )
}

function PcPanel() {
  const open = pcUseStore(state => state.panelOpen)
  const everyChild = pcUseStore(state => state.children)
  const activeSessionId = pcUseStore(state => state.activeSessionId)
  /* The panel belongs to the conversation on screen: other chats never leak their children here. */
  const childrenList = everyChild.filter(child => (child.parentId || '') === (activeSessionId || ''))
  const [error, setError] = React.useState(null)
  const [creating, setCreating] = React.useState(false)
  const [geometry, setGeometry] = React.useState(() => pcPanelGeometry())

  React.useEffect(() => {
    const update = () => setGeometry(pcPanelGeometry())
    update()
    window.addEventListener('resize', update)
    window.addEventListener('pointerup', update, true)
    let timer = 0
    try {
      timer = setInterval(update, 1200)
    } catch (failure) {
      timer = 0
    }
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('pointerup', update, true)
      if (timer) clearInterval(timer)
    }
  }, [])

  if (!open) return null

  async function handleCreate() {
    if (creating) return
    setCreating(true)
    setError(null)
    try {
      await pcCreateParallelChat(activeSessionId)
    } catch (failure) {
      setError(pcErrorMessage(failure))
    } finally {
      setCreating(false)
    }
  }

  /** Fold the flat list into parent groups so children stay tucked under the chat they came from. */
  function buildGroups() {
    const groups = []
    const index = new Map()
    for (const child of childrenList) {
      const key = child.parentId || ''
      let group = index.get(key)
      if (!group) {
        group = {
          key,
          label: key ? `${pcText.parentPrefix}: ${pcParentLabel(child)}` : pcText.panelGroupRoot,
          items: [],
        }
        index.set(key, group)
        groups.push(group)
      }
      group.items.push(child)
    }
    return groups
  }

  const groups = buildGroups()

  return h(
    'aside',
    {
      className: 'pc-panel is-embedded',
      'data-parallel-chat-panel': 'panel',
      style: {
        left: `${geometry.left}px`,
        top: `${geometry.top}px`,
        width: `${geometry.width}px`,
        height: `${geometry.height}px`,
        pointerEvents: 'auto',
        zIndex: 9000,
      },
    },
    h(
      'div',
      { className: 'pc-panel-head' },
      h(
        'div',
        { className: 'pc-panel-titles' },
        h('h2', { className: 'pc-panel-title' }, pcText.panelTitle),
        h('p', { className: 'pc-panel-subtitle' }, pcText.panelSubtitle),
      ),
      h(PcIconButton, { icon: 'close', label: pcText.panelClose, onClick: () => pcSet({ panelOpen: false }) }),
    ),
    h(
      'div',
      { className: 'pc-panel-toolbar' },
      h(PcTextButton, {
        label: creating ? pcText.statusLoading : pcText.panelCreate,
        icon: 'plus',
        primary: true,
        disabled: creating || !activeSessionId,
        onClick: handleCreate,
      }),
      activeSessionId ? null : h('span', { className: 'pc-panel-hint' }, pcText.panelNoSource),
    ),
    h(
      'div',
      { className: 'pc-panel-toolbar is-compact' },
      h(PcTextButton, { label: pcText.panelLayoutFree, icon: 'restore', onClick: () => pcApplyLayout('free') }),
      h(PcTextButton, { label: pcText.panelLayoutGrid, icon: 'grid', onClick: () => pcApplyLayout('grid') }),
      h(PcTextButton, { label: pcText.panelLayoutColumns, icon: 'columns', onClick: () => pcApplyLayout('columns') }),
      h(PcTextButton, { label: pcText.panelReset, icon: 'reset', onClick: () => pcApplyLayout('free') }),
    ),
    h('div', { className: 'pc-panel-layout-note' }, `${pcText.panelCount}: ${childrenList.length}`),
    error ? h('p', { className: 'pc-error-line' }, error) : null,
    childrenList.length === 0
      ? h('p', { className: 'pc-panel-empty' }, pcText.panelEmpty)
      : h('div', { className: 'pc-panel-list' }, groups.map(group => h(PcPanelGroup, { key: group.key, group }))),
  )
}
