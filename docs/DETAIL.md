# Parallel Chat (并行对话)

Turn the conversation you are reading into a workbench: fork it into independent child sessions
and drive them side by side in floating windows, each streaming on its own.

把当前对话复制成多个独立的子对话，在悬浮窗口里同时运行、各自流式输出；也可以把某个窗口停靠到主对话区，
像分屏一样并排看两路回答。

## What it adds

A **Parallel** button in the conversation header (and `Ctrl/Cmd+Alt+N`) forks the open conversation
through DSH's own session fork, opens a floating window for the child and keeps the parent
untouched. A second header button (and `Ctrl/Cmd+Alt+P`) toggles the workbench panel, which lists
every child with its parent, creation time, run state and queue, and offers show/hide, open in main
view, copy, regenerate, stop, rename, archive and remove.

## How it works

- Two public slots: `conversation.session.header.actions` for the buttons, `shell.overlay` for the
  windows, panel and notices. No Host code, no new services, no new event types.
- Each window body is DSH's **own** Conversation, not a copy: the overlay entry declares a
  session-scoped child slot, which makes the slot renderer hand it `SessionProvider` and
  `renderSlot`; inside the provider the child entry renders
  `renderFactorySlot('conversation.content', { variant: 'embedded', … })` — the same composition
  `@deepseek-ai/dsh-client-ui-subagent` uses for its sidebar chat. Message rendering, streaming,
  reasoning/tool groups, the composer with `/` commands, `@` references, attachments, model label and
  stop therefore behave exactly as in the main view, for any retained session.
- Opening is optimistic: the window appears in the same frame as the click, showing the parent's
  transcript as a preview behind a "preparing…" note, while DSH forks the session in the
  background. The placeholder is then swapped for the real child window (no blank flash); a failed
  fork removes the placeholder and shows a toast. Placeholders are never retained or persisted.
- Child sessions come from `ctx.sessions.fork({ sessionId, origin: 'side' })`; DSH 0.3 records
  them as the source conversation's side children (so the name and lineage stay native and the
  session list no longer shows them as loose sessions). One retained client reference per child
  backs the `SessionProvider` and is released when the chat is removed or the plugin unloads.
- Floating windows can be dragged anywhere and resized freely from any of eight handles (edges and
  corners): the opposite side stays anchored, the minimum is 300×200, the frame never leaves the
  viewport, and every geometry change is persisted.
- Any window can be docked over the conversation pane and restored (press `Esc` or the title-bar
  button). The dock measures `[data-conversation-content][data-conversation-region="chat"]`, so it
  follows sidebar collapse/expand, window resizes and frame animations while leaving the sidebar,
  title bar and drawers usable. Docking is additive: docked chats share the pane as tabs appended in
  docking order, each tab closing on its own, and the active tab is remembered.
  Docked chats skip drag, resize and layout operations, and docks survive a reload.
- Children are named `子对话 N` / `Chat N`, renamed after their first own question, and kept out of
  the DSH session list through an exact-row stylesheet until “Open in main view” detaches the chat:
  it returns to the list, becomes a normal conversation in the main column, and its parallel window
  and workbench row disappear without archiving anything.
- Attachments stay per conversation: a drop or paste inside one window is claimed there in the
  capture phase (DSH routes document drops to every mounted composer), uploaded for that session and
  staged in that session's own `conversation.input.dock` entry, so one drop can only feed one chat.
- Only the conversation being touched re-renders: the overlay subscribes to a primitive open-set key,
  window entries are memoized, hidden dock tabs skip layout/paint, and dragging one window does not
  reconcile the others nor rewrite storage per pointer move.
- Layouts, geometry and the workbench list persist in `localStorage`
  (`dsh-parallel-chat:state:v1`), so a reload restores open windows and keeps closed ones closed.
- Styling uses `--dsw-alias-*` theme tokens only, a single tagged stylesheet that is removed on
  unload, and honours `prefers-reduced-motion`.

## Limits

DSH exposes no client-side session delete, so “Delete” stops the chat, archives the session and
drops the workbench row so it does not come back. Fork uses DSH's default boundary (end of the current
transcript); branching from a specific historical message is planned. A window and the main view
showing the same session share one draft and one submission state (that is how DSH's input hub is
keyed), so drive a given session in one place at a time.
