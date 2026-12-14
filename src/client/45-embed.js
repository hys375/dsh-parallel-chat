/* Parallel Chat — official Conversation embed (1:1 with the main view, incl. "/" and "@"). */
const PC_EMBED_SLOT = 'parallel.chat.conversation'

/** Views local for the embedded Conversation: just the stocked per-session body. */
function PcEmbeddedViews(props) {
  if (!props || typeof props.renderSlot !== 'function') return null
  /* DSH 0.3 pins the embedded occurrence to the Chat View explicitly (owner `view` prop);
     without it the view falls back to a ledger the embedded session may not have populated. */
  return h(React.Fragment, null, props.renderSlot('conversation.session', { view: 'chat' }))
}

/** Workspace pick from the embedded Hero: hand it to the host when exposed, else settle quietly. */
function pcNoWorkspacePick() {
  return Promise.resolve()
}

/** Phase/hero derivation mirroring the official Conversation host, defensively. */
function pcEmbeddedPhase(session, conversation, summaryBlank) {
  const blank = !session || session.blank === true
  const awaiting = session ? session.awaitingFirstTurn === true : true
  const running = session ? session.running === true : false
  const activeTargets = conversation ? conversation.activeTargets : null
  const targetCount = activeTargets && typeof activeTargets.size === 'number' ? activeTargets.size : 0
  const active = targetCount > 0 || (!blank && !awaiting) || running
  const shellPhase = active ? 'active' : session && session.promptAttempted ? 'engaging' : 'blank'
  const openState = session ? session.openState : undefined
  const settling = shellPhase === 'blank' && openState === 'loading' && summaryBlank !== true
  const hero = shellPhase === 'blank' && (openState === 'open' || summaryBlank === true)
  return settling ? 'settling' : hero ? 'hero' : 'active'
}

/** Inner body: render the official `conversation.content` factory for this session. */
function PcEmbeddedBody(props) {
  const sessionId = String(props.sessionId)
  const useSession = typeof props.useSession === 'function' ? props.useSession : null
  const useSessions = typeof props.useSessions === 'function' ? props.useSessions : null
  const useConversation = typeof props.useConversation === 'function' ? props.useConversation : null
  const session = useSession ? useSession(value => value) : undefined
  const conversation = useConversation ? useConversation(value => value) : undefined
  const summaryBlank = useSessions
    ? useSessions(state => (state && state.byId ? state.byId[sessionId]?.blank : undefined))
    : undefined
  const phase = pcEmbeddedPhase(session, conversation, summaryBlank)
  const hero = phase === 'hero'
  const onWorkspaceSelected = typeof props.openWorkspace === 'function' ? props.openWorkspace : pcNoWorkspacePick
  return props.renderFactorySlot(
    'conversation.content',
    { variant: 'embedded', phase, hero, onWorkspaceSelected },
    { slots: { views: PcEmbeddedViews } },
  )
}

/** Slot body: guard the hooks so an unusable embed degrades to nothing instead of throwing. */
function PcEmbeddedConversation(props) {
  if (!props || !props.sessionId) return null
  if (typeof props.renderFactorySlot !== 'function') return null
  return h(PcEmbeddedBody, props)
}

/** Does this host expose everything the official embed needs? */
function pcEmbedAvailable(embed) {
  if (!embed) return false
  if (!embed.SessionProvider) return false
  return typeof embed.renderSlot === 'function'
}
