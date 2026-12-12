/* Parallel Chat — client plugin entry: register surfaces and own every resource. */
function pcApply(ctx) {
  pcAttachRuntime(ctx)
  pcRestore()
  pcWarmRestoredChildren()

  ctx.effect(() => {
    if (typeof document === 'undefined' || !document.head) return () => {}
    const existing = document.querySelector('style[data-parallel-chat-css]')
    if (existing) return () => {}
    const tag = document.createElement('style')
    tag.setAttribute('data-parallel-chat-css', '1')
    tag.textContent = PC_CSS
    document.head.appendChild(tag)
    return () => {
      tag.remove()
    }
  }, 'parallel-chat:styles')

  ctx.effect(() => {
    const handler = event => pcHandleShortcut(event)
    window.addEventListener('keydown', handler, true)
    return () => {
      window.removeEventListener('keydown', handler, true)
      pcDismissNotice()
    }
  }, 'parallel-chat:shortcuts')

  ctx.effect(() => {
    pcSyncSidebarHiding()
    const off = pcStoreSubscribe(pcSyncSidebarHiding)
    return () => {
      off()
      pcClearSidebarHiding()
    }
  }, 'parallel-chat:list-filter')

  ctx.effect(() => {
    const offIntake = pcInstallFileIntake()
    const flush = () => pcFlushPersist()
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    return () => {
      offIntake()
      flush()
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
    }
  }, 'parallel-chat:intake')

  ctx.effect(() => () => {
    pcReleaseAll()
  }, 'parallel-chat:sessions')

  ctx.slots.inject('conversation.session.header.actions', () =>
    ctx.slots.register(
      {
        name: 'conversation.session.header.actions',
        id: 'parallel-chat.entry',
        order: 40,
        label: () => pcText.entryCreate,
      },
      PcHeaderEntry,
    ),
  )

  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      {
        name: 'shell.overlay',
        id: 'parallel-chat.surface',
        order: 60,
        /* The session-scoped child is what hands us SessionProvider + the official Conversation. */
        children: {
          [PC_EMBED_SLOT]: { kind: 'single', scope: 'session' },
        },
      },
      PcSurface,
    ),
  )

  ctx.slots.inject(PC_EMBED_SLOT, () =>
    ctx.slots.register(
      {
        name: PC_EMBED_SLOT,
        id: 'parallel-chat.conversation',
      },
      PcEmbeddedConversation,
    ),
  )

  ctx.slots.inject(PC_INTAKE_SLOT, () =>
    ctx.slots.register(
      {
        name: PC_INTAKE_SLOT,
        id: 'parallel-chat.intake',
        order: 20,
      },
      PcIntakeRail,
    ),
  )
}

return { inject: ['slots'], apply: pcApply }
