/* Parallel Chat — persisted workbench state shared by every surface.
 *
 * The registry of parallel conversations plus the floating-window layout lives in a
 * module-level store (not in slot props) so every surface — header entry, management
 * panel, floating windows — observes one consistent snapshot. State is small and
 * plain JSON, so it is persisted synchronously to localStorage under one key.
 */
const PC_STORAGE_KEY = 'dsh-parallel-chat:state:v1'
const PC_MAX_CHILDREN = 40

/** Optimistic child ids: in memory only, until the host fork RPC returns a real session id. */
const PC_PENDING_PREFIX = 'pc-pending:'
let pcPendingSeq = 0

function pcIsPendingId(id) {
  return String(id || '').startsWith(PC_PENDING_PREFIX)
}

function pcNewPendingId() {
  pcPendingSeq += 1
  return PC_PENDING_PREFIX + pcPendingSeq + '-' + Date.now()
}

function pcEmptyState() {
  return {
    /** Registered parallel conversations: { id, parentId, title, createdAt }. */
    children: [],
    /** Per-conversation window record: { x, y, w, h, mode, minimized, open, z }. */
    windows: {},
    /** Stable stacking/display order of conversation ids. */
    order: [],
    /** Children hidden from the DSH session list: { [sessionId]: true }. */
    hidden: {},
    /** The docked chat whose pane shows; several chats may be docked as tabs. */
    dockActiveId: null,
    panelOpen: false,
    layout: 'free',
    /** Session currently shown in the main conversation column, used as fork source. */
    activeSessionId: null,
    /** Transient notice (never persisted). */
    notice: null,
    /** Per-conversation attachments picked or dropped in that chat's surface (never persisted). */
    pending: {},
    z: 40,
    hydrated: false,
  }
}

let pcState = pcEmptyState()
const pcListeners = new Set()

function pcGetState() {
  return pcState
}

function pcStoreSubscribe(listener) {
  pcListeners.add(listener)
  return () => {
    pcListeners.delete(listener)
  }
}

function pcUseStore(selector) {
  const read = () => selector(pcState)
  return React.useSyncExternalStore(pcStoreSubscribe, read, read)
}

function pcEmit() {
  for (const listener of Array.from(pcListeners)) {
    try {
      listener()
    } catch (error) {
      console.error('[parallel-chat] state listener failed', error)
    }
  }
}

function pcSet(patch) {
  pcState = { ...pcState, ...patch }
  if (pcPersistHeld === 0) pcPersist()
  pcEmit()
}

/**
 * Persistence is synchronous (the payload is tiny and tests/reloads rely on it), but a
 * pointer gesture would otherwise rewrite localStorage on every move. Gestures hold the
 * writes and release once with a single flush.
 */
let pcPersistHeld = 0

function pcHoldPersist() {
  pcPersistHeld += 1
}

function pcReleasePersist() {
  if (pcPersistHeld > 0) pcPersistHeld -= 1
  if (pcPersistHeld === 0) pcPersist()
}

function pcFlushPersist() {
  if (pcPersistHeld === 0) pcPersist()
}

/** Attachments staged for one conversation but not sent yet, or null. */
function pcPendingFor(sessionId) {
  const list = pcState.pending[String(sessionId)]
  return Array.isArray(list) && list.length > 0 ? list : null
}

function pcSetPending(sessionId, list) {
  const key = String(sessionId)
  if (!key) return
  const next = { ...pcState.pending }
  if (!list || list.length === 0) delete next[key]
  else next[key] = list
  pcSet({ pending: next })
}

function pcPersist() {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    /* Optimistic children are transient: a reload mid-fork must not resurrect them. */
    const children = pcState.children.filter(child => !pcIsPendingId(child.id) && child.pending !== true)
    const windows = {}
    for (const child of children) {
      if (pcState.windows[child.id]) windows[child.id] = pcState.windows[child.id]
    }
    const order = pcState.order.filter(id => Boolean(windows[id]))
    const payload = {
      version: 1,
      children,
      windows,
      order,
      hidden: Object.keys(pcState.hidden || {}).filter(id => Boolean(windows[id])),
      dockActiveId: windows[pcState.dockActiveId] ? pcState.dockActiveId : null,
      panelOpen: pcState.panelOpen,
      layout: pcState.layout,
    }
    window.localStorage.setItem(PC_STORAGE_KEY, JSON.stringify(payload))
  } catch (error) {
    console.error('[parallel-chat] could not persist workbench state', error)
  }
}

