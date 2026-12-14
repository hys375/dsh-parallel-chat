/* Parallel Chat — data hooks for one parallel conversation.
 *
 * Message content comes from the assembled `chat` view snapshot published by
 * `uiConversation` (the same projection the main chat renders), with a fallback that
 * folds the session event window when that projection is not populated yet.
 */
const PC_EMPTY_CHAT = { legacy: { nodes: [], partial: null } }
const PC_EMPTY_EVENTS = { entries: [] }
const PC_EMPTY_ENTRIES = []
const PC_EMPTY_SESSION = {
  running: false,
  pendingSubmissions: [],
  blank: true,
  openState: 'cold',
  lastAgentError: null,
  promptError: null,
  removed: false,
}

function pcReadObservable(observable, fallback) {
  if (!observable) return fallback
  try {
    const value = typeof observable.getSnapshot === 'function' ? observable.getSnapshot() : observable.get()
    return value === undefined || value === null ? fallback : value
  } catch (error) {
    return fallback
  }
}

function pcUseSnapshot(observable, emptyValue) {
  const subscribe = React.useCallback(listener => {
    if (!observable) return () => {}
    try {
      const dispose = observable.subscribe(listener)
      return typeof dispose === 'function' ? dispose : () => {}
    } catch (error) {
      return () => {}
    }
  }, [observable])
  const read = React.useCallback(() => pcReadObservable(observable, emptyValue), [observable, emptyValue])
  return React.useSyncExternalStore(subscribe, read, read)
}

/** Ensure a retained binding for this conversation and expose its loading/error state. */
function pcUseBinding(sessionId) {
  const key = String(sessionId || '')
  const snapshotOf = React.useCallback(() => {
    const entry = pcRetainedEntry(key)
    if (!entry) return { binding: null, error: null, loading: Boolean(key) }
    return { binding: entry.binding, error: entry.error, loading: !entry.binding && !entry.error }
  }, [key])
  const [state, setState] = React.useState(snapshotOf)
  React.useEffect(() => {
    let cancelled = false
    /* Optimistic placeholder ids are not sessions yet: never ask DSH to retain them. */
    if (pcIsPendingId(key)) return () => { cancelled = true }
    const current = pcRetainedEntry(key)
    if (current && (current.binding || current.error)) {
      setState({ binding: current.binding, error: current.error, loading: false })
      return () => {
        cancelled = true
      }
    }
    setState({ binding: null, error: null, loading: Boolean(key) })
    pcRetain(key)
      .then(binding => {
        if (!cancelled) setState({ binding, error: null, loading: false })
      })
      .catch(error => {
        const normalized = error instanceof Error ? error : new Error(pcErrorMessage(error))
        if (!cancelled) setState({ binding: null, error: normalized, loading: false })
      })
    return () => {
      cancelled = true
    }
  }, [key])
  return state
}

function pcUseSessionState(binding) {
  const observable = binding && binding.session ? binding.session : null
  return pcUseSnapshot(observable, PC_EMPTY_SESSION)
}

function pcUseEventEntries(binding) {
  const source = binding && binding.eventSource ? binding.eventSource : null
  const window = pcUseSnapshot(source, PC_EMPTY_EVENTS)
  const entries = window && Array.isArray(window.entries) ? window.entries : null
  return entries || PC_EMPTY_ENTRIES
}

/** The registered `chat` view target for one conversation (created once per session). */
function pcChatObservable(sessionId) {
  const key = String(sessionId || '')
  if (!key) return null
  if (pcRuntime.conversationBindings.has(key)) {
    const cached = pcRuntime.conversationBindings.get(key)
    // A target that was not registered yet stays uncached so a later render can pick it up.
    if (cached) return cached
  }
  const ui = pcService('uiConversation')
  let observable = null
  if (ui && typeof ui.binding === 'function') {
    try {
      const binding = ui.binding(key)
      if (binding && typeof binding.target === 'function') observable = binding.target('chat') || null
    } catch (error) {
      observable = null
    }
  }
  if (observable) pcRuntime.conversationBindings.set(key, observable)
  return observable
}

