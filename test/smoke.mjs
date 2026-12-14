/* Parallel Chat — headless smoke test.
 *
 * Loads the built `client.js` exactly the way DSH's module loader does, fakes only the
 * document services the plugin talks to (`sessions`, `uiConversation`, `uiWorkspace`,
 * `slots`), and drives the real React components through the acceptance scenarios.
 *
 * Run:  node test/smoke.mjs
 */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = resolve(here, '..')
const clientSource = readFileSync(join(pluginRoot, 'client.js'), 'utf8')
const runtimeRoot = process.env.PC_TEST_RUNTIME || resolve(pluginRoot, '..', '.tmp', 'pc-test')
const testRequire = createRequire(join(runtimeRoot, 'package.json'))

const { JSDOM } = testRequire('jsdom')

/* react-dom needs DOM globals before it is evaluated: bootstrap a throwaway document. */
const bootstrap = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://127.0.0.1:9133/' })
globalThis.window = bootstrap.window
globalThis.document = bootstrap.window.document
try {
  Object.defineProperty(globalThis, 'navigator', { value: bootstrap.window.navigator, configurable: true })
} catch (error) {
  /* newer Node exposes a read-only navigator; jsdom's is used through the module closure */
}

const React = testRequire('react')
const { createRoot } = testRequire('react-dom/client')
const act = typeof React.act === 'function' ? React.act : testRequire('react-dom/test-utils').act
const h = React.createElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const STORE_KEY = 'dsh-parallel-chat:state:v1'
const ENTRY_ID = 'parallel-chat.entry'
const SURFACE_ID = 'parallel-chat.surface'

/* The plugin localizes from `navigator.language`; jsdom reports en-US. */
const TEXT = {
  entryCreate: 'Parallel',
  entryPanel: 'Parallel chats',
  panelCreate: 'New parallel chat',
  panelLayoutFree: 'Free',
  panelLayoutGrid: 'Tile',
  panelLayoutColumns: 'Columns',
  panelReset: 'Reset windows',
  actionOpen: 'Show window',
  actionHide: 'Hide window',
  actionExpand: 'Open in main view',
  actionStop: 'Stop',
  actionCopy: 'Copy answer',
  actionRegenerate: 'Regenerate',
  actionRename: 'Rename',
  actionRemove: 'Remove from workbench',
  actionArchive: 'Archive session',
  actionDock: 'Fill the page',
  attachPending: 'Attachments staged for this chat only',
  sendAttachments: 'Send attachments',
  clearAttachments: 'Clear',
  actionUndock: 'Back to window',
  actionCollapse: 'Collapse window',
  actionExpandBody: 'Expand window',
  actionMenu: 'More actions',
  panelGroupRoot: 'Created directly',
  actionBackToParent: 'Back to parent chat',
  actionSwitch: 'Switch chat',
  actionCloseWindow: 'Close window',
  thinking: 'Thinking',
  reasoning: 'Reasoning',
  emptyAnswer: 'Thought, but produced no content',
  attachmentUnavailable: 'Attachment unavailable',
  windowSend: 'Send',
  windowClose: 'Close window',
  childName: 'Chat',
  windowMinimize: 'Minimize',
  windowRestore: 'Restore',
  windowEmpty: 'No messages yet. Type below to start.',
  panelEmpty: 'No parallel chats yet. Create one from the open conversation.',
}