function pcViewport() {
  const width = typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280
  const height = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 820
  return { width, height }
}

function pcDefaultWindow(index) {
  const { width, height } = pcViewport()
  const w = Math.max(320, Math.min(460, Math.round(width * 0.34)))
  const h = Math.max(260, Math.min(540, Math.round(height * 0.6)))
  const columns = Math.max(1, Math.floor((width - 48) / (w + 18)))
  const column = index % columns
  const row = Math.floor(index / columns)
  const x = Math.max(16, width - (column + 1) * (w + 18) - 18)
  const y = Math.min(Math.max(64 + row * 32, 30), Math.max(30, height - h - 24))
  return { x, y, w, h, mode: 'float', minimized: false, collapsed: false, open: true, z: 0 }
}

function pcSanitizeWindow(saved, index) {
  const base = pcDefaultWindow(index)
  if (!saved || typeof saved !== 'object') return base
  const number = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
  return {
    x: Math.max(0, number(saved.x, base.x)),
    y: Math.max(0, number(saved.y, base.y)),
    w: Math.max(300, number(saved.w, base.w)),
    h: Math.max(200, number(saved.h, base.h)),
    mode: saved.mode === 'dock' ? 'dock' : 'float',
    minimized: saved.minimized === true,
    collapsed: saved.collapsed === true,
    open: saved.open !== false,
    z: number(saved.z, 0),
  }
}

function pcRestore() {
  if (typeof window === 'undefined' || !window.localStorage) {
    pcState = { ...pcState, hydrated: true }
    pcEmit()
    return
  }
  let data = null
  try {
    const raw = window.localStorage.getItem(PC_STORAGE_KEY)
    data = raw ? JSON.parse(raw) : null
  } catch (error) {
    console.error('[parallel-chat] stored workbench state is unreadable', error)
    data = null
  }
  if (!data || typeof data !== 'object') {
    pcSet({ hydrated: true })
    return
  }
  const seen = new Set()
  const children = []
  for (const item of Array.isArray(data.children) ? data.children : []) {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue
    if (pcIsPendingId(item.id) || item.pending === true) continue
    seen.add(item.id)
    children.push({
      id: item.id,
      parentId: typeof item.parentId === 'string' ? item.parentId : '',
      title: typeof item.title === 'string' ? item.title : '',
      autoTitle: item.autoTitle !== false,
      inheritUsers: typeof item.inheritUsers === 'number' ? item.inheritUsers : 0,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
    })
  }
  const windows = {}
  const savedWindows = data.windows && typeof data.windows === 'object' ? data.windows : {}
  children.forEach((child, index) => {
    windows[child.id] = pcSanitizeWindow(savedWindows[child.id], index)
  })
  const order = Array.isArray(data.order)
    ? data.order.filter(id => typeof id === 'string' && seen.has(id))
    : children.map(child => child.id)
  for (const child of children) {
    if (!order.includes(child.id)) order.push(child.id)
  }
  pcState = {
    ...pcState,
    children,
    windows,
    order,
    hidden: pcHiddenFromList(data.hidden, seen),
    dockActiveId: typeof data.dockActiveId === 'string' && seen.has(data.dockActiveId) ? data.dockActiveId : null,
    panelOpen: data.panelOpen === true,
    layout: data.layout === 'grid' || data.layout === 'columns' ? data.layout : 'free',
    hydrated: true,
  }
  pcEmit()
}

function pcFindChild(id) {
  return pcState.children.find(child => child.id === id) || null
}

/** Normalize the persisted hide-from-sidebar list into the `{ id: true }` map. */
function pcHiddenFromList(value, known) {
  const out = {}
  for (const id of Array.isArray(value) ? value : []) {
    if (typeof id !== 'string' || !id) continue
    if (known && !known.has(id)) continue
    out[id] = true
  }
  return out
}

function pcIsChildHidden(id) {
  return Boolean(pcState.hidden && pcState.hidden[String(id)])
}

/** Hide one child from the DSH session list; the workbench keeps rendering it. */
function pcHideChild(id) {
  const key = String(id)
  if (!key || pcIsChildHidden(key)) return
  pcSet({ hidden: { ...pcState.hidden, [key]: true } })
}