function pcUseChat(sessionId) {
  // Registration of the `chat` target may land after the first render, so resolve per render:
  // the observable identity is stable once found (cached by session).
  const observable = pcChatObservable(String(sessionId || ''))
  return pcUseSnapshot(observable, PC_EMPTY_CHAT)
}

function pcBlockText(blocks) {
  if (!Array.isArray(blocks)) return ''
  const parts = []
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue
    const kind = block.kind || block.type
    if (kind === 'text' && typeof block.text === 'string' && block.text) parts.push(block.text)
  }
  return parts.join('\n\n').trim()
}

/** Reasoning text carried by one block list (rendered as a collapsible section). */
function pcBlockReasoning(blocks) {
  if (!Array.isArray(blocks)) return ''
  const parts = []
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue
    const kind = block.kind || block.type
    if (kind === 'reasoning' && typeof block.text === 'string' && block.text) parts.push(block.text)
  }
  return parts.join('\n\n').trim()
}

function pcBlockTools(blocks) {  if (!Array.isArray(blocks)) return []
  const tools = []
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue
    const kind = block.kind || block.type
    if (kind === 'tool-call' && typeof block.name === 'string' && block.name) tools.push(block.name)
  }
  return tools
}

/** Durable image and file references carried by one block list. */
function pcBlockAttachments(blocks) {
  if (!Array.isArray(blocks)) return []
  const items = []
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue
    const kind = block.kind || block.type
    if (kind !== 'image' && kind !== 'file' && kind !== 'attachment') continue
    const ref = block.attachment || block.file || (block.attachmentId ? block : null)
    if (!ref || typeof ref !== 'object') continue
    if (!ref.attachmentId && !ref.id && !ref.name) continue
    items.push({ kind: kind === 'image' ? 'image' : 'file', ref })
  }
  return items
}

function pcErrorNodeText(node) {
  const candidates = [node && node.message, node && node.text, node && node.detail, node && node.error]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate) return candidate
    if (candidate && typeof candidate === 'object' && typeof candidate.message === 'string') return candidate.message
  }
  return pcText.windowUnavailable
}

/**
 * One assistant turn can produce several steps; DSH renders them as one turn with a single
 * process chain. Merge consecutive assistant messages so the compact view does too: one bubble,
 * one reasoning row, one tool list — not a stack of separate rows.
 */
function pcMergeAssistantRuns(messages) {
  const merged = []
  for (const message of messages) {
    const previous = merged.length ? merged[merged.length - 1] : null
    if (!previous || message.role !== 'assistant' || previous.role !== 'assistant') {
      merged.push({ ...message })
      continue
    }
    previous.text = [previous.text, message.text].filter(Boolean).join('\n\n')
    previous.reasoning = [previous.reasoning, message.reasoning].filter(Boolean).join('\n\n')
    previous.tools = (previous.tools || []).concat(message.tools || [])
    previous.attachments = (previous.attachments || []).concat(message.attachments || [])
    previous.interrupted = previous.interrupted === true || message.interrupted === true
    previous.streaming = previous.streaming === true || message.streaming === true
  }
  return merged
}

