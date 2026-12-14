# Parallel Chat (并行对话)

English | [中文](README.zh-CN.md)

A DeepSeek Harness client plugin that turns one conversation into a **workbench of parallel
conversations**. Every child chat is a real, independent DSH session — forked from the
conversation you are looking at, launched in its own floating window, streaming on its own.

- fork uses DSH's native session fork (`ctx.sessions.fork`), so a child starts with the parent's
  full usable context and a normal session record in the sidebar;
- children never modify the parent and never see each other — one child's prompt, stop, stream or
  failure cannot touch another;
- windows are draggable and freely resizable from **any edge or corner** (the south-east corner is
  always visible as a size cue, the other seven fade in on hover; minimum 300×200, always kept on
  screen, and the geometry is remembered); minimizable and closeable; closing a window only hides it, the
  conversation stays in the workbench and in DSH;
- layout, window geometry and the workbench list survive a page reload.

---

## Install

### From GitHub (recommended for other users)

The Client bundle (`client.js`) is committed, so a clone needs no build step:

```
dsh plugin --profile desktop add "github:hys375/dsh-parallel-chat"
```

or, with the repo already cloned:

```
dsh plugin --profile desktop add "<absolute path to this folder>"
```

Then reload the DSH page. The same command works for the web build (`dsh plugin add …` against
the profile you run), and `Plugins → Add plugin` in the GUI does the same thing through the
Plugin Manager.

### From the Plugin Manager (GUI)

1. Open **Plugins** → **Add plugin**.
2. Choose the plugin folder (the one containing `package.json`).
3. Enable it, then reload the DSH page.

### From source

```
node build.mjs        # rebuilds client.js from src/client/*.js
```

`client.js` is the only runtime artifact; `src/` and `build.mjs` are shipped for maintainers.
The browser module id inside `client.js` is taken from `package.json` → `name` (DSH resolves the
manifest package name as the module id), so renaming the package only needs a rebuild.

### Requirements

- DeepSeek Harness with **Client plugins** enabled (any recent desktop build; the plugin only uses
  the documented `ctx.slots`, `ctx.sessions`, `ctx.uiConversation` and `ctx.uiWorkspace` surfaces).
- Nothing else: the plugin has **no runtime dependencies** and ships no Host code.

---

## Use

| Where | What |
| --- | --- |
| Header button **Parallel** | Fork the open conversation and open its floating window |
| Header button 🪟 | Toggle the workbench panel (right drawer) |
| `Ctrl/Cmd + Alt + N` | Same as **Parallel** |
| `Ctrl/Cmd + Alt + P` | Toggle the panel |

Inside a window: type and press **Enter** (Shift+Enter for a newline) — the message goes to that
child session only. The header dot shows **idle / running / error**, the badge shows queued turns.
**Stop** cancels that child only. **Open in main view** detaches it: the chat becomes a normal
session in the main column and its parallel window disappears (nothing is archived).
The header’s **⛶ Fill the page** button docks that chat into the conversation pane: it covers the
conversation pane only (the sidebar, title bar and any open drawer stay usable) and follows the
sidebar as it collapses/expands and as the window is resized. Docking is additive — docking another
chat does **not** replace the first one: every docked chat gets a tab in the strip above the pane
(like browser tabs, appended after the previous one), and clicking a tab switches to it. Each tab
has a **×** that undocks that chat alone; **⤡ Back to window** — or **Esc** on the active tab — turns it back into a floating window. Docked chats ignore drag/resize and layout buttons, and both
their docked state and the active tab survive a reload. A single docked chat shows no tab strip.

The **⌃ Collapse window** button in the title bar folds a chat down to its header without closing
it, and **⌄ Expand window** brings the body back; the collapsed flag is stored per window so a
reload keeps it. Several collapsed chats can be stacked at the same spot. There is exactly one
collapse control per window — no separate minimize button.

A new chat is named **子对话 1 / 子对话 2** (or **Chat 1**, **Chat 2** in English) instead of
inheriting the parent's title, and the first question you send renames it after that question
(trimmed to a short title, first line only). A manual rename keeps the name and disables the
automatic one.

Parallel chats do **not** show up in the DSH session list while they live in the workbench: the
plugin keeps an exact-row stylesheet keyed on DSH's own `data-row-key="session:<id>"` attribute, so
only those rows are hidden and nothing else in the list changes. **Open in main view** restores the
chat to the session list and selects it; removing it from the workbench drops the hidden row too.

The **+** button in the composer (and pasting) attaches images and files, which upload through the
Host's `fileUpload` service and are sent with the prompt as `file` parts before the text.
Messages follow the main conversation layout: user bubbles on the right, assistant blocks on the
left, thinking with a live shimmer + dots, and reasoning collapsed behind a **Reasoning** toggle.