/** Restore one child to the DSH session list (used by "open in main view"). */
function pcShowChild(id) {
  const key = String(id)
  if (!key || !pcIsChildHidden(key)) return
  const hidden = { ...pcState.hidden }
  delete hidden[key]
  pcSet({ hidden })
}

function pcFindWindow(id) {
  return pcState.windows[id] || null
}

function pcAddChild(input) {
  const child = {
    id: input.id,
    parentId: input.parentId || '',
    title: input.title || '',
    autoTitle: input.autoTitle !== false,
    inheritUsers: typeof input.inheritUsers === 'number' ? input.inheritUsers : 0,
    createdAt: typeof input.createdAt === 'number' ? input.createdAt : Date.now(),
    pending: input.pending === true,
  }
  const windows = { ...pcState.windows }
  windows[child.id] = { ...pcDefaultWindow(pcState.children.length), z: pcState.z + 1 }
  pcSet({
    children: [...pcState.children, child].slice(-PC_MAX_CHILDREN),
    windows,
    order: pcState.order.includes(child.id) ? pcState.order : [...pcState.order, child.id],
    z: pcState.z + 1,
  })
  return child
}

function pcUpdateChild(id, patch) {
  pcSet({ children: pcState.children.map(child => (child.id === id ? { ...child, ...patch } : child)) })
}

function pcRemoveChild(id) {
  const windows = { ...pcState.windows }
  delete windows[id]
  const hidden = { ...pcState.hidden }
  delete hidden[id]
  pcSet({
    children: pcState.children.filter(child => child.id !== id),
    windows,
    order: pcState.order.filter(other => other !== id),
    hidden,
    dockActiveId: pcState.dockActiveId === id ? null : pcState.dockActiveId,
  })
}

/**
 * Swap an optimistic pending window for the real session id returned by the host fork.
 * Everything the user already did to the window (position, dock, focus order) carries over.
 */
function pcReplaceChildId(oldId, newId) {
  const oldKey = String(oldId || '')
  const newKey = String(newId || '')
  if (!oldKey || !newKey || oldKey === newKey) return false
  if (!pcState.children.some(child => child.id === oldKey)) return false
  const children = pcState.children.map(child =>
    child.id === oldKey ? { ...child, id: newKey, pending: false, warming: true } : child,
  )
  const windows = { ...pcState.windows }
  if (windows[oldKey]) {
    windows[newKey] = { ...windows[oldKey] }
    delete windows[oldKey]
  }
  const order = pcState.order.map(id => (id === oldKey ? newKey : id))
  const pending = { ...pcState.pending }
  if (pending[oldKey]) {
    pending[newKey] = pending[oldKey]
    delete pending[oldKey]
  }
  pcSet({
    children,
    windows,
    order,
    pending,
    dockActiveId: pcState.dockActiveId === oldKey ? newKey : pcState.dockActiveId,
  })
  return true
}

function pcSetActiveSession(sessionId) {
  const next = typeof sessionId === 'string' && sessionId ? sessionId : null
  if (pcState.activeSessionId === next) return
  pcState = { ...pcState, activeSessionId: next }
  pcEmit()
}

function pcPatchWindow(id, patch) {
  const current = pcState.windows[id]
  if (!current) return
  pcSet({ windows: { ...pcState.windows, [id]: { ...current, ...patch } } })
}

function pcFocusWindow(id) {
  const current = pcState.windows[id]
  if (!current) return
  const nextZ = pcState.z + 1
  pcSet({ windows: { ...pcState.windows, [id]: { ...current, z: nextZ } }, z: nextZ })
}

function pcOpenWindow(id, options) {
  const current = pcState.windows[id]
  if (current && current.open && !current.minimized) {
    pcFocusWindow(id)
    return
  }
  const nextZ = pcState.z + 1
  const next = current
    ? { ...current, open: true, minimized: false, collapsed: false, z: nextZ }
    : { ...pcDefaultWindow(pcState.order.length), z: nextZ }
  pcSet({
    windows: { ...pcState.windows, [id]: next },
    order: pcState.order.includes(id) ? pcState.order : [...pcState.order, id],
    z: nextZ,
  })
}

function pcCloseWindow(id) {
  const current = pcState.windows[id]
  if (!current || !current.open) return
  pcPatchWindow(id, { open: false })
}

function pcToggleWindow(id) {
  const current = pcState.windows[id]
  if (current && current.open && !current.minimized) pcCloseWindow(id)
  else pcOpenWindow(id)
}