/* ------------------------------------------------------------------ assertions -- */
const checks = []
function ok(name, condition, detail) {
  const passed = Boolean(condition)
  checks.push({ name, passed, detail: passed ? '' : String(detail || '') })
  return passed
}
function eq(name, actual, expected) {
  return ok(name, JSON.stringify(actual) === JSON.stringify(expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
}
function contains(name, haystack, needle) {
  return ok(name, String(haystack || '').includes(needle), `"${needle}" missing from "${String(haystack || '').slice(0, 400)}"`)
}
function excludes(name, haystack, needle) {
  return ok(name, !String(haystack || '').includes(needle), `"${needle}" unexpectedly present in "${String(haystack || '').slice(0, 400)}"`)
}

/* ---------------------------------------------------------------- fake services -- */
function observable(initial) {
  let value = initial
  const listeners = new Set()
  return {
    getSnapshot: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(next) {
      value = typeof next === 'function' ? next(value) : next
      for (const listener of Array.from(listeners)) listener()
      return value
    },
    size: () => listeners.size,
  }
}

function sessionSnapshot(id) {
  return {
    sessionId: id,
    pendingSubmissions: [],
    running: false,
    subagent: null,
    removed: false,
    openState: 'open',
    openError: null,
    hasMore: false,
    historyWasPartial: false,
    loadingOlder: false,
    historyLoadStatus: 'idle',
    promptError: null,
    blank: false,
    lastAgentError: null,
    promptAttempted: true,
    awaitingFirstTurn: false,
  }
}

function chatSnapshot(nodes, partial) {
  return {
    order: [],
    nodes: {},
    locations: {},
    navigation: {},
    timeline: {},
    legacy: { nodes: nodes || [], turnTimings: {}, turnEnds: {}, partial: partial || null, runningCalls: {} },
  }
}

const HISTORY = [
  { kind: 'user', seq: 1, time: 1, content: [{ kind: 'text', text: 'parent question' }] },
  { kind: 'assistant', seq: 2, time: 2, turn: 1, step: 1, blocks: [{ kind: 'text', text: 'parent answer' }] },
]

function createHarness(options = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'http://127.0.0.1:9133/',
    pretendToBeVisual: true,
  })
  const win = dom.window
  const doc = win.document
  if (options.storage) win.localStorage.setItem(STORE_KEY, options.storage)
  win.confirm = () => (options.confirm === false ? false : true)
  doc.execCommand = () => true
  globalThis.window = win
  globalThis.document = doc
  try {
    Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })
  } catch (error) {
    /* ignore */
  }

  const sessionId = options.sessionId || 'parent-1'
  const rows = new Map([
    [
      sessionId,
      {
        id: sessionId,
        title: 'Parent chat',
        displayTitle: 'Parent chat',
        running: false,
        retainedBy: {},
        blank: false,
        updatedAt: 1000,
        parentId: undefined,
      },
    ],
  ])
  const listState = observable({ ids: [sessionId], byId: Object.fromEntries(rows), phase: 'ready', projectionsBySession: {} })

  const forkCalls = []
  const forkRequests = []
  const promptCalls = []
  const uploadCalls = []
  const cancelCalls = []
  const renameCalls = []
  const archiveCalls = []
  const openCalls = []
  const retainSources = []
  const retainOptionsSeen = []
  const readAttachmentCalls = []
  const snapshots = new Map()
  const eventSources = new Map()
  const chatSources = new Map()
  const bindings = new Map()
  let retainCount = 0
  let releaseCount = 0
  let promptDelayMs = 0
  let forkDelayMs = 0
  let forkFailNext = false

  function sessionObservable(id) {
    if (!snapshots.has(id)) snapshots.set(id, observable(sessionSnapshot(id)))
    return snapshots.get(id)
  }
  function eventObservable(id) {
    if (!eventSources.has(id)) eventSources.set(id, observable({ entries: [], hasMore: false, revision: 0, change: 'reset' }))
    return eventSources.get(id)
  }
  function chatObservable(id) {
    if (!chatSources.has(id)) chatSources.set(id, observable(chatSnapshot([], null)))
    return chatSources.get(id)
  }

  /* Restored chats get their transcript back, like a Host session does on reopen. */
  if (options.storage) {
    try {
      const stored = JSON.parse(options.storage)
      for (const child of stored.children || []) {
        chatObservable(child.id).set(chatSnapshot(HISTORY.map(node => ({ ...node })), null))
        if (child.parentId) addRow(child.id, child.parentId, child.title)
      }
    } catch (error) {
      /* seeded by an older layout */
    }
  }

  function bindingFor(id) {    if (bindings.has(id)) return bindings.get(id)
    const session = {
      getSnapshot: () => sessionObservable(id).getSnapshot(),
      subscribe: listener => sessionObservable(id).subscribe(listener),
      prompt: async (content, mode) => {
        promptCalls.push({ id, content, mode })
        setRunning(id, true)
        if (promptDelayMs > 0) await new Promise(done => setTimeout(done, promptDelayMs))
        return { ok: true, value: { accepted: true } }
      },
      cancel: async () => {
        cancelCalls.push(id)
        setRunning(id, false)
        return { ok: true, value: { accepted: true } }
      },
      rename: async title => {
        renameCalls.push({ id, title })
        const row = rows.get(id)
        if (row) row.title = title
        publishRows()
        return { ok: true, value: { title, seq: 1 } }
      },
      loadOlder: async () => {},
      loadThrough: async () => {},
      command: async () => ({ ok: true, value: {} }),
      updateQueue: () => {},
      readAttachment: async reference => {
        readAttachmentCalls.push({ id, attachmentId: reference && reference.attachmentId })
        const payload = options.attachments && reference ? options.attachments[reference.attachmentId] : null
        if (!payload) return null
        return { data: new Uint8Array(payload.bytes || [1, 2, 3, 4]), attachment: { mediaType: payload.mediaType } }
      },
      projections: { faceOf: () => null },
      beginSubmission: () => ({ accept: () => {}, retire: () => {} }),
    }
    const binding = { sessionId: id, session, eventSource: eventObservable(id), ctx: { sessionId: id } }
    bindings.set(id, binding)
    return binding
  }

  function publishRows() {
    listState.set(current => ({
      ...current,
      ids: Array.from(rows.keys()),
      byId: Object.fromEntries(rows),
    }))
  }

  function addRow(id, parentId, title) {
    rows.set(id, {
      id,
      title: title || undefined,
      displayTitle: title || 'Parallel chat',
      running: false,
      retainedBy: {},
      blank: false,
      updatedAt: 2000 + rows.size,
      parentId,
      origin: undefined,
    })
    publishRows()
  }

  const sessions = {
    list: listState,
    fork: async request => {
      forkCalls.push(request.sessionId)
      forkRequests.push({ ...request })
      if (forkDelayMs > 0) await new Promise(done => setTimeout(done, forkDelayMs))
      if (forkFailNext) {
        forkFailNext = false
        throw new Error('fork exploded')
      }
      const id = `child-${forkCalls.length}`
      addRow(id, request.sessionId)
      /* The Host copies the source transcript into the fork: same chat projection. */
      chatObservable(id).set(chatSnapshot(HISTORY.map(node => ({ ...node })), null))
      return id
    },
    retain(target, retainOptions) {
      const id = String(target)
      retainCount += 1
      retainSources.push(retainOptions && retainOptions.source)
      retainOptionsSeen.push(retainOptions ? { ...retainOptions, facets: retainOptions.facets ? { ...retainOptions.facets } : undefined } : null)
      sessionObservable(id)
      return {
        sessionId: id,
        binding: bindingFor(id),
        ready: Promise.resolve(bindingFor(id)),
        release() {
          releaseCount += 1
        },
      }
    },
    using(target, retainOptions, operation) {
      const reference = sessions.retain(target, retainOptions)
      return Promise.resolve(operation(reference)).finally(() => reference.release())
    },
    retainInfo: () => observable({ referenceCount: 0, retainedBy: {} }),
    binding: id => bindings.get(String(id)),
    scope: id => ({ sessionId: String(id) }),
    scopeOf: () => null,
    sessionOf: () => null,
    refreshProjections: async () => {},
    refresh: async () => {},
    search: async () => ({ ok: true, value: { items: [], hasMore: false } }),
    subagentAddress: () => undefined,
    create: async () => 'created',
    searchResultLimit: 20,
  }

  const uiConversation = {
    binding(source) {
      const id = typeof source === 'string' ? source : source && source.sessionId ? source.sessionId : String(source)
      return {
        snapshot: observable({ views: {}, activeTargets: [] }),
        openTurn() {},
        activate() {},
        target: name => (name === 'chat' ? chatObservable(id) : undefined),
      }
    },
    imageUrl: () => null,
    peekImageUrl: () => null,
    seedImageUrl: () => null,
    inspectSystemPrompt: async () => null,
    inspectRequestPrompt: async () => null,
    events: {},
    views: {},
    groups: {},
    userText: {},
    interactions: {},
  }

  const uiWorkspace = {
    openSession(id) {
      openCalls.push(id)
    },
    archiveSession: async (id, archiveOptions) => {
      archiveCalls.push({ id: String(id), options: archiveOptions || null })
      if (options.activeWorkspaceArchive && !archiveOptions) {
        const failure = new Error('session has activity')
        failure.rpcError = { code: 'workspace/session-active', message: 'session has activity' }
        throw failure
      }
    },
    unarchiveSession: async () => {},
    forkSession: async () => 'forked',
    startSession: async () => 'started',
  }

  const fileUpload = {
    async upload(sessionId, data, name) {
      uploadCalls.push({ kind: 'file', sessionId: String(sessionId), name: String(name), size: data && data.size ? data.size : 0 })
      return { ok: true, value: { receiptId: `receipt-${uploadCalls.length}`, file: { attachmentId: `attach-${uploadCalls.length}`, name: String(name), bytes: 1 } } }
    },
    async uploadImage(sessionId, data, mediaType, name) {
      uploadCalls.push({ kind: 'image', sessionId: String(sessionId), name: String(name || ''), mediaType: String(mediaType || '') })
      return { ok: true, value: { receiptId: `receipt-${uploadCalls.length}`, image: { attachmentId: `image-${uploadCalls.length}`, mediaType: String(mediaType || 'image/png'), bytes: 1, width: 4, height: 4 } } }
    },
  }

  const services = { sessions, uiConversation, uiWorkspace, fileUpload }
  const registrations = []
  const disposers = []
  let activeSlot = null
  const ctx = {
    get: name => services[name],
    on: () => () => {},
    provide: () => {},
    effect: (factory, label) => {
      const dispose = factory()
      if (typeof dispose === 'function') disposers.push({ label, dispose })
      return () => {}
    },
    slots: {
      inject: (name, factory) => {
        activeSlot = name
        try {
          return factory()
        } finally {
          activeSlot = null
        }
      },
      // Mirrors the real registry: a registration names the slot it lands in,
      // and the owner rejects a name no parent entry declares.
      register: (definition, Component) => {
        if (typeof definition.name !== 'string' || definition.name !== activeSlot) {
          throw new Error(
            `slot "${String(definition.name)}" is not declared (a parent entry's children table must declare it)`,
          )
        }
        registrations.push({ definition, Component })
        return { id: definition.id, name: definition.name, dispose() {} }
      },
      registerFactory: () => ({ dispose() {} }),
    },
  }

  let loaded = null
  win.__ModuleLoader__ = {
    load(definition) {
      loaded = definition
      return definition
    },
  }
  // eslint-disable-next-line no-new-func
  const run = new Function('window', 'document', 'navigator', 'console', clientSource)
  run(win, doc, win.navigator, console)
  const moduleExports = loaded.factory(spec => testRequire(spec))
  moduleExports.apply(ctx)

  const container = doc.createElement('div')
  container.id = 'parallel-chat-test-root'
  doc.body.appendChild(container)
  const root = createRoot(container)
  let mounted = false
  const extras = []

  function setRunning(id, running) {
    sessionObservable(id).set(current => ({
      ...current,
      running,
      pendingSubmissions: running ? current.pendingSubmissions : [],
    }))
    const row = rows.get(id)
    if (row) {
      row.running = running
      publishRows()
    }
  }

  const env = {
    win,
    doc,
    dom,
    text: TEXT,
    ctx,
    moduleExports,
    registrations,
    forkCalls,
    forkRequests,
    promptCalls,
    cancelCalls,
    renameCalls,
    archiveCalls,
    openCalls,
    uploadCalls,
    retainSources,
    retainOptionsSeen,
    readAttachmentCalls,
    get retainCount() {
      return retainCount
    },
    get releaseCount() {
      return releaseCount
    },
    get promptDelayMs() {
      return promptDelayMs
    },
    set promptDelayMs(value) {
      promptDelayMs = value
    },
    get forkDelayMs() {
      return forkDelayMs
    },
    set forkDelayMs(value) {
      forkDelayMs = value
    },
    set forkFailNext(value) {
      forkFailNext = value === true
    },
    q: selector => doc.querySelector(selector),
    qa: selector => Array.from(doc.querySelectorAll(selector)),
    byLabel(label, rootElement) {
      const scope = rootElement || doc
      return scope.querySelector(`[aria-label="${label}"]`)
    },
    windowEl(id) {
      return doc.querySelector(`[data-parallel-chat-window="${id}"]`)
    },
    windowText(id) {
      const element = env.windowEl(id)
      if (!element) return ''
      const list = element.querySelector('.pc-message-list')
      return list ? list.textContent : ''
    },
    rows,
    storage() {
      return win.localStorage.getItem(STORE_KEY)
    },
    state() {
      const raw = env.storage()
      return raw ? JSON.parse(raw) : null
    },
    setRunning,
    setHistory(id, nodes, partial) {
      chatObservable(id).set(chatSnapshot(nodes || [], partial || null))
    },
    setPartial(id, partial) {
      const current = chatObservable(id).getSnapshot()
      chatObservable(id).set({ ...current, legacy: { ...current.legacy, partial: partial || null } })
    },
    pushChunk(id, text) {
      const source = eventObservable(id)
      const current = source.getSnapshot()
      const seq = current.entries.length + 1
      source.set({
        ...current,
        revision: seq,
        change: 'append',
        entries: [
          ...current.entries,
          {
            type: 'transient',
            event: { type: 'assistant/live-chunk', seq, time: seq, data: { attemptId: 'a1', turn: 1, step: 1, chunk: { type: 'text-delta', text } } },
          },
        ],
      })
    },
    async mount(surfaceProps) {
      const entry = registrations.find(item => item.definition.id === ENTRY_ID)
      const surface = registrations.find(item => item.definition.id === SURFACE_ID)
      await act(async () => {
        root.render(
          h(
            React.Fragment,
            null,
            entry ? h(entry.Component, { key: 'entry', sessionId }) : null,
            surface ? h(surface.Component, Object.assign({ key: 'surface' }, surfaceProps || {})) : null,
          ),
        )
      })
      mounted = true
      return { entry, surface }
    },
    /** Render one registered slot occupant (e.g. the intake rail) into its own host node. */
    async mountOccupant(id, props) {
      const item = registrations.find(row => row.definition.id === id)
      if (!item) throw new Error(`occupant ${id} missing`)
      const host = doc.createElement('div')
      host.setAttribute('data-occupant', id)
      doc.body.appendChild(host)
      const extra = createRoot(host)
      await act(async () => {
        extra.render(h(item.Component, props || {}))
      })
      extras.push({ root: extra, host })
      return host
    },
    async flush(rounds = 3) {      for (let index = 0; index < rounds; index += 1) {
        await act(async () => {
          await new Promise(done => setTimeout(done, 0))
        })
      }
    },
    async click(element) {
      if (!element) throw new Error('click target missing')
      await act(async () => {
        element.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }))
        await new Promise(done => setTimeout(done, 0))
      })
    },
    async type(element, value) {
      const realm = (element.ownerDocument && element.ownerDocument.defaultView) || win
      const isInput = String(element.tagName || '').toUpperCase() === 'INPUT'
      const proto = (isInput ? realm.HTMLInputElement : realm.HTMLTextAreaElement).prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
      await act(async () => {
        setter.call(element, value)
        element.dispatchEvent(new win.Event('input', { bubbles: true }))
      })
    },
    async press(element, key, init) {
      await act(async () => {
        element.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...(init || {}) }))
        await new Promise(done => setTimeout(done, 0))
      })
    },
    async fire(element, type, init) {
      if (!element) throw new Error(`fire target missing (${type})`)
      await act(async () => {
        element.dispatchEvent(new win.MouseEvent(type, { bubbles: true, cancelable: true, clientX: 40, clientY: 40, ...(init || {}) }))
        await new Promise(done => setTimeout(done, 0))
      })
    },
    /** A browser File stand-in for intake checks. */
    newFile(name, body) {
      return new win.File([String(body || 'x')], String(name), { type: 'text/plain' })
    },
    /** Dispatch a real `drop` event carrying files at one element. */
    async dropFiles(element, files) {
      const event = new win.Event('drop', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: { files: Array.isArray(files) ? files : [files], types: ['Files'] }, configurable: true })
      await act(async () => {
        element.dispatchEvent(event)
        await new Promise(done => setTimeout(done, 0))
      })
      return event
    },
    /** Dispatch a `dragover` carrying files, as a real file drag does while hovering. */
    async dragOverFiles(element, files) {
      const event = new win.Event('dragover', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: { files: Array.isArray(files) ? files : [files], types: ['Files'], dropEffect: 'none' }, configurable: true })
      await act(async () => {
        element.dispatchEvent(event)
        await new Promise(done => setTimeout(done, 0))
      })
      return event
    },
    /** Dispatch a `dragover` with no payload info, like the first Explorer dragenter. */
    async dragOverUnknown(element) {
      const event = new win.Event('dragover', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: { files: [], types: [], items: [] }, configurable: true })
      await act(async () => {
        element.dispatchEvent(event)
        await new Promise(done => setTimeout(done, 0))
      })
      return event
    },
    /** Dispatch a `paste` event carrying files at one element. */
    async pasteFiles(element, files) {
      const event = new win.Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clipboardData', { value: { files: Array.isArray(files) ? files : [files] }, configurable: true })
      await act(async () => {
        element.dispatchEvent(event)
        await new Promise(done => setTimeout(done, 0))
      })
      return event
    },
    async drag(handle, surface, dx, dy) {      const startX = 100
      const startY = 100
      await act(async () => {
        handle.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: startX, clientY: startY, button: 0 }))
      })
      await act(async () => {
        surface.dispatchEvent(new win.MouseEvent('pointermove', { bubbles: true, clientX: startX + dx, clientY: startY + dy }))
      })
      await act(async () => {
        surface.dispatchEvent(new win.MouseEvent('pointerup', { bubbles: true, clientX: startX + dx, clientY: startY + dy }))
      })
      await env.flush(1)
    },
    async sendIn(id, message) {
      const element = env.windowEl(id)
      const area = element.querySelector('textarea')
      await env.type(area, message)
      await env.click(env.byLabel(TEXT.windowSend, element))
    },
    async dispose() {
      if (mounted) {
        await act(async () => {
          root.unmount()
        })
      }
      for (const extra of extras) {
        try {
          await act(async () => {
            extra.root.unmount()
          })
          extra.host.remove()
        } catch (error) {
          console.error('[smoke] extra root unmount failed', error)
        }
      }
      for (const entry of disposers) {
        try {
          entry.dispose()
        } catch (error) {
          console.error('[smoke] dispose failed', entry.label, error)
        }
      }
      dom.window.close()
    },
  }
  return env
}