function pcMessagesFromChat(chat) {
  const messages = []
  let streaming = null
  const legacy = chat && chat.legacy ? chat.legacy : null
  if (!legacy) return { messages, streaming }
  const nodes = Array.isArray(legacy.nodes) ? legacy.nodes : []
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue
    if (node.kind === 'user' || node.kind === 'steering') {
      const text = pcBlockText(node.content)
      const attachments = pcBlockAttachments(node.content)
      if (text || attachments.length) {
        messages.push({ id: `user-${node.seq}`, role: 'user', text, attachments })
      }
      continue
    }
    if (node.kind === 'assistant') {
      const text = pcBlockText(node.blocks)
      const reasoning = pcBlockReasoning(node.blocks)
      const tools = pcBlockTools(node.blocks)
      const attachments = pcBlockAttachments(node.blocks)
      if (text || reasoning || tools.length || attachments.length) {
        messages.push({
          id: `assistant-${node.seq}`,
          role: 'assistant',
          text,
          reasoning,
          tools,
          attachments,
          interrupted: node.interrupted === true,
        })
      }
      continue
    }
    if (node.kind === 'turn-error' || node.kind === 'turn-max-tokens') {
      messages.push({ id: `notice-${node.seq}`, role: 'notice', text: pcErrorNodeText(node) })
    }
  }
  const partial = legacy.partial
  if (partial) {
    const text = pcBlockText(partial.blocks)
    const reasoning = pcBlockReasoning(partial.blocks)
    const tools = pcBlockTools(partial.blocks)
    const attachments = pcBlockAttachments(partial.blocks)
    streaming = {
      id: `partial-${partial.turn}-${partial.step}`,
      role: 'assistant',
      text,
      reasoning,
      tools,
      attachments,
      streaming: true,
    }
  }
  return { messages: pcMergeAssistantRuns(messages), streaming }
}

function pcChunkText(chunk) {
  if (typeof chunk === 'string') return chunk
  if (!chunk || typeof chunk !== 'object') return ''
  if (typeof chunk.text === 'string') return chunk.text
  if (typeof chunk.delta === 'string') return chunk.delta
  if (typeof chunk.content === 'string') return chunk.content
  return ''
}

function pcMessagesFromEvents(entries) {
  const messages = []
  let streaming = null
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    if (entry.type === 'transient') {
      const event = entry.event
      if (event && event.type === 'assistant/live-chunk' && event.data) {
        const fragment = pcChunkText(event.data.chunk)
        if (fragment) {
          const base = streaming || { id: `live-${event.seq}`, role: 'assistant', text: '', tools: [], streaming: true }
          streaming = { ...base, text: base.text + fragment }
        }
      }
      continue
    }
    const event = entry.event
    if (!event || typeof event !== 'object') continue
    const data = event.data || {}
    if (event.type === 'user/message') {
      const text = pcBlockText(data.content)
      const attachments = pcBlockAttachments(data.content)
      if (text || attachments.length) messages.push({ id: `user-${event.seq}`, role: 'user', text, attachments })
      streaming = null
    } else if (event.type === 'assistant/message') {
      const message = data.message || {}
      const text = pcBlockText(message.content)
      const reasoning = pcBlockReasoning(message.content)
      const tools = pcBlockTools(message.content)
      const attachments = pcBlockAttachments(message.content)
      if (text || reasoning || tools.length || attachments.length) {
        messages.push({
          id: `assistant-${event.seq}`,
          role: 'assistant',
          text,
          reasoning,
          tools,
          attachments,
          interrupted: data.interrupted === true,
        })
      }
      streaming = null
    } else if (event.type === 'turn/end') {
      streaming = null
    }
  }
  return { messages: pcMergeAssistantRuns(messages), streaming }
}

function pcUseMessages(sessionId, binding) {
  const chat = pcUseChat(sessionId)
  const entries = pcUseEventEntries(binding)
  return React.useMemo(() => {
    const fromChat = pcMessagesFromChat(chat)
    if (fromChat.messages.length || fromChat.streaming) return fromChat
    return pcMessagesFromEvents(entries)
  }, [chat, entries])
}

function pcLastUserText(messages) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index] && messages[index].role === 'user') return messages[index].text
  }
  return ''
}

function pcLastAnswer(messages, streaming) {
  if (streaming && streaming.text) return streaming.text
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (message && message.role === 'assistant' && message.text) return message.text
  }
  return ''
}

function pcSessionBusy(snapshot) {
  return Boolean(snapshot && snapshot.running)
}

function pcQueuedCount(snapshot) {
  if (!snapshot) return 0
  const pending = snapshot.pendingSubmissions
  return Array.isArray(pending) ? pending.length : 0
}