Message text is rendered as **Markdown** (headings, lists, quotes, tables, fenced code, links,
bold/italic/inline code, images). Image and file attachments are resolved through the retained
session’s `readAttachment` and shown inline: images expand to full size, files render as a
download control with name and size.

The panel is anchored inside the conversation pane (it uses the same measurement as the dock, so it
never covers the title bar or the sidebar), groups every chat under the chat it was forked from with
a collapsible group header, and lists creation time, status and queue per row. Clicking a row's title
opens (or focuses) that chat. Every row offers, both as inline buttons and as a right-click menu:
show / hide window, open in main view, copy answer, regenerate, stop, rename, archive, delete. A
**delete** is final for the workbench: it stops the chat, archives the session and drops the record,
so the row does not come back — the confirmation says so. **Archive** does the same to the session
list without stopping a running chat first; both leave the workbench for good.

Layout buttons: **Free** (drag anywhere), **Tile** (grid), **Columns** (side by side), **Reset**
(default geometry). Windows restore after a reload; a window you closed stays closed.

Opening a parallel chat is optimistic: the window — showing the parent's transcript as a preview
behind a “preparing…” note — appears in the same frame as the click while DSH forks the session
in the background. When the fork resolves the placeholder is swapped for the real child window
(its position, dock state and focus order carry over) instead of leaving a blank window first; if
the fork fails the placeholder disappears and a toast explains why. Placeholders are never
retained, never persisted, and never receive a prompt.

---

## Architecture

```
parallel-chat/
├─ package.json            # bundle manifest (dsh.bundle.patch + dsh.client)
├─ cordis.patch.yml        # inserts the plugin into the profile
├─ index.js                # Host half — intentionally empty: all logic is client side
├─ client.js               # built bundle (window.__ModuleLoader__.load(...))
├─ src/client/             # maintainable source, concatenated by build.mjs
│  ├─ 10-state.js          # workbench store + localStorage persistence
│  ├─ 12-notice.js         # toast notices
│  ├─ 15-i18n.js           # zh/en copy
│  ├─ 20-runtime.js        # service bridge: fork / retain / prompt / cancel / rename / archive
│  ├─ 30-data.js           # chat + session snapshots via useSyncExternalStore
│  ├─ 35-markdown.js       # dependency-free Markdown →React nodes
│  ├─ 36-attachments.js    # readAttachment →object URLs, image/file cards
│  ├─ 40-primitives.js     # icons and buttons
│  ├─ 45-embed.js          # official Conversation embed (SessionProvider + conversation.content)
│  ├─ 50-window.js         # floating window (embed body, drag, resize, dock, lightbox)
│  ├─ 60-panel.js          # workbench panel and per-chat actions
│  ├─ 70-surface.js        # the two slot entries + shortcuts
│  ├─ 80-styles.js         # theme-token stylesheet
│  └─ 90-apply.js          # registration and resource ownership
├─ locale/{en,zh}.json     # Plugin Manager metadata
├─ icon.svg
├─ docs/DETAIL.md          # plugin detail page
└─ test/smoke.mjs          # headless acceptance test (jsdom)
```

**Two slots only**, both public and session-agnostic:

- `conversation.session.header.actions` — the **Parallel** button and the panel toggle, rendered in
  the conversation header with the session id DSH already passes to it;
- `shell.overlay` — the frame-wide floating layer, hosting every window, the panel and notices. It
  declares one **session-scoped child slot** (`parallel.chat.conversation`), which is what turns the
  overlay entry into a `SessionProvider` host.

### Body: DSH's own Conversation, embedded

Each window body is not a re-implementation: with the session-scoped child slot in place the overlay
entry receives `SessionProvider` + `renderSlot` from the slot renderer, and the child entry renders
`renderFactorySlot('conversation.content', { variant: 'embedded', phase, hero })` inside it. That is
the exact composition `@deepseek-ai/dsh-client-ui-subagent` uses for its sidebar chat, so the window
gets the **full official** conversation — message rendering, streaming, thinking/tool groups, the
composer with `/` commands, `@` references, attachments, model picker, stop — for any retained
session. No official package is `require`d (feature plugins must not import another feature's
runtime values); only the public slot contract is used. `SessionProvider`/`renderSlot` fall back to the
plugin's own compact renderer when a host does not expose those props.

> Registration note: `ctx.slots.register()` requires an explicit `name` that equals the slot you
> injected into, and `label` is the separate (optionally thunked) display text. Passing a
> human-readable string as `name` makes the owner reject the row with
> `slot "<text>" is not declared`; the smoke test's fake registry enforces the same rule.

**No Host code, no new services, no new event types.** The plugin consumes:

- `ctx.sessions.fork({ sessionId, origin: 'side' })` — native fork (DSH picks the newest
  completed-turn prefix, so the child inherits the parent's context without touching it). DSH 0.3
  records a `side` conversation as the source session's child and keeps it out of the session
  list, so the fork stays a parallel chat instead of appearing as a loose session; older hosts
  ignore the extra field and the plugin still hides its children with a scoped stylesheet;
- `ctx.sessions.retain(id, { source: 'controllerOperation', facets: { conversation: true } })` —
  owns one client reference per child. DSH 0.3 only builds the `conversation` projection (and the
  `chat` target behind it) for references that retain that facet; without it the embedded body
  reads as an empty transcript. `binding.session.prompt/cancel/rename` drive it;
  `release()` on removal/unload;
- `ctx.uiConversation.binding(id).target('chat')` — the same assembled chat projection the main
  chat renders (tool calls become chips, partial output renders as a streaming bubble); if the
  projection is not populated yet the plugin folds the session event window instead;
- `ctx.uiWorkspace.openSession / archiveSession` —“open in main view” and archiving.

State lives in a module store persisted to `localStorage` under `dsh-parallel-chat:state:v1`
(children, parent ids, geometry, z-order, panel state, layout). Two DSH surfaces never collide:
each child keeps its own session, and the plugin never writes to DSH's own storage.

Failure handling: a fork failure surfaces as a toast and creates nothing; a reference failure marks
that one window unavailable; a failed prompt/cancel/rename shows an inline error in that window
only; archiving retries with `stopActivity` when DSH reports running work.

---

## What is implemented

- Create from the header button or `Ctrl/Cmd+Alt+N`, inheriting the open conversation's context
  through the native fork.
- Independent sessions: separate transcripts, prompts, stop, errors; true concurrent streaming
  (each window follows its own snapshot).
- Floating windows: drag, free resize from eight handles (edges and corners, anchored to the opposite
  side, clamped to 300×200 and the viewport), close, bring-to-front, independent scroll, streaming
  indicator,
  queued-count badge, per-window composer with Enter/Shift+Enter, one collapse control each.
- Naming: automatic `子对话 N` / `Chat N` defaults per parent, renamed after the first question
  (inherited forked turns never rename), and manual renames stay.
- Session list scoping: chats live only in the workbench while hidden from the DSH session list
  (exact-row stylesheet on `data-row-key`), and **Open in main view** detaches one: it returns to the
  DSH session list, opens as a normal conversation in the main column, and its parallel window and
  workbench row disappear (the chat keeps running there, nothing is archived).
- Workbench panel: list with parent/created/status/queue, show/hide, open in main view, copy,
  regenerate, stop, rename (inline), archive, remove (confirmed).
- Layouts: free / tile / columns / reset; geometry and open state persisted; reload restores.
- Rich transcripts: Markdown rendering (headings, lists, quotes, tables, fenced code, links, bold,
  italic, inline code) built from React nodes only — no `innerHTML`, and unsafe URLs
  (`javascript:`, `data:text/html`, `vbscript:`) are never turned into anchors.
- Attachments: durable image and file references are read through the retained session
  (`readAttachment`) into cached object URLs, rendered inline as images or download controls and
  revoked when the chat leaves the workbench.
- Full-page dock: any window can be parked over the conversation pane (⛶ — pane-scoped, so the
  sidebar, title bar and drawers stay usable; it re-measures on sidebar collapse/expand, window
  resize and frame animations. Docking is additive: several chats share the pane as **tabs**
  appended in docking order, one **×** per tab undocks that chat alone, and the active tab is
  remembered across reloads. **⤡ / Esc** returns the active tab to a floating window.
- Composer attachments: images and files picked with **+** (or pasted) upload through the Host's
  `fileUpload` service and are sent as `file` parts ahead of the text; pending chips can be removed
  before sending.
- One drop, one composer: DSH installs a document-level drop listener per mounted
  composer (`ui-attachment` → `installDocumentDropEvents`), so a single drop used to reach
  every open conversation at once. The plugin claims the whole drag in the window capture
  phase — before DSH's document listeners run — resolves the one surface under the pointer
  (a parallel window, or the main conversation pane) and hands the files to that surface's
  own native composer input, so the drop lands as a normal chip in one conversation only.
- One mask, on the surface under the pointer: DSH renders a *full-viewport* drop mask per mounted
  composer, so with parallel chats open the masks compete and none of them matches the window
  under the pointer. The plugin therefore owns the visual with **two layers, one visible at a
  time**:
  - hovering the conversation pane paints `#dsh-parallel-chat-drop-mask` over the pane rect at
    `z-index: 15` — i.e. *below* the shell overlay layer (`[data-shell-overlay]`, `z-index: 20`)
    the floating chats are rendered into, so every parallel window keeps painting above it;
  - hovering a parallel window paints `.pc-drop-window-mask` **inside that window** (absolutely
    positioned, `inset: 0`), so the window that a drop would land in shows the mask *and* still
    sits above the pane mask. Only one of the two is ever visible;
  - both reuse DSH's own drop tokens, illustration, title and limits line
    (`--dsw-alias-bg-mask-drop`, `blur(10px)`, `--dsw-font-l-20` / `--dsw-font-s-14`), and the
    hovered chat is ringed with a dashed brand-coloured outline (`.pc-drop-target`).

  The mask is steady, not flashing: the in-window node is reused while the pointer stays in the
  same window (re-creating it would restart its fade-in on every `dragover`), and a `dragleave`
  only *schedules* a hide (160 ms) that the next `dragover` cancels — so the mask stays up until
  the pointer really leaves or the files are dropped. `drop` and `dragend` hide it at once.

  Slash commands and pastes stay DSH's own: the paste router already addresses a single composer.
- Scoped to one conversation: the header badge, the panel, the floating windows and the docked tabs
  all describe the conversation currently on screen. Switching to another conversation shows none of
  the previous one's chats (blank, ready to fork its own), and switching back restores them.
- Interaction cost: only the conversation you touch re-renders (a primitive-key surface subscription
  plus memoized window entries), hidden dock tabs skip layout/paint work (`content-visibility`), and
  window dragging holds the localStorage write until the gesture ends instead of writing per move.
- Conversation parity: user bubbles right-aligned, assistant blocks left-aligned in a
  `--dsh-chat-content-width` column, live thinking shimmer + dots, and reasoning + tool calls folded
  behind one toggle so a tool-heavy turn no longer eats the transcript; blank answers no longer
  render an empty bubble. Images open in an in-window lightbox (no stray browser window) and file
  cards download with an explicit ⤡ affordance.
- Stale sessions from a previous run are flagged (no red `unknown session` banner) and can be
  removed from the workbench.
- Theming through `--dsw-alias-*` tokens only; light/dark follow the app; `prefers-reduced-motion`
  is respected; all CSS is injected as one tagged stylesheet and removed on unload.
- Lifecycle: every session reference released on removal and on plugin unload; no timers or media
  queries left behind.

## What is not implemented (and why)

- **Deleting a session** — DSH has no client-side delete API, so “delete” is implemented as
  archive: the chat stops, the session is archived (it leaves the DSH lists) and the workbench row
  is dropped for good. It will not silently reappear; only the DSH archive area (if enabled) can
  bring the record back, and the plugin cannot.
- **Per-window model selection** — DSH exposes it through `modelDirectories.directoryFor(id).select()`
  only for a retained, published session. Deliberately left for a follow-up: the embedded composer
  already shows the session's model label, so switching from inside the window is cosmetic work.
- **Fork at an arbitrary historical message** — v1 uses DSH's default fork boundary (end of the
  current transcript). The per-message “branch from here” menu is the next step and needs the
  message `atSeq`; the fork API already accepts `atSeq`.
- **Better-sidebar side-chat selector glyph inside parallel windows** — `dsh-better-sidebar` adds a
  branch-glyph sibling selector (next to new/save) to the composer of official side conversations.
  Inside parallel windows that selector glyph is hidden — the dock tabs and the panel list already
  switch between children; the main conversation is untouched.
- **Markdown extensions** — only the compact fallback renderer is affected (official rendering is the
  embedded Conversation): it covers the common subset, without syntax highlighting or raw HTML.
- **Attachment previews in the composer** — pending attachments show as removable chips; image
  thumbnails before upload are not drawn (the uploaded file is rendered inline once it is in the
  transcript).
- **Batch operations and drag-to-snap tiles** — planned for phase three.

---

## Tests

`node test/smoke.mjs` runs the headless acceptance suite: it loads the built `client.js` through a
fake module loader, fakes only the document services the plugin talks to, renders the real
components with React 18 + jsdom, and drives every scenario — creation, inherited transcript,
independence, concurrent requests and streaming, per-window stop, drag/resize/collapse, close
keeps the conversation, reload restore, reference release on unload, archive retry, untouched main
document, Markdown rendering and link safety, attachment load/download, embedded conversation,
composer intake, drop-targeting and the full-page dock.

The suite needs `react`, `react-dom` and `jsdom` resolvable from a throwaway runtime folder
(`PC_TEST_RUNTIME`, default `../.tmp/pc-test`):

```
mkdir -p ../.tmp/pc-test && cd ../.tmp/pc-test
npm init -y && npm i react@18 react-dom@18 jsdom
cd - && node test/smoke.mjs
```

Result: **223/223 checks pass** (the embed scenario drives the full slot chain: surface →
`parallel.chat.conversation` → `conversation.content` factory → `conversation.session` View, and
asserts the `origin: 'side'` fork plus the `conversation` retain facet).

## License

MIT — see [LICENSE](LICENSE).