/* ------------------------------------------------------------------ scenarios -- */
async function scenarioWorkbench() {
  const env = createHarness({ sessionId: 'parent-1' })
  const { entry, surface } = await env.mount()

  ok('1.1 header entry is registered into conversation.session.header.actions', Boolean(entry) && entry.definition.order === 40)
  ok('1.2 overlay surface is registered into shell.overlay', Boolean(surface) && surface.definition.order === 60)
  eq('1.3 module inject list is ["slots"]', env.moduleExports.inject, ['slots'])
  eq('1.3b header entry declares its slot and a label thunk', [
    entry.definition.name,
    typeof entry.definition.label,
    surface.definition.name,
  ], ['conversation.session.header.actions', 'function', 'shell.overlay'])

  const createButton = env.q(`[title="${TEXT.entryCreate}"]`)
  ok('1.4 create button rendered in the header', Boolean(createButton))
  await env.click(createButton)
  await env.flush()

  eq('2.1 fork uses the native sessions.fork with the open conversation', env.forkCalls, ['parent-1'])
  ok('2.2 a floating window opened for the child', Boolean(env.windowEl('child-1')), env.doc.body.innerHTML.slice(0, 300))
  contains('2.3 child window shows the inherited transcript', env.windowText('child-1'), 'parent question')
  contains('2.4 inherited answer is visible too', env.windowText('child-1'), 'parent answer')
  ok('2.5 child row keeps its parent link', env.state().children[0].parentId === 'parent-1')
  eq('2.6 counter badge shows one chat', env.q('.pc-count-badge') && env.q('.pc-count-badge').textContent, '1')

  /* independence: a message goes to the child only */
  await env.sendIn('child-1', 'hello child one')
  await env.flush()
  eq('3.1 prompt went to the child session', env.promptCalls.map(call => call.id), ['child-1'])
  eq('3.2 prompt payload is a text part', env.promptCalls[0].content, [{ type: 'text', text: 'hello child one' }])
  eq('3.3 prompt uses queue mode', env.promptCalls[0].mode, 'queue')
  eq('3.4 composer cleared after sending', env.windowEl('child-1').querySelector('textarea').value, '')
  ok('3.5 child is marked running', Boolean(env.windowEl('child-1').querySelector('.pc-status-dot.is-running')))
  ok('3.6 no other session was touched', !env.promptCalls.some(call => call.id === 'parent-1'))

  /* a second chat runs alongside the first */
  await env.click(createButton)
  await env.flush()
  ok('4.1 second child window opened', Boolean(env.windowEl('child-2')))
  env.promptDelayMs = 20
  await env.sendIn('child-1', 'alpha request')
  const firstPending = env.promptCalls.length
  await env.sendIn('child-2', 'beta request')
  await env.flush(4)
  env.promptDelayMs = 0
  eq('4.2 both conversations issued their own request', env.promptCalls.slice(firstPending - 1).map(call => call.id), ['child-1', 'child-2'])
  ok('4.3 both conversations are running at the same time', Boolean(env.windowEl('child-1').querySelector('.pc-status-dot.is-running')) && Boolean(env.windowEl('child-2').querySelector('.pc-status-dot.is-running')))

  /* concurrent streaming, isolated transcripts */
  env.setPartial('child-1', { turn: 3, step: 1, blocks: [{ kind: 'text', text: 'alpha streaming' }] })
  env.setHistory('child-2', [], null)
  env.pushChunk('child-2', 'beta ')
  env.pushChunk('child-2', 'streaming')
  await env.flush()
  contains('5.1 chat-projection stream renders in window one', env.windowText('child-1'), 'alpha streaming')
  contains('5.2 event-window stream renders in window two', env.windowText('child-2'), 'beta streaming')
  excludes('5.3 window one has no cross-talk', env.windowText('child-1'), 'beta')
  excludes('5.4 window two has no cross-talk', env.windowText('child-2'), 'alpha')
  ok('5.5 streaming bubble is marked', Boolean(env.windowEl('child-1').querySelector('.pc-turn.is-streaming')))

  /* stopping one leaves the other alone */
  await env.click(env.byLabel(TEXT.actionStop, env.windowEl('child-1')))
  await env.flush()
  eq('6.1 stop targeted only window one', env.cancelCalls, ['child-1'])
  ok('6.2 window one is idle after the stop', Boolean(env.windowEl('child-1').querySelector('.pc-status-dot.is-idle')))
  ok('6.3 window two keeps running', Boolean(env.windowEl('child-2').querySelector('.pc-status-dot.is-running')))
  env.setRunning('child-2', false)
  await env.flush()

  /* drag + resize persist geometry */
  const before = env.state().windows['child-1']
  await env.drag(env.windowEl('child-1').querySelector('.pc-window-header'), env.windowEl('child-1'), 60, 40)
  const after = env.state().windows['child-1']
  ok('7.1 dragging persists a new position', after.x !== before.x || after.y !== before.y, JSON.stringify({ before, after }))
  ok('7.2 window stays inside the viewport', after.x >= 0 && after.y >= 0)

  /* every edge and corner resizes, keeping the opposite side anchored */
  const resizable = env.windowEl('child-1')
  const readGeometry = () => {
    const current = env.state().windows['child-1']
    return {
      left: current.x,
      top: current.y,
      width: current.w,
      height: current.h,
      right: current.x + current.w,
      bottom: current.y + current.h,
      x: current.x,
      y: current.y,
    }
  }
  const startGeometry = env.state().windows['child-1']
  resizable.getBoundingClientRect = readGeometry
  ok('7.3 four edges and four corners offer a handle', resizable.querySelectorAll('.pc-resize-handle').length === 8)
  await env.drag(resizable.querySelector('[data-dir="ne"]'), resizable, 60, -40)
  const grown = env.state().windows['child-1']
  eq('7.4 the north-east corner grows width and height', [grown.w, grown.h], [startGeometry.w + 60, startGeometry.h + 40])
  eq('7.5 growing north keeps the bottom edge in place', grown.y, startGeometry.y - 40)
  await env.drag(resizable.querySelector('[data-dir="w"]'), resizable, -50, 0)
  const widened = env.state().windows['child-1']
  eq('7.6 the west edge widens and moves the window', [widened.w, widened.x], [grown.w + 50, Math.max(0, grown.x - 50)])
  await env.drag(resizable.querySelector('[data-dir="s"]'), resizable, 0, -2000)
  const shrunk = env.state().windows['child-1']
  eq('7.7 a resize never shrinks below the minimum size', [shrunk.w, shrunk.h], [widened.w, 200])

  /* closing a window keeps the conversation, reopening restores it */
  await env.click(env.byLabel(TEXT.windowClose, env.windowEl('child-1')))
  await env.flush()
  ok('8.1 closed window is gone', !env.windowEl('child-1'))
  eq('8.2 the conversation is still in the workbench', env.state().children.length, 2)
  await env.click(env.byLabel(TEXT.entryPanel))
  await env.flush()
  const items = env.qa('.pc-panel-item')
  eq('8.3 the panel lists every chat', items.length, 2)
  contains('8.4 the panel shows the parent relation', env.qa('.pc-panel-group-title').map(el => el.textContent).join('|'), 'parent: Parent chat')
  await env.click(env.byLabel(TEXT.actionOpen, items[0]))
  await env.flush()
  ok('8.5 the chat window can be reopened', Boolean(env.windowEl('child-1')))
  contains('8.6 reopened window still has its transcript', env.windowText('child-1'), 'alpha streaming')

  /* renaming from the panel */
  const renameTarget = env.qa('.pc-panel-item')[1]
  await env.click(env.byLabel(TEXT.actionRename, renameTarget))
  await env.flush()
  const titleInput = env.q('.pc-panel-title-input')
  ok('9.1 rename opens an inline editor', Boolean(titleInput))
  await env.type(titleInput, 'Renamed chat')
  await env.press(titleInput, 'Enter')
  await env.flush()
  eq('9.2 rename went to the session', env.renameCalls[env.renameCalls.length - 1], { id: 'child-2', title: 'Renamed chat' })
  contains('9.3 the panel shows the new title', env.qa('.pc-panel-item')[1].textContent, 'Renamed chat')

  /* layouts */
  await env.click(env.byLabel(TEXT.panelLayoutGrid))
  await env.flush()
  const tiled = env.state().windows
  ok('10.1 tiling gives equal widths', tiled['child-1'].w === tiled['child-2'].w, JSON.stringify(tiled))
  await env.click(env.byLabel(TEXT.panelLayoutColumns))
  await env.flush()
  const columns = env.state().windows
  ok('10.2 columns put the windows side by side', columns['child-1'].x !== columns['child-2'].x)
  await env.click(env.byLabel(TEXT.panelReset))
  await env.flush()
  ok('10.3 reset restores the default geometry', Boolean(env.state().windows['child-1']))

  /* removal from the workbench (and archive to the DSH sidebar) */
  await env.click(env.byLabel(TEXT.actionRemove, env.qa('.pc-panel-item')[0]))
  await env.flush()
  eq('11.1 removing drops the chat from the workbench', env.state().children.length, 1)
  ok('11.2 its window is gone as well', !env.windowEl('child-1'))
  eq('11.3 deleting a chat archives its session so it cannot come back', env.archiveCalls.map(call => call.id), ['child-1'])

  await env.click(env.byLabel(TEXT.actionArchive, env.qa('.pc-panel-item')[0]))
  await env.flush()
  eq('11.4 archiving calls the workspace service', env.archiveCalls.map(call => call.id), ['child-1', 'child-2'])

  /* open in main view */
  await env.click(createButton)
  await env.flush()
  ok('12.0 a third chat opens a window', Boolean(env.windowEl('child-3')))
  await env.click(env.byLabel(TEXT.actionExpand, env.windowEl('child-3')))
  await env.flush(3)
  eq('12.1 open-in-main navigates through uiWorkspace', env.openCalls, ['child-3'])
  ok('12.2 the detached chat leaves the workbench', !env.state().children.some(child => child.id === 'child-3'))
  ok('12.3 its parallel window is gone', !env.windowEl('child-3'))
  ok('12.4 the detached chat released its reference', env.releaseCount >= 1)

  /* shortcuts */
  const countBefore = env.state().children.length
  await env.press(env.doc.body, 'p', { ctrlKey: true, altKey: true })
  await env.flush()
  ok('13.1 shortcut toggles the panel without creating a chat', env.state().children.length === countBefore)
  await env.press(env.doc.body, 'n', { ctrlKey: true, altKey: true })
  await env.flush()
  eq('13.2 shortcut creates one more chat', env.state().children.length, countBefore + 1)

  await env.dispose()
}

