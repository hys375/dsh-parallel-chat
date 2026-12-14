/* Parallel Chat — stylesheet (theme tokens only; inserted through the `styles` builtin). */
const PC_CSS = String.raw`
.pc-header-entry {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.pc-header-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: color .15s ease, border-color .15s ease, background-color .15s ease;
}

.pc-header-button:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary);
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}

.pc-header-button.is-active {
  color: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary);
}

.pc-header-button.is-compact {
  padding: 0 6px;
}

.pc-header-button:disabled {
  opacity: .45;
  cursor: default;
}

.pc-header-label {
  white-space: nowrap;
}

.pc-count-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-bg-base);
  font-size: 10px;
  font-weight: 600;
}

.pc-window {
  position: fixed;
  display: flex;
  flex-direction: column;
  min-width: 300px;
  min-height: 200px;
  border-radius: 14px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 18px 46px rgba(16, 24, 40, .26), 0 2px 8px rgba(16, 24, 40, .12);
  overflow: hidden;
  pointer-events: auto;
  animation: pc-window-in .16s ease-out;
}

.pc-window.is-minimized {
  height: auto;
}

.pc-window-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px 7px 10px;
  cursor: grab;
  user-select: none;
  touch-action: none;
  background: var(--dsw-alias-bg-layer-2);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}

.pc-window.is-minimized .pc-window-header {
  border-bottom: none;
}

.pc-window-header:active {
  cursor: grabbing;
}

.pc-window-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.pc-window-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pc-window-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.pc-badge {
  flex: none;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  line-height: 1.5;
}

.pc-window-body {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.pc-message-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 11px 11px 6px;
  overscroll-behavior: contain;
}

/* ── Turns: the user sits on the right, the assistant on the left (like the main chat) ── */
.pc-turn {
  display: flex;
  flex-direction: column;
  max-width: 100%;
  animation: pc-message-in .14s ease-out;
}

.pc-turn.is-user {
  align-items: flex-end;
}

.pc-turn.is-assistant {
  align-items: flex-start;
}

.pc-turn-bubble {
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-width: 100%;
  min-width: 0;
}

.pc-turn.is-user .pc-turn-bubble {
  max-width: min(calc(var(--dsh-chat-content-width, 748px) * 0.702), 82%);
  padding: 8px 12px;
  border-radius: 15px 15px 5px 15px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}

.pc-turn.is-assistant .pc-turn-bubble {
  max-width: 100%;
  padding: 2px 1px;
}

.pc-turn.is-notice .pc-turn-bubble {
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-state-error-primary);
}

.pc-turn.is-user .pc-message-text {
  font-size: 13px;
  line-height: 1.55;
}

.pc-turn.is-assistant .pc-message-text {
  font-size: 13.5px;
  line-height: 1.62;
}

.pc-message-flag {
  font-size: 10px;
  color: var(--dsw-alias-state-warn-primary);
}

.pc-message-text {
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13px;
  line-height: 1.55;
  color: var(--dsw-alias-label-primary);
}

.pc-turn.is-notice .pc-message-text {
  color: var(--dsw-alias-state-error-primary);
}

/* ── Reasoning: collapsible, with a live indicator while it streams ── */
.pc-reasoning {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: 100%;
}

.pc-reasoning-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 0;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 11px;
  text-align: left;
  cursor: pointer;
}

.pc-reasoning-toggle:hover {
  color: var(--dsw-alias-label-primary);
}

.pc-reasoning-chevron {
  font-size: 9px;
  line-height: 1;
}

.pc-reasoning-body {
  max-height: 280px;
  margin: 1px 0 4px;
  padding: 6px 9px;
  overflow: auto;
  border-left: 2px solid var(--dsw-alias-border-l2);
  border-radius: 0 7px 7px 0;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
}

.pc-reasoning-count {
  padding: 0 5px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  font-size: 10px;
  line-height: 15px;
  color: var(--dsw-alias-label-secondary);
}

.pc-reasoning-text {
  white-space: pre-wrap;
  word-break: break-word;
}

.pc-reasoning-body .pc-message-tools {
  margin-top: 6px;
}

.pc-thinking {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 11.5px;
}

.pc-thinking-label {
  background: linear-gradient(90deg, var(--dsw-alias-label-secondary) 0%, var(--dsw-alias-label-primary) 45%, var(--dsw-alias-label-secondary) 90%);
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: pc-shimmer 2.2s linear infinite;
}

.pc-thinking.is-done .pc-thinking-label {
  background: none;
  -webkit-text-fill-color: currentColor;
  animation: none;
}

.pc-thinking-dots {
  display: inline-flex;
  gap: 3px;
}

.pc-thinking-dots i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--dsw-alias-brand-primary);
  opacity: .3;
  animation: pc-dot 1.1s ease-in-out infinite;
}

.pc-thinking-dots i:nth-child(2) {
  animation-delay: .15s;
}

.pc-thinking-dots i:nth-child(3) {
  animation-delay: .3s;
}

.pc-thinking.is-done .pc-thinking-dots i {
  animation: none;
  opacity: .45;
}

.pc-message-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.pc-tool-chip {
  padding: 1px 6px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  white-space: nowrap;
}

.pc-empty-hint {
  margin: 6px 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--dsw-alias-label-secondary);
}

/* ── Markdown inside message bubbles ───────────────────────────────────────── */
.pc-message-text .pc-md-p {
  margin: 0 0 6px;
}

.pc-message-text > :last-child {
  margin-bottom: 0;
}

.pc-md-heading {
  margin: 8px 0 4px;
  font-weight: 650;
  line-height: 1.32;
}

.pc-md-heading.is-level-1 { font-size: 16px; }
.pc-md-heading.is-level-2 { font-size: 14.5px; }
.pc-md-heading.is-level-3 { font-size: 13.5px; }

.pc-md-code {
  padding: 1px 4px;
  border-radius: 4px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: .92em;
}

.pc-md-pre {
  position: relative;
  margin: 6px 0;
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  overflow-x: auto;
}

.pc-md-pre .pc-md-codeblock {
  display: block;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  line-height: 1.55;
  white-space: pre;
  color: var(--dsw-alias-label-primary);
}

.pc-md-lang {
  position: absolute;
  top: 4px;
  right: 8px;
  font-size: 9.5px;
  letter-spacing: .04em;
  text-transform: uppercase;
  color: var(--dsw-alias-label-secondary);
}

.pc-md-list {
  margin: 4px 0;
  padding-left: 18px;
}

.pc-md-li {
  margin: 1px 0;
}

.pc-md-list .pc-md-list {
  margin: 2px 0 2px 2px;
}

.pc-md-quote {
  margin: 6px 0;
  padding: 2px 0 2px 9px;
  border-left: 3px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
}

.pc-md-link {
  color: var(--dsw-alias-brand-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
  word-break: break-word;
}

.pc-md-image {
  display: block;
  max-width: 100%;
  margin: 4px 0;
  border-radius: 8px;
}

.pc-md-hr {
  margin: 8px 0;
  border: none;
  border-top: 1px solid var(--dsw-alias-border-l1);
}

.pc-md-table-wrap {
  margin: 6px 0;
  overflow-x: auto;
}

.pc-md-table {
  border-collapse: collapse;
  font-size: 12px;
}

.pc-md-table th,
.pc-md-table td {
  padding: 3px 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  text-align: left;
  vertical-align: top;
}

.pc-md-table th {
  background: var(--dsw-alias-bg-layer-2);
  font-weight: 600;
}

.pc-md-checkbox {
  margin-right: 4px;
  font-family: ui-monospace, monospace;
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}

.pc-md-checkbox.is-checked {
  color: var(--dsw-alias-brand-primary);
}

.pc-message-text.is-plain {
  white-space: pre-wrap;
}

/* ── Message attachments ───────────────────────────────────────────────────── */
.pc-attachments {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.pc-attachment {
  max-width: 100%;
}

.pc-attachment-image {
  display: block;
  max-width: 100%;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  overflow: hidden;
}

.pc-attachment-image img {
  display: block;
  max-width: 100%;
  max-height: 220px;
  object-fit: contain;
}

.pc-attachment-file {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 5px 9px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
  transition: border-color .15s ease, background-color .15s ease;
}

.pc-attachment-file:hover {
  border-color: var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
}

.pc-attachment-file.is-error {
  border-color: var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-state-error-primary);
}

.pc-attachment-glyph {
  flex: none;
  font-size: 13px;
  line-height: 1;
}

.pc-attachment-body {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.pc-attachment-name {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.pc-attachment-meta {
  font-size: 10px;
  color: var(--dsw-alias-label-secondary);
}

.pc-attachment-download {
  margin-left: auto;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
}

.pc-attachment-image {
  display: block;
  padding: 0;
  border: 0;
  background: none;
  cursor: zoom-in;
  border-radius: 10px;
  overflow: hidden;
}

.pc-attachment-image img {
  display: block;
  max-width: 100%;
  max-height: 220px;
  border-radius: 10px;
}

/* ── Image lightbox (inside the window, so it never escapes the app chrome) ── */
.pc-lightbox {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(12, 16, 24, .72);
  cursor: zoom-out;
}

.pc-lightbox-image {
  max-width: 100%;
  max-height: 100%;
  border-radius: 10px;
  box-shadow: 0 18px 48px rgba(0, 0, 0, .45);
}

.pc-lightbox-caption {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100% - 60px);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 11px;
  color: #fff;
  opacity: .82;
}

.pc-lightbox-close {
  position: absolute;
  top: 8px;
  right: 10px;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, .28);
  border-radius: 50%;
  background: rgba(0, 0, 0, .35);
  color: #fff;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

/* ── Full-page dock ────────────────────────────────────────────────────────── */
.pc-window-content {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

/* Embedded official Conversation owns its own scrolling and composer seat. */
.pc-window-content.is-embedded {
  overflow: hidden;
}

/* DSH's own per-message "branch into a new conversation" button is useless inside a
   parallel window (it would fork a fork); remove only that button, only here.
   Labels are DSH's localized message.branch strings. */
.pc-window-content.is-embedded button[aria-label="在新对话中分支"],
.pc-window-content.is-embedded button[aria-label="Branch into a new conversation"],
.pc-window-content.is-embedded button[aria-label="新しい会話に分岐"],
.pc-window-content.is-embedded button[aria-label="Pasar a una nueva conversación"],
.pc-window-content.is-embedded button[aria-label="Lancez-vous dans une nouvelle conversation"],
.pc-window-content.is-embedded button[aria-label="Verzweigen Sie in ein neues Gespräch"],
.pc-window-content.is-embedded button[aria-label="Перейти к новому разговору"],
.pc-window-content.is-embedded button[aria-label="Ramifique para uma nova conversa"] {
  display: none !important;
}

.pc-embed {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: var(--dsw-alias-bg-base);
}

.pc-embed > * {
  min-height: 0;
  flex: 1 1 auto;
}

.pc-window.is-docked {
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 0 0 0 0;
  box-shadow: none;
  background: var(--dsw-alias-bg-base);
  animation: pc-dock-in .16s ease-out;
  overflow: hidden;
}

/* The dock lives inside the shell overlay layer: keep it under DSH's own masks (z-70/71). */
.pc-window.is-docked {
  z-index: 10;
}

.pc-window.is-docked .pc-window-header {
  cursor: default;
  background: var(--dsw-alias-bg-layer-1);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  padding: 9px 12px;
}

.pc-window.is-docked .pc-window-header:active {
  cursor: default;
}

.pc-window.is-docked .pc-window-content {
  width: 100%;
  max-width: var(--dsh-chat-content-width, 748px);
  margin: 0 auto;
}

.pc-window.is-docked .pc-message-list {
  padding: 18px 20px 8px;
}

.pc-window.is-docked .pc-composer {
  padding: 8px 20px 16px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}

.pc-dock-tabs {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 4px;
  padding: 6px 12px 0;
  overflow-x: auto;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}

.pc-dock-tab {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 220px;
  padding: 2px 4px 2px 10px;
  border: 1px solid transparent;
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  color: var(--dsw-alias-label-secondary);
}

.pc-dock-tab.is-active {
  border-color: var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}

.pc-dock-tab-label {
  min-width: 0;
  max-width: 180px;
  padding: 4px 2px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}

.pc-dock-tab:hover .pc-dock-tab-label,
.pc-dock-tab.is-active .pc-dock-tab-label {
  color: var(--dsw-alias-label-primary);
}

.pc-dock-select {
  max-width: 320px;
  padding: 2px 4px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.pc-dock-select:hover {
  border-color: var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
}

.pc-error-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 4px 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-state-error-primary);
  border-radius: 9px;
}

.pc-error-card .pc-text-button {
  align-self: flex-start;
}

.pc-error-card-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}


.pc-composer {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 9px 9px;
  border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}

.pc-composer-row {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  padding: 3px 4px 3px 8px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}

.pc-composer-row:focus-within {
  border-color: var(--dsw-alias-brand-primary);
}

.pc-composer-input {
  flex: 1;
  min-height: 30px;
  max-height: 108px;
  padding: 6px 0;
  border: none;
  outline: none;
  resize: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  field-sizing: content;
}

.pc-error-line {
  margin: 0 0 2px;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-state-error-primary);
  font-size: 11.5px;
  line-height: 1.5;
  word-break: break-word;
}

.pc-resize-handle {
  position: absolute;
  touch-action: none;
  opacity: 0;
  z-index: 3;
}

/* The south-east corner is always visible as a size cue; every other edge fades in. */
.pc-resize-handle.is-se { opacity: .8; }

.pc-window:hover .pc-resize-handle,
.pc-window.is-resizing .pc-resize-handle {
  opacity: .55;
}

.pc-resize-handle:hover {
  opacity: .9;
}

.pc-resize-handle.is-n,
.pc-resize-handle.is-s {
  left: 10px;
  right: 10px;
  height: 7px;
  cursor: ns-resize;
}

.pc-resize-handle.is-e,
.pc-resize-handle.is-w {
  top: 10px;
  bottom: 10px;
  width: 7px;
  cursor: ew-resize;
}

.pc-resize-handle.is-n { top: 0; }
.pc-resize-handle.is-s { bottom: 0; }
.pc-resize-handle.is-e { right: 0; }
.pc-resize-handle.is-w { left: 0; }

.pc-resize-handle.is-nw,
.pc-resize-handle.is-ne,
.pc-resize-handle.is-sw,
.pc-resize-handle.is-se {
  width: 15px;
  height: 15px;
}

.pc-resize-handle.is-nw { top: 0; left: 0; cursor: nwse-resize; }
.pc-resize-handle.is-se { bottom: 0; right: 0; cursor: nwse-resize; }
.pc-resize-handle.is-ne { top: 0; right: 0; cursor: nesw-resize; }
.pc-resize-handle.is-sw { bottom: 0; left: 0; cursor: nesw-resize; }

.pc-resize-handle.is-se {
  background-image: linear-gradient(135deg, transparent 44%, var(--dsw-alias-border-l2) 44%, var(--dsw-alias-border-l2) 52%, transparent 52%);
}

.pc-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: background-color .15s ease, color .15s ease;
}

.pc-icon-button:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}

.pc-icon-button.is-danger:hover:not(:disabled) {
  color: var(--dsw-alias-state-error-primary);
}

.pc-icon-button.is-primary {
  color: var(--dsw-alias-brand-primary);
}

.pc-icon-button:disabled {
  opacity: .32;
  cursor: default;
}

.pc-text-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color .15s ease, color .15s ease, border-color .15s ease;
}

.pc-text-button:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  border-color: var(--dsw-alias-border-l2);
}

.pc-text-button.is-primary {
  color: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary);
}

.pc-text-button:disabled {
  opacity: .42;
  cursor: default;
}

.pc-status-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dsw-alias-state-idle-primary);
}

.pc-status-dot.is-running {
  background: var(--dsw-alias-brand-primary);
  animation: pc-pulse 1.4s ease-in-out infinite;
}

.pc-status-dot.is-error {
  background: var(--dsw-alias-state-error-primary);
}

.pc-spinner {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1.5px solid var(--dsw-alias-border-l2);
  border-top-color: var(--dsw-alias-brand-primary);
  animation: pc-spin .7s linear infinite;
}

.pc-panel {
  position: fixed;
  display: flex;
  flex-direction: column;
  gap: 9px;
  padding: 14px 12px 16px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 18px 42px rgba(16, 24, 40, .18);
  overflow: hidden;
  pointer-events: auto;
  animation: pc-panel-in .18s ease-out;
}

.pc-panel-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pc-panel-group-head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 5px 6px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-text-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  text-align: left;
}

.pc-panel-group-head:hover {
  background: var(--dsw-alias-bg-hover);
}

.pc-panel-group-caret {
  display: inline-flex;
  flex: none;
  opacity: .7;
}

.pc-panel-group-icon {
  display: inline-flex;
  flex: none;
  opacity: .8;
}

.pc-panel-group-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
}

.pc-panel-group-count {
  flex: none;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-l2);
  font-size: 11px;
}

.pc-panel-group-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-left: 8px;
  border-left: 1px dashed var(--dsw-alias-border-l2);
  margin-left: 6px;
}

.pc-menu {
  position: fixed;
  display: flex;
  flex-direction: column;
  min-width: 190px;
  padding: 5px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 16px 36px rgba(16, 24, 40, .22);
  z-index: 9500;
}

.pc-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-text-primary);
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}

.pc-menu-item:hover:not(:disabled) {
  background: var(--dsw-alias-bg-hover);
}

.pc-menu-item:disabled {
  opacity: .45;
  cursor: default;
}

.pc-menu-item.is-danger {
  color: var(--dsw-alias-text-danger);
}

.pc-menu-icon {
  display: inline-flex;
  flex: none;
  opacity: .8;
}

.pc-window-body.is-collapsed {
  display: none;
}

.pc-window.is-collapsed {
  height: auto !important;
}

.pc-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.pc-panel-titles {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.pc-panel-title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
  color: var(--dsw-alias-label-primary);
}

.pc-panel-subtitle {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
}

.pc-panel-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.pc-panel-toolbar.is-compact {
  gap: 4px;
}

.pc-panel-hint {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}

.pc-panel-layout-note {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
}

.pc-panel-empty {
  margin: 4px 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--dsw-alias-label-secondary);
}

.pc-panel-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 2px 8px;
  overscroll-behavior: contain;
}

.pc-panel-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 9px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base);
}

.pc-panel-item.is-open {
  border-color: var(--dsw-alias-brand-primary);
}

.pc-panel-item-head {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.pc-panel-item-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

button.pc-panel-item-title {
  flex: 1;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

button.pc-panel-item-title:hover {
  color: var(--dsw-alias-brand-primary);
}

.pc-panel-title-input {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12.5px;
  outline: none;
}

.pc-panel-item-meta {
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
  word-break: break-word;
}

.pc-panel-item-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1px;
}

.pc-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  max-width: min(520px, 82vw);
  padding: 8px 13px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 12px 32px rgba(16, 24, 40, .24);
  font-size: 12px;
  line-height: 1.5;
  transform: translateX(-50%);
  animation: pc-toast-in .18s ease-out;
}

.pc-message-list::-webkit-scrollbar,
.pc-panel-list::-webkit-scrollbar {
  width: 8px;
}

.pc-message-list::-webkit-scrollbar-thumb,
.pc-panel-list::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: var(--dsw-alias-border-l2);
}

.pc-message-list::-webkit-scrollbar-track,
.pc-panel-list::-webkit-scrollbar-track {
  background: transparent;
}

@keyframes pc-window-in {
  from { opacity: 0; transform: translateY(6px) scale(.995); }
  to { opacity: 1; transform: none; }
}

@keyframes pc-dock-in {
  from { opacity: 0; transform: scale(.995); }
  to { opacity: 1; transform: none; }
}

@keyframes pc-panel-in {
  from { opacity: 0; transform: translateX(14px); }
  to { opacity: 1; transform: none; }
}

@keyframes pc-message-in {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: none; }
}

@keyframes pc-toast-in {
  from { opacity: 0; transform: translate(-50%, 8px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}

@keyframes pc-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: .32; }
}

@keyframes pc-spin {
  to { transform: rotate(360deg); }
}

@keyframes pc-shimmer {
  from { background-position: 120% 0; }
  to { background-position: -120% 0; }
}

@keyframes pc-dot {
  0%, 100% { opacity: .25; transform: translateY(0); }
  50% { opacity: 1; transform: translateY(-2px); }
}

/* ── Attachments in the composer ── */
.pc-file-input {
  display: none;
}

.pc-attachment-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 0 6px;
}

.pc-attachment-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  padding: 3px 4px 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
}

.pc-attachment-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.pc-attachment-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}

.pc-attachment-remove:hover {
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
}

@media (prefers-reduced-motion: reduce) {
  .pc-window,
  .pc-panel,
  .pc-message,
  .pc-toast,
  .pc-spinner,
  .pc-status-dot.is-running {
    animation: none;
  }
  .pc-window.is-docked {
    animation: none;
  }
  .pc-header-button,
  .pc-icon-button,
  .pc-text-button,
  .pc-attachment-file {
    transition: none;
  }
}

/* The pane mask: dims the conversation pane behind the windows. The windows live in the shell
 * overlay layer ([data-shell-overlay], z-index 20), so this stays below that layer (15): every
 * parallel window keeps painting above it. */
.pc-drop-mask {
  position: fixed;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  background-color: var(--dsw-alias-bg-mask-drop, rgba(0, 0, 0, 0.12));
  backdrop-filter: blur(10px);
  animation: pc-drop-fade 160ms ease-out;
}

/* The in-window mask: the pane mask painted *inside* the parallel window the pointer is over, so
 * the mask is visible on that window while the window itself stays above the pane mask. */
.pc-drop-window-mask {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  border-radius: 12px;
  background-color: var(--dsw-alias-bg-mask-drop, rgba(0, 0, 0, 0.12));
  backdrop-filter: blur(10px);
  animation: pc-drop-fade 160ms ease-out;
}

/* The one parallel chat a drop would land in. */
.pc-drop-target {
  outline: 2px dashed var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}

@keyframes pc-drop-fade {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pc-drop-mask,
  .pc-drop-window-mask {
    animation: none;
  }
}

.pc-drop-mask-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: -3%;
  padding: 0 40px;
  color: var(--dsw-alias-label-primary);
  text-align: center;
}

.pc-drop-mask-art {
  width: 115px;
  height: 84px;
}

.pc-drop-mask-title {
  margin-top: 16px;
  font: var(--dsw-font-l-20);
}

.pc-drop-mask-desc {
  margin-top: 16px;
  font: var(--dsw-font-s-14);
  color: var(--dsw-alias-label-tertiary);
  white-space: pre-wrap;
}

/* Per-conversation attachment intake rail (files dropped on one window only). */
.pc-intake {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 0 6px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-l2);
  font-size: 12px;
}

.pc-intake-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pc-intake-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 220px;
  padding: 3px 4px 3px 8px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-l1);
  color: var(--dsw-alias-label-primary);
}

.pc-intake-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
}

.pc-intake-remove {
  flex: none;
  width: 18px;
  height: 18px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  line-height: 1;
  font-size: 13px;
}

.pc-intake-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pc-intake-actions .pc-text-button {
  font-size: 11px;
}

/* Hidden docked tabs keep their transcript mounted but out of layout/paint work. */
.pc-window.is-docked.is-hidden-tab .pc-window-body {
  content-visibility: auto;
  contain-intrinsic-size: 480px 320px;
}

/* Optimistic pending window: shown in the same frame as the click, while the host forks. */
.pc-pending {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.pc-pending-note {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  border-bottom: 1px solid var(--dsw-alias-border-tertiary);
  flex: none;
}

.pc-pending-dots {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.pc-pending-dots span {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  animation: pc-pending-pulse 1.1s ease-in-out infinite;
}

.pc-pending-dots span:nth-child(2) {
  animation-delay: .18s;
}

.pc-pending-dots span:nth-child(3) {
  animation-delay: .36s;
}

@keyframes pc-pending-pulse {
  0%, 80%, 100% {
    opacity: .25;
    transform: scale(.8);
  }
  40% {
    opacity: 1;
    transform: scale(1);
  }
}

.pc-pending-transcript {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  opacity: .72;
}
`