function pcMinimizeWindow(id) {
  pcPatchWindow(id, { minimized: true })
}

function pcRestoreWindow(id) {
  pcPatchWindow(id, { minimized: false })
  pcFocusWindow(id)
}

function pcToggleCollapsed(id) {
  const current = pcState.windows[id]
  if (!current) return
  pcPatchWindow(id, { collapsed: current.collapsed !== true })
}

/** Every window of the conversation on screen currently docked to the whole page. */
function pcDockedIds() {
  const scope = pcState.activeSessionId || ''
  return pcState.order.filter(id => {
    const record = pcState.windows[id]
    if (!record || !record.open || record.mode !== 'dock') return false
    const child = pcState.children.find(item => item.id === id)
    return ((child && child.parentId) || '') === scope
  })
}

/**
 * Toggle one window between the floating layer and the docked chat-area view.
 * Several chats can be docked at once: they share the chat area as tabs, and the
 * float geometry is kept so undocking returns to the same place.
 */
function pcToggleDock(id) {
  const current = pcState.windows[id]
  if (!current) return
  const docked = current.mode === 'dock'
  const windows = { ...pcState.windows }
  windows[id] = { ...current, mode: docked ? 'float' : 'dock', open: true, minimized: false }
  pcSet({ windows, dockActiveId: docked ? null : id })
  if (!docked) pcFocusWindow(id)
}

/** The docked chat whose pane is showing; falls back to the last docked chat. */
function pcDockActiveId() {
  const docked = pcDockedIds()
  if (!docked.length) return null
  const active = pcState.dockActiveId
  return active && docked.includes(active) ? active : docked[docked.length - 1]
}

function pcSetDockActive(id) {
  if (pcState.dockActiveId === id) return
  pcSet({ dockActiveId: id })
}

function pcTogglePanel() {
  pcSet({ panelOpen: !pcState.panelOpen })
}

function pcOpenPanel() {
  if (!pcState.panelOpen) pcSet({ panelOpen: true })
}

/** Ids of the open windows that belong to the conversation on screen. */
function pcVisibleIds() {
  const scope = pcState.activeSessionId || ''
  return pcState.order.filter(id => {
    const record = pcState.windows[id]
    if (!record || !record.open) return false
    const child = pcState.children.find(item => item.id === id)
    return ((child && child.parentId) || '') === scope
  })
}

function pcApplyLayout(mode) {
  // Docked windows own the whole page, so a layout pass leaves them alone.
  const ids = pcVisibleIds().filter(id => pcState.windows[id] && pcState.windows[id].mode !== 'dock')
  const { width, height } = pcViewport()
  const gap = 14
  const top = 58
  const windows = { ...pcState.windows }
  if (mode === 'columns' && ids.length) {
    const columnWidth = Math.floor((width - gap * (ids.length + 1)) / Math.max(1, ids.length))
    ids.forEach((id, index) => {
      windows[id] = {
        ...windows[id],
        x: gap + index * (columnWidth + gap),
        y: top,
        w: Math.max(300, columnWidth),
        h: Math.max(240, height - top - gap),
        minimized: false,
      }
    })
  } else if (mode === 'grid' && ids.length) {
    const columns = Math.ceil(Math.sqrt(ids.length))
    const rows = Math.ceil(ids.length / columns)
    const cellWidth = Math.floor((width - gap * (columns + 1)) / columns)
    const cellHeight = Math.floor((height - top - gap * (rows + 1)) / rows)
    ids.forEach((id, index) => {
      const column = index % columns
      const row = Math.floor(index / columns)
      windows[id] = {
        ...windows[id],
        x: gap + column * (cellWidth + gap),
        y: top + gap / 2 + row * (cellHeight + gap),
        w: Math.max(300, cellWidth),
        h: Math.max(220, cellHeight),
        minimized: false,
      }
    })
  } else {
    ids.forEach((id, index) => {
      windows[id] = { ...windows[id], ...pcDefaultWindow(index), z: windows[id].z || 0 }
    })
  }
  pcSet({ windows, layout: mode === 'columns' || mode === 'grid' ? mode : 'free' })
}

/** Keep windows above app content but below DSH's own overlays (drawer mask z-70, rightbar z-71). */
function pcWindowZ(record) {
  const base = record && record.mode === 'dock' ? 10 : 40
  return base + (typeof record.z === 'number' ? record.z : 0)
}