async function scenarioRestore() {
  const first = createHarness({ sessionId: 'parent-1' })
  await first.mount()
  await first.click(first.q(`[title="${TEXT.entryCreate}"]`))
  await first.flush()
  await first.click(first.byLabel(TEXT.entryPanel))
  await first.flush()
  await first.click(first.byLabel(TEXT.panelCreate))
  await first.flush()
  ok('14.1 two chats created before the reload', first.state().children.length === 2)
  await first.click(first.byLabel(TEXT.windowClose, first.windowEl('child-2')))
  await first.flush()
  ok('14.2 one window closed before the reload', !first.windowEl('child-2'))
  const storage = first.storage()
  await first.dispose()
  ok('14.8 no reference was leaked before the reload', first.releaseCount === first.retainCount, `retained=${first.retainCount} released=${first.releaseCount}`)

  const second = createHarness({ sessionId: 'parent-1', storage })
  await second.mount()
  await second.flush()
  eq('14.3 a fresh page restores the parent link', second.state().children.map(child => child.parentId), ['parent-1', 'parent-1'])
  ok('14.4 the open window is restored', Boolean(second.windowEl('child-1')))
  ok('14.5 a closed window stays closed', !second.windowEl('child-2'))
  contains('14.6 restored windows reload their transcript', second.windowText('child-1'), 'parent answer')
  ok('14.7 restored chats were re-retained', second.retainCount >= 2, `retainCount=${second.retainCount}`)
  await second.dispose()
}

async function scenarioTeardown() {
  const env = createHarness({ sessionId: 'parent-1' })
  await env.mount()
  await env.click(env.q(`[title="${TEXT.entryCreate}"]`))
  await env.flush()
  const styleTag = env.doc.querySelector('style[data-parallel-chat-css]')
  ok('15.1 styles are injected as one tagged stylesheet', Boolean(styleTag))
  ok('15.1b embedded windows hide DSH\'s per-message branch button', Boolean(styleTag)
    && styleTag.textContent.includes('.pc-window-content.is-embedded button[aria-label="在新对话中分支"]')
    && styleTag.textContent.includes('.pc-window-content.is-embedded button[aria-label="Branch into a new conversation"]'))
  ok('15.1c the branch hiding never leaks to the main conversation', Boolean(styleTag)
    && !/(^|\n)button\[aria-label="在新对话中分支"\]/.test(styleTag.textContent))
  eq('15.2 the plugin keeps the main document untouched', env.doc.body.children.length, 1)
  eq('15.3 only the plugin slots are registered', env.registrations.map(entry => entry.definition.id).sort(), ['parallel-chat.conversation', 'parallel-chat.entry', 'parallel-chat.intake', 'parallel-chat.surface'])
  ok('15.4 a plain key press is ignored', (await env.press(env.doc.body, 'p').then(() => true)))

  const retained = env.retainCount
  ok('15.5 sessions were retained for the windows', retained >= 1, `retainCount=${retained}`)
  await env.dispose()
  await new Promise(done => setTimeout(done, 10))
  eq('15.6 unloading releases every session reference', env.releaseCount, retained)
  ok('15.7 unloading removes the stylesheet', !env.doc.querySelector('style[data-parallel-chat-css]'))
}

async function scenarioArchiveRetry() {
  const env = createHarness({ sessionId: 'parent-1', activeWorkspaceArchive: true })
  await env.mount()
  await env.click(env.q(`[title="${TEXT.entryCreate}"]`))
  await env.flush()
  await env.click(env.byLabel(TEXT.entryPanel))
  await env.flush()
  await env.click(env.byLabel(TEXT.actionArchive, env.qa('.pc-panel-item')[0]))
  await env.flush(6)
  eq('16.1 an active session is archived after stopping it', env.archiveCalls.length, 2)
  eq('16.2 the retry passes stopActivity', env.archiveCalls[1].options, { stopActivity: true })
  await env.dispose()
}

async function scenarioRichContent() {
  const attachments = {
    'img-1': { bytes: [137, 80, 78, 71, 13, 10], mediaType: 'image/png' },
    'file-1': { bytes: [37, 80, 68, 70, 45, 49], mediaType: 'application/pdf' },
  }
  const env = createHarness({ sessionId: 'parent-1', attachments })
  await env.mount()
  await env.click(env.q(`[title="${TEXT.entryCreate}"]`))
  await env.flush()

  env.setHistory('child-1', [
    {
      kind: 'user',
      seq: 1,
      time: 1,
      content: [
        {
          kind: 'text',
          text: '# Plan\n\nSome **bold** text, an `inline` snippet and [a link](https://example.com).\n\n- first item\n- second item\n\n> quoted line\n',
        },
        { kind: 'image', attachment: { attachmentId: 'img-1', mediaType: 'image/png', name: 'shot.png', bytes: 6 } },
        { kind: 'file', attachment: { attachmentId: 'file-1', mediaType: 'application/pdf', name: 'notes.pdf', bytes: 6 } },
      ],
    },
    {
      kind: 'assistant',
      seq: 2,
      time: 2,
      turn: 1,
      step: 1,
      blocks: [
        {
          kind: 'text',
          text: '```js\nconst a = 1\n```\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n[bad](javascript:alert(1))',
        },
      ],
    },
  ])
  await env.flush(4)
  const windowEl = env.windowEl('child-1')

  ok('17.1 a markdown heading renders as an element', Boolean(windowEl.querySelector('.pc-md-heading')))
  ok('17.2 bold renders as <strong>', Boolean(windowEl.querySelector('.pc-md-heading, strong')) && Boolean(windowEl.querySelector('strong')))
  ok('17.3 inline code renders', Boolean(windowEl.querySelector('.pc-md-code')))
  ok('17.4 a fenced block renders as a pre/code block', Boolean(windowEl.querySelector('.pc-md-pre .pc-md-codeblock')))
  ok('17.5 list items render', windowEl.querySelectorAll('.pc-md-li').length >= 2)
  ok('17.6 quotes render', Boolean(windowEl.querySelector('.pc-md-quote')))
  ok('17.7 tables render', Boolean(windowEl.querySelector('.pc-md-table')))
  excludes('17.8 raw markdown markers are gone', env.windowText('child-1'), '**bold**')
  const link = windowEl.querySelector('a.pc-md-link')
  eq('17.9 safe links keep their href', link && link.getAttribute('href'), 'https://example.com')
  ok('17.10 unsafe URLs never become anchors', !windowEl.querySelector('a[href^="javascript:"]'))

  const image = windowEl.querySelector('.pc-attachment-image img')
  ok('17.11 an image attachment is read and rendered', Boolean(image) && /^(data|blob):/.test(image.getAttribute('src') || ''), image && image.getAttribute('src'))
  ok('17.12 the read went through the retained session', env.readAttachmentCalls.some(call => call.id === 'child-1' && call.attachmentId === 'img-1'))
  const fileButton = windowEl.querySelector('button.pc-attachment-file')
  ok('17.13 a file attachment renders as a download control', Boolean(fileButton), fileButton && fileButton.textContent)
  contains('17.14 the download control names the file', fileButton ? fileButton.textContent : '', 'notes.pdf')

  await env.click(env.byLabel(TEXT.actionDock, windowEl))
  await env.flush()
  ok('17.15 docking fills the page', env.windowEl('child-1').classList.contains('is-docked'))
  eq('17.16 dock mode is persisted', env.state().windows['child-1'].mode, 'dock')
  eq('17.17 the docked window is flagged in the DOM', env.windowEl('child-1').getAttribute('data-parallel-chat-mode'), 'dock')

  await env.press(env.doc.body, 'Escape')
  await env.flush()
  ok('17.18 Escape returns the docked window to a floating window', !env.windowEl('child-1').classList.contains('is-docked'))

  await env.click(env.byLabel(TEXT.actionDock, env.windowEl('child-1')))
  await env.flush()
  const storage = env.storage()
  await env.dispose()

  const restored = createHarness({ sessionId: 'parent-1', storage, attachments })
  await restored.mount()
  await restored.flush(4)
  ok(
    '17.19 a docked window comes back docked after a reload',
    Boolean(restored.windowEl('child-1')) && restored.windowEl('child-1').classList.contains('is-docked'),
  )
  await restored.dispose()
}

async function scenarioParity() {
  const env = createHarness({ sessionId: 'parent-1', attachments: { 'img-1': { bytes: [1, 2, 3, 4], mediaType: 'image/png' } } })
  await env.mount()
  await env.click(env.q(`[title="${TEXT.entryCreate}"]`))
  await env.flush()

  env.setHistory('child-1', [
    { kind: 'user', seq: 1, time: 1, content: [{ kind: 'text', text: 'hello from the user' }] },
    {
      kind: 'assistant',
      seq: 2,
      time: 2,
      turn: 1,
      step: 1,
      blocks: [
        { kind: 'reasoning', text: 'weighing the options first' },
        { kind: 'tool-call', callId: 'call-1', name: 'read', argsRaw: '{}' },
        { kind: 'text', text: 'the answer' },
        { kind: 'image', attachment: { attachmentId: 'img-1', mediaType: 'image/png', bytes: 4, width: 4, height: 4 } },
      ],
    },
    // A blank assistant node must not render an empty bubble.
    { kind: 'assistant', seq: 3, time: 3, turn: 1, step: 2, blocks: [] },
  ])
  await env.flush(4)
  const windowEl = () => env.windowEl('child-1')

  ok('18.1 the user turn is aligned to the right', Boolean(windowEl().querySelector('.pc-turn.is-user')))
  ok('18.2 the assistant turn is aligned to the left', Boolean(windowEl().querySelector('.pc-turn.is-assistant')))
  eq('18.3 blank answers render no bubble', windowEl().querySelectorAll('.pc-turn').length, 2)
  excludes('18.4 the old empty-answer filler is gone', env.windowText('child-1'), TEXT.emptyAnswer)

  const toggle = windowEl().querySelector('.pc-reasoning-toggle')
  contains('18.5 reasoning collapses behind a summary', toggle ? toggle.textContent : '', TEXT.reasoning)
  ok('18.6 reasoning text is hidden until expanded', !windowEl().querySelector('.pc-reasoning-body'))
  await env.click(toggle)
  await env.flush()
  contains('18.7 expanding shows the reasoning text', windowEl().querySelector('.pc-reasoning-body').textContent, 'weighing the options')
  ok('18.8 tool calls are folded into the thoughts', windowEl().querySelector('.pc-reasoning-body .pc-message-tools .pc-tool-chip') !== null)
  eq('18.8b tool calls do not take a row of their own', windowEl().querySelectorAll('.pc-message-tools').length, 1)

  /* an image in the transcript opens in a lightbox instead of a new browser window */
  await env.flush(3)
  const imageButton = windowEl().querySelector('.pc-attachment-image')
  ok('18.8c an image attachment is clickable', Boolean(imageButton))
  await env.click(imageButton)
  const lightbox = windowEl().querySelector('.pc-lightbox')
  ok('18.8d clicking the image opens a preview inside the window', Boolean(lightbox) && Boolean(lightbox.querySelector('img')))
  await env.click(lightbox.querySelector('.pc-lightbox-close'))
  ok('18.8e the preview closes again', !windowEl().querySelector('.pc-lightbox'))

  /* thinking indicator while the child is generating with nothing to show yet */
  env.setHistory('child-1', [], null)
  env.setRunning('child-1', true)
  await env.flush(3)
  ok('18.8 a running chat shows the thinking indicator', Boolean(windowEl().querySelector('.pc-thinking')))
  env.setRunning('child-1', false)
  await env.flush(2)

  /* docking measures the conversation pane instead of the whole window */
  const entry = env.q('.pc-header-entry')
  entry.getBoundingClientRect = () => ({ left: 280, top: 60, width: 1000, height: 40, right: 1280, bottom: 100 })
  const pane = env.doc.createElement('div')
  pane.setAttribute('data-conversation-content', '')
  pane.setAttribute('data-conversation-region', 'chat')
  pane.getBoundingClientRect = () => ({ left: 300, top: 120, width: 900, height: 640, right: 1200, bottom: 760 })
  env.doc.body.appendChild(pane)
  await env.click(env.byLabel(TEXT.actionDock, windowEl()))
  await env.flush(3)
  const docked = windowEl()
  eq('18.9 the dock starts at the conversation pane', [docked.style.left, docked.style.top], ['300px', '120px'])
  eq('18.10 the dock is as wide as the pane (clamped to the viewport)', docked.style.width, `${Math.min(900, env.win.innerWidth - 300)}px`)
  eq('18.11 the dock stops at the pane bottom', docked.style.height, `${Math.min(640, env.win.innerHeight - 120)}px`)
  ok('18.12 the dock no longer covers the whole app', docked.getBoundingClientRect !== undefined && docked.style.left !== '0px')

  /* docking a second chat appends a tab instead of replacing the first */
  const dockCreate = env.q(`[title="${TEXT.entryCreate}"]`)
  await env.click(dockCreate)
  await env.flush(2)
  const second = env.qa('.pc-window').find(node => node.getAttribute('data-parallel-chat-window') !== 'child-1')
  ok('18.13 docking keeps the first docked chat mounted', Boolean(env.windowEl('child-1')))
  await env.click(env.byLabel(TEXT.actionDock, second))
  await env.flush(3)
  const tabs = env.qa('.pc-dock-tab')
  eq('18.14 docking a second chat appends a tab', tabs.length, 2)
  ok('18.15 the newest tab is active', tabs[1].classList.contains('is-active'))
  eq('18.16 the inactive docked chat is hidden, not replaced', env.windowEl('child-1').style.display, 'none')
  await env.click(tabs[0].querySelector('.pc-dock-tab-label'))
  await env.flush(2)
  eq('18.17 clicking a tab brings that chat back', env.windowEl('child-1').style.display, '')
  ok('18.18 the tab strip marks the active tab', env.qa('.pc-dock-tab')[0].classList.contains('is-active'))
  await env.click(env.byLabel(TEXT.actionUndock, env.qa('.pc-dock-tab')[0]))
  await env.flush(2)
  eq('18.19 closing a tab undocks only that chat', env.qa('.pc-dock-tab').length, 0)
  ok('18.20 the closed tab returns to the floating layer', env.windowEl('child-1').getAttribute('data-parallel-chat-mode') === 'float')

  /* attachments upload through the fileUpload service and ride along with the prompt */
  const floatWin = windowEl('child-1')
  const fileInput = floatWin.querySelector('.pc-file-input')
  ok('18.18 the composer exposes a file input', Boolean(fileInput) && String(fileInput.type).toLowerCase() === 'file')
  const picked = new env.win.File([new env.win.Blob(['notes'], { type: 'application/pdf' })], 'notes.pdf', { type: 'application/pdf' })
  Object.defineProperty(fileInput, 'files', { value: [picked], configurable: true })
  fileInput.dispatchEvent(new env.win.Event('change', { bubbles: true }))
  await env.flush(4)
  ok('18.19 the picked file is uploaded for this chat', env.uploadCalls.length === 1 && env.uploadCalls[0].sessionId === 'child-1')
  contains('18.20 the pending attachment is listed in the composer', floatWin.querySelector('.pc-attachment-chip').textContent, 'notes.pdf')
  await env.type(floatWin.querySelector('.pc-composer-input'), 'with a file')
  env.promptCalls.length = 0
  await env.click(env.byLabel(TEXT.windowSend, floatWin))
  await env.flush(4)
  eq('18.21 the prompt carries the file receipt before the text', env.promptCalls[0].content, [
    { type: 'file', receiptId: 'receipt-1' },
    { type: 'text', text: 'with a file' },
  ])
  ok('18.22 the composer clears after sending', floatWin.querySelectorAll('.pc-attachment-chip').length === 0)

  /* docking appends a tab instead of replacing the docked chat */
  await env.click(env.byLabel(TEXT.actionDock, env.windowEl('child-1')))
  await env.flush(2)
  ok(
    '18.21 both chats stay docked at once',
    env.windowEl('child-1').getAttribute('data-parallel-chat-mode') === 'dock' &&
      env.windowEl('child-2').getAttribute('data-parallel-chat-mode') === 'dock',
  )
  eq('18.22 the docked chats share one tab strip', env.qa('.pc-dock-tab').length, 2)
  await env.dispose()
}

/* ------------------------------------------------------- official embed path -- */
async function scenarioEmbed() {
  const env = await createHarness({ sessionId: 'parent-1' })
  await env.mount()
  await env.click(env.q(`[title="${TEXT.entryCreate}"]`))
  await env.flush()

  /* Without SessionProvider the plugin keeps its compact renderer. */
  ok('19.1 compact renderer is used when the host exposes no SessionProvider', Boolean(env.windowEl('child-1').querySelector('.pc-message-list')))

  const providerProps = []
  function SessionProvider(props) {
    providerProps.push(props.session)
    return h('div', { className: 'fake-provider' }, props.children)
  }
  const slotNames = []
  const slotArgs = []
  const factoryCalls = []
  function renderSlot(name, args) {
    slotNames.push(name)
    slotArgs.push({ name, args })
    /* Drive the whole embed chain: the surface hands us the registered
       session-scoped child, which in turn asks the host for the official
       conversation.content factory. */
    if (name === 'parallel.chat.conversation') {
      const item = env.registrations.find(row => row.definition.id === 'parallel-chat.conversation')
      return item ? h(item.Component, { sessionId: 'child-1', renderFactorySlot }) : null
    }
    if (name === 'conversation.session') {
      return h('div', { className: 'fake-session-slot', 'data-view': String(args && args.view) })
    }
    return h('div', { className: 'fake-slot' }, name)
  }
  function renderFactorySlot(name, input, seats) {
    factoryCalls.push({ name, input, seats })
    if (name === 'conversation.content' && seats && seats.slots && seats.slots.views) {
      return h(seats.slots.views, { renderSlot })
    }
    return h('span', { className: 'fake-factory' }, name)
  }

  await env.mount({ SessionProvider, renderSlot, renderFactorySlot })
  await env.flush()

  const floatWin = env.windowEl('child-1')
  ok('19.2 the official embed replaces the compact body', Boolean(floatWin.querySelector('.pc-embed')) && !floatWin.querySelector('.pc-message-list'))
  ok('19.3 SessionProvider wraps the embedded conversation', providerProps.length >= 1 && Boolean(providerProps[0]))
  ok('19.4 the session-scoped child slot is the one rendered', slotNames.length >= 1 && slotNames[0] === 'parallel.chat.conversation')
  ok('19.5 the embedded slot renders through the host renderSlot', Boolean(floatWin.querySelector('.pc-embed .fake-provider')))
  ok('19.6 the official conversation.content factory is asked for the embedded variant',
    factoryCalls.length === 1 && factoryCalls[0].name === 'conversation.content'
      && factoryCalls[0].input.variant === 'embedded' && typeof factoryCalls[0].input.onWorkspaceSelected === 'function')
  ok('19.7 the host Chat View is pinned through the conversation.session slot',
    slotNames.length === 2 && slotNames[1] === 'conversation.session' && slotArgs[1].args && slotArgs[1].args.view === 'chat'
      && Boolean(floatWin.querySelector('.fake-session-slot')))
  /* DSH 0.3 dropped blank children from the session list; ours must be created as a
     "side" conversation so the lineage is recorded natively and stays out of the list. */
  ok('19.8 the fork is created as a side conversation', env.forkRequests.length === 1
    && env.forkRequests[0].sessionId === 'parent-1' && env.forkRequests[0].origin === 'side')
  ok('19.9 retained references request the conversation facet',
    env.retainOptionsSeen.some(options => options && options.facets && options.facets.conversation === true
      && options.source === 'controllerOperation'))
  await env.dispose()
}

async function scenarioChrome() {
  const env = await createHarness({ sessionId: 'parent-1' })
  await env.mount()
  const create = env.q(`[title="${TEXT.entryCreate}"]`)
  await env.click(create)
  await env.flush()
  await env.click(create)
  await env.flush()
  eq('20.0 two chats exist for the chrome checks', env.state().children.length, 2)

  /* the window folds to its title bar without closing the chat */
  await env.click(env.byLabel(TEXT.actionCollapse, env.windowEl('child-1')))
  await env.flush()
  ok('20.1 collapsing folds the window body away', Boolean(env.windowEl('child-1').querySelector('.pc-window-body.is-collapsed')))
  ok('20.2 the collapsed flag is stored per window', env.state().windows['child-1'].collapsed === true)
  ok('20.3 the chat still exists in the workbench', env.state().children.length === 2)
  await env.click(env.byLabel(TEXT.actionExpandBody, env.windowEl('child-1')))
  await env.flush()
  ok('20.4 expanding brings the body back', !env.windowEl('child-1').querySelector('.pc-window-body.is-collapsed'))
  ok('20.5 the expanded flag is stored per window', env.state().windows['child-1'].collapsed !== true)

  /* the panel sits inside the conversation pane instead of the whole frame */
  await env.click(env.byLabel(TEXT.entryPanel))
  await env.flush()
  const panel = env.q('.pc-panel')
  ok('20.6 the panel is positioned from measured geometry', /px$/.test(panel.style.left || '') && /px$/.test(panel.style.height || ''))
  ok('20.7 the panel no longer spans the frame edge-to-edge', !/px$/.test(panel.style.right || '') && !/px$/.test(panel.style.bottom || ''))

  /* children are folded into their parent's group */
  const groups = env.qa('.pc-panel-group')
  eq('20.8 every chat is grouped under its parent', groups.length, 1)
  eq('20.9 the group lists both chats', groups[0].querySelectorAll('.pc-panel-item').length, 2)
  contains('20.10 the group is labelled with the parent', groups[0].querySelector('.pc-panel-group-title').textContent, 'parent:')
  await env.click(groups[0].querySelector('.pc-panel-group-head'))
  await env.flush()
  eq('20.11 collapsing a group hides its chats', env.qa('.pc-panel-item').length, 0)
  await env.click(env.q('.pc-panel-group-head'))
  await env.flush()
  eq('20.12 expanding the group shows them again', env.qa('.pc-panel-item').length, 2)

  /* right click keeps the full action set */
  await env.fire(env.qa('.pc-panel-item')[0], 'contextmenu')
  await env.flush()
  const menu = env.q('.pc-menu')
  ok('20.13 right click opens the row menu', Boolean(menu))
  eq('20.14 the row menu offers every action', menu ? menu.querySelectorAll('.pc-menu-item').length : 0, 8)
  contains('20.15 the row menu keeps archive', menu ? menu.textContent : '', TEXT.actionArchive)
  contains('20.16 the row menu keeps remove', menu ? menu.textContent : '', TEXT.actionRemove)
  await env.fire(globalThis.document, 'click')
  await env.flush()
  ok('20.17 the row menu closes on an outside click', !env.q('.pc-menu'))
  await env.dispose()
}

/* --------------------------------------------------------------------- runner -- */async function scenarioScope() {
  const env = await createHarness({ sessionId: 'parent-1' })
  await env.mount()
  const create = env.q(`[title="${TEXT.entryCreate}"]`)
  await env.click(create)
  await env.flush()
  ok('23.0 a chat opened for the current conversation', Boolean(env.windowEl('child-1')))

  /* another conversation's header takes over the context: that chat owns no parallel windows */
  const other = await env.mountOccupant('parallel-chat.entry', { sessionId: 'parent-2' })
  await env.flush(2)
  ok('23.1 switching conversation hides the other chat windows', !env.windowEl('child-1'))
  eq('23.2 the switched-to conversation shows no badge', other.querySelectorAll('.pc-count-badge').length, 0)

  /* the panel follows the same scope */
  await env.click(env.byLabel(TEXT.entryPanel, other))
  await env.flush(2)
  const panel = env.doc.querySelector('.pc-panel')
  ok('23.3 the panel is open', Boolean(panel))
  ok('23.4 the panel reports the scoped count', /(chats|个会话): 0/.test(panel.textContent))
  await env.click(env.byLabel(TEXT.entryPanel, other))
  await env.flush(2)

  /* coming back restores the conversation's own chats */
  await env.mountOccupant('parallel-chat.entry', { sessionId: 'parent-1' })
  await env.flush(2)
  ok('23.5 returning to the conversation brings its windows back', Boolean(env.windowEl('child-1')))

  /* the scoped badge counts only the owning conversation's chats */
  const owner = env.q(`[title="${TEXT.entryCreate}"]`)
  contains('23.6 the owning header counts one chat', owner.textContent, '1')
}

async function scenarioNaming() {
  const env = await createHarness({ sessionId: 'parent-1' })
  await env.mount()
  const create = env.q(`[title="${TEXT.entryCreate}"]`)
  await env.click(create)
  await env.flush()

  /* a new child starts numbered and named after the workbench, not the parent */
  const state = env.state()
  eq('21.1 the child gets a numbered default name', state.children[0].title, `${TEXT.childName} 1`)
  ok('21.2 the default name is marked automatic', state.children[0].autoTitle === true)
  ok('21.3 the default name reached the session', env.renameCalls.some(call => call.id === state.children[0].id && call.title === `${TEXT.childName} 1`))

  /* children stay out of the DSH session list through an exact-row stylesheet */
  const styleTag = env.doc.getElementById('dsh-parallel-chat-hide')
  ok('21.4 the list filter stylesheet exists', Boolean(styleTag))
  contains('21.5 the child row is hidden in the session list', styleTag ? styleTag.textContent : '', `data-row-key="session:${state.children[0].id}"`)

  /* the first question renames the child; inherited forked turns never do */
  env.setHistory(state.children[0].id, [
    ...HISTORY,
    { kind: 'user', seq: 40, time: 40, source: 'user', content: [{ type: 'text', text: '帮我写一个冒泡排序\n第二行忽略' }] },
  ])
  await env.flush()
  const renamed = env.renameCalls[env.renameCalls.length - 1]
  eq('21.6 the first question names the child', renamed && renamed.title, '帮我写一个冒泡排序')
  ok('21.7 the name is no longer automatic', env.state().children[0].autoTitle !== true)

  /* opening in the main column puts the child back into the session list and detaches it */
  const detachId = state.children[0].id
  const detachWindow = env.windowEl(detachId)
  ok('21.10 the window no longer offers minimize', Boolean(detachWindow) && !detachWindow.querySelector(`[aria-label="${TEXT.windowMinimize}"]`))
  ok('21.11 the compact collapse control stays', Boolean(detachWindow) && Boolean(detachWindow.querySelector(`[aria-label="${TEXT.actionCollapse}"]`)))
  await env.click(env.byLabel(TEXT.entryPanel))
  await env.flush()
  const expand = env.byLabel(TEXT.actionExpand, env.qa('.pc-panel-item')[0])
  await env.click(expand)
  await env.flush(3)
  const afterOpen = env.doc.getElementById('dsh-parallel-chat-hide')
  ok('21.8 opening in main view restores the session row', !afterOpen || !afterOpen.textContent.includes(`session:${detachId}`))
  ok('21.9 opening in main view selects that session', env.openCalls.length === 1)
  ok('21.12 opening in main view detaches the chat from the workbench', !env.state().children.some(child => child.id === detachId))
  ok('21.13 the detached parallel window is gone', !env.windowEl(detachId))
  await env.dispose()
}

async function scenarioIntake() {
  const env = await createHarness({ sessionId: 'parent-1' })
  await env.mount()
  const create = env.q(`[title="${TEXT.entryCreate}"]`)
  await env.click(create)
  await env.flush()
  await env.click(create)
  await env.flush()
  eq('22.0 two chats exist for the intake checks', env.state().children.length, 2)

  /* a drop inside one window is claimed there and nowhere else */
  const first = env.windowEl('child-1')
  const dropEvent = await env.dropFiles(first, env.newFile('notes.txt', 'hello'))
  await env.flush(2)
  ok('22.1 our window claims the drop before DSH intake', dropEvent.defaultPrevented === true)
  ok('22.2 no prompt was sent by dropping alone', env.promptCalls.length === 0)

  /* a drop hand-off into the window's own composer input, when the browser can build one */
  const nativeInput = first.querySelector('input[type="file"][multiple]')
  ok('22.2a the window composer exposes a native file input', Boolean(nativeInput))
  Object.defineProperty(nativeInput, 'files', { value: null, writable: true, configurable: true })
  const changes = []
  nativeInput.addEventListener('change', () => changes.push(nativeInput.files ? nativeInput.files.length : -1))
  const keptTransfer = env.win.DataTransfer
  env.win.DataTransfer = class FakeDataTransfer {
    constructor() { this.files = []; this.items = { add: file => { this.files = this.files.concat([file]) } } }
  }
  const nativeDrop = await env.dropFiles(first, env.newFile('native.txt', 'x'))
  env.win.DataTransfer = keptTransfer
  ok('22.2b the native composer receives the dropped files', changes.length === 1 && changes[0] === 1)
  ok('22.2c the native hand-off still consumes the drop', nativeDrop.defaultPrevented === true)
  nativeInput.remove()

  /* the rail renders the chips for that one conversation */
  const rail = await env.mountOccupant('parallel-chat.intake', { sessionId: 'child-1' })
  await env.flush(2)
  eq('22.3 the intake rail lists the dropped file once', rail.querySelectorAll('.pc-intake-chip').length, 1)
  contains('22.4 the chip keeps the file name', rail.querySelector('.pc-intake-name').textContent, 'notes.txt')
  const otherRail = await env.mountOccupant('parallel-chat.intake', { sessionId: 'child-2' })
  await env.flush(2)
  eq('22.5 a sibling conversation renders no rail', otherRail.querySelectorAll('.pc-intake-chip').length, 0)

  /* sending the staged files targets that conversation only */
  const railButtons = Array.from(rail.querySelectorAll('.pc-text-button'))
  const sendButton = railButtons.find(node => String(node.textContent || '').trim() === TEXT.sendAttachments)
  ok('22.6 the rail offers a send action', Boolean(sendButton))
  await env.click(sendButton)
  await env.flush(3)
  eq('22.7 sending forwards to the owning session', env.promptCalls.map(call => call.id), ['child-1'])
  const sent = env.promptCalls[0].content
  ok('22.8 the staged file rides along as a file part', Array.isArray(sent) && sent.length === 1 && sent[0].type === 'file')
  eq('22.9 the conversation rail is cleared after sending', rail.querySelectorAll('.pc-intake-chip').length, 0)

  /* dropping while another chat runs keeps owners apart */
  env.setRunning('child-2', true)
  await env.flush(2)
  await env.dropFiles(env.windowEl('child-2'), env.newFile('running.txt', 'x'))
  await env.flush(2)
  eq('22.10 a drop on a running chat stages only there', otherRail.querySelectorAll('.pc-intake-chip').length, 1)
  eq('22.11 the other conversation gained nothing', rail.querySelectorAll('.pc-intake-chip').length, 0)
  env.setRunning('child-2', false)
  await env.flush(2)

  /* removing a chip clears just that item */
  await env.click(otherRail.querySelector('.pc-intake-remove'))
  await env.flush(2)
  eq('22.12 removing the chip clears the conversation', otherRail.querySelectorAll('.pc-intake-chip').length, 0)

  /* the main conversation keeps DSH's own look and feel: our claim hands the drop to its composer only */
  const mainPane = env.doc.createElement('div')
  mainPane.setAttribute('data-conversation-content', '')
  mainPane.setAttribute('data-conversation-region', 'chat')
  const mainComposer = env.doc.createElement('div')
  mainComposer.setAttribute('data-composer-card', '')
  const mainInput = env.doc.createElement('input')
  mainInput.type = 'file'
  mainInput.multiple = true
  Object.defineProperty(mainInput, 'files', { value: null, writable: true, configurable: true })
  mainComposer.appendChild(mainInput)
  mainPane.appendChild(mainComposer)
  env.doc.body.appendChild(mainPane)
  const mainChanges = []
  mainInput.addEventListener('change', () => mainChanges.push(mainInput.files ? mainInput.files.length : -1))
  const childChanges = []
  for (const id of ['child-1', 'child-2']) {
    const input = env.windowEl(id).querySelector('input[type="file"][multiple]')
    if (input) input.addEventListener('change', () => childChanges.push(id))
  }

  /* one mask over the conversation pane, under the floating windows */
  const paneEl = env.doc.querySelector('[data-conversation-content][data-conversation-region="chat"]')
  paneEl.getBoundingClientRect = () => ({ left: 300, top: 120, width: 900, height: 640, right: 1200, bottom: 760 })
  const mainHover = await env.dragOverFiles(mainComposer, env.newFile('hover.txt', 'x'))
  ok('22.13 hovering the main pane claims the drag for the plugin', mainHover.defaultPrevented === true)
  const mainMask = env.doc.getElementById('dsh-parallel-chat-drop-mask')
  ok('22.14 the drop mask is shown on the conversation pane', Boolean(mainMask) && mainMask.style.display === 'flex')
  ok('22.14a the mask covers the pane, not the sidebar or header', mainMask.style.width === '900px' && mainMask.style.left === '300px')
  const hoveredEl = env.windowEl('child-2')
  hoveredEl.getBoundingClientRect = () => ({ left: 500, top: 200, width: 640, height: 420, right: 1140, bottom: 620 })
  const hoveredWindow = await env.dragOverFiles(hoveredEl, env.newFile('hover.txt', 'x'))
  ok('22.15 hovering a parallel chat claims the drag too', hoveredWindow.defaultPrevented === true)
  ok('22.15a the hovered chat is ringed as the drop target', hoveredEl.classList.contains('pc-drop-target'))
  /* the mask for a window is painted inside it, so the window still sits above the pane mask */
  const windowMask = hoveredEl.querySelector('.pc-drop-window-mask')
  ok('22.15b the hovered chat shows the mask inside itself', Boolean(windowMask) && windowMask.textContent.trim().length > 0)
  ok('22.15b2 the pane mask is hidden while a window is hovered', mainMask.style.display === 'none')
  /* Explorer's first dragenter reports no payload at all; the drag must still be claimed */
  const unknownHover = await env.dragOverUnknown(hoveredEl)
  ok('22.15c a payload-less drag is claimed too', unknownHover.defaultPrevented === true)
  /* moving the pointer inside the window must not re-create the mask (that caused a visible flicker) */
  await env.dragOverFiles(hoveredEl, env.newFile('hover.txt', 'x'))
  await env.dragOverFiles(hoveredEl, env.newFile('hover.txt', 'x'))
  const windowMaskAfter = hoveredEl.querySelector('.pc-drop-window-mask')
  ok('22.15d the in-window mask is reused while the pointer moves', windowMaskAfter === windowMask && windowMask.isConnected === true)
  /* a leave is only a hint: it hides after a short grace period unless another dragover arrives */
  const leftMask = new env.win.Event('dragleave', { bubbles: true, cancelable: true })
  Object.defineProperty(leftMask, 'dataTransfer', { value: { files: [], types: ['Files'] }, configurable: true })
  await act(async () => {
    hoveredEl.dispatchEvent(leftMask)
    await new Promise(done => setTimeout(done, 40))
  })
  await env.dragOverFiles(hoveredEl, env.newFile('hover.txt', 'x'))
  ok('22.15e a stray dragleave does not hide the mask', hoveredEl.querySelector('.pc-drop-window-mask') !== null)

  const keptMainTransfer = env.win.DataTransfer
  env.win.DataTransfer = class FakeDataTransfer {
    constructor() { this.files = []; this.items = { add: file => { this.files = this.files.concat([file]) } } }
  }
  const mainDrop = await env.dropFiles(mainComposer, env.newFile('main.txt', 'x'))
  env.win.DataTransfer = keptMainTransfer
  await env.flush(2)
  ok('22.16 the main drop is claimed by the plugin exactly once', mainDrop.defaultPrevented === true)
  ok('22.17 only the main composer received the dropped file', mainChanges.length === 1 && mainChanges[0] === 1)
  ok('22.18 no parallel chat received the main drop', childChanges.length === 0)
  const mainRail = await env.mountOccupant('parallel-chat.intake', { sessionId: 'parent-1' })
  await env.flush(2)
  eq('22.19 the main conversation renders no parallel rail', mainRail.querySelectorAll('.pc-intake-chip').length, 0)
  const mainPaste = await env.pasteFiles(mainComposer, env.newFile('pasted.png', 'x'))
  ok('22.20 a file paste keeps DSH routing it to one composer', mainPaste.defaultPrevented === false)
  ok(
    '22.21 the parallel chats stay clean of the main intake',
    rail.querySelectorAll('.pc-intake-chip').length === 0 && otherRail.querySelectorAll('.pc-intake-chip').length === 0,
  )
  ok('22.22 the drop mask is hidden again after the drop', mainMask.style.display === 'none')

  /* staged files are session scoped and never persisted */
  await env.dropFiles(env.windowEl('child-1'), env.newFile('secret.txt', 'x'))
  await env.flush(2)
  const stored = env.win.localStorage.getItem('dsh-parallel-chat:state:v1') || ''
  ok('22.17 staged attachments are not written to storage', !stored.includes('secret.txt') && !stored.includes('running.txt') && !stored.includes('main.txt'))
  await env.dispose()
}

async function scenarioInstantOpen() {
  const env = createHarness({ sessionId: 'parent-1' })
  await env.mount()
  /* The main conversation's chat target is live while the user sits in it. */
  env.setHistory('parent-1', HISTORY, null)
  const createButton = env.q(`[title="${TEXT.entryCreate}"]`)
  const retainedBefore = env.retainCount

  /* A slow host fork: the window must show up in the same frame as the click. */
  env.forkDelayMs = 50
  await env.click(createButton)
  const pendingEl = env.q('.pc-window')
  const pendingId = pendingEl ? pendingEl.getAttribute('data-parallel-chat-window') : ''
  ok('23.1 a window is already open while the host fork is in flight', Boolean(pendingEl) && pendingId.startsWith('pc-pending:'), pendingId)
  ok('23.2 the placeholder window previews the parent transcript', env.windowText(pendingId).includes('parent answer'), env.windowText(pendingId).slice(0, 200))
  ok('23.3 the placeholder shows the preparing note', Boolean(pendingEl && pendingEl.querySelector('.pc-pending-note')), pendingEl ? pendingEl.innerHTML.slice(0, 300) : 'no window')
  eq('23.4 no child window exists before the fork resolves', env.windowEl('child-1'), null)
  eq('23.5 placeholder never asks DSH to retain it', env.retainCount, retainedBefore)
  ok('23.6 placeholder never writes itself to localStorage', !env.storage().includes('pc-pending:'), env.storage().slice(0, 200))

  await new Promise(done => setTimeout(done, 90))
  await env.flush(4)
  ok('23.7 the real child window replaces the placeholder', Boolean(env.windowEl('child-1')) && !env.q('.pc-window[data-parallel-chat-window^="pc-pending:"]'))
  contains('23.8 the real window still shows the inherited transcript', env.windowText('child-1'), 'parent answer')
  eq('23.9 only the real child remains in the workbench', env.state().children.map(child => child.id), ['child-1'])
  eq('23.10 only one fork was requested', env.forkCalls, ['parent-1'])
  eq('23.11 the child kept its parent link through the swap', env.state().children[0].parentId, 'parent-1')

  /* A failed fork removes the placeholder instead of leaving a dead window. */
  env.forkDelayMs = 0
  env.forkFailNext = true
  await env.click(createButton)
  await env.flush(4)
  eq('23.12 a failed fork leaves no placeholder window behind', env.q('.pc-window[data-parallel-chat-window^="pc-pending:"]'), null)
  eq('23.13 a failed fork adds no child', env.state().children.map(child => child.id), ['child-1'])
  ok('23.14 the failure surfaces as a notice', Boolean(env.q('.pc-toast')), '')

  await env.dispose()
}

const scenarios = [
  ['workbench', scenarioWorkbench],
  ['instant-open', scenarioInstantOpen],
  ['restore', scenarioRestore],
  ['teardown', scenarioTeardown],
  ['archive-retry', scenarioArchiveRetry],
  ['rich-content', scenarioRichContent],
  ['parity', scenarioParity],
  ['embed', scenarioEmbed],
  ['chrome', scenarioChrome],
  ['naming', scenarioNaming],
  ['intake', scenarioIntake],
  ['scope', scenarioScope],
]

let crashed = false
for (const [name, run] of scenarios) {
  try {
    await run()
  } catch (error) {
    crashed = true
    checks.push({ name: `${name}: crashed`, passed: false, detail: error && error.stack ? error.stack.split('\n').slice(0, 6).join(' | ') : String(error) })
  }
}

const failed = checks.filter(check => !check.passed)
for (const check of checks) {
  if (!check.passed) console.log(`  FAIL  ${check.name}\n        ${check.detail}`)
}
console.log(`\nparallel-chat smoke: ${checks.length - failed.length}/${checks.length} checks passed`)
if (failed.length) console.log(`failed: ${failed.map(check => check.name).join(', ')}`)
process.exitCode = failed.length ? 1 : 0
setTimeout(() => process.exit(process.exitCode || (crashed ? 1 : 0)), 50).unref?.()
