/* Parallel Chat — per-conversation file intake.
 *
 * DSH installs one document-level drop listener per mounted composer
 * (`ui-attachment/drop-events.ts` → `installDocumentDropEvents`), so with several
 * conversations mounted a single drop is delivered to *every* composer at once.
 * This module owns the drop itself: in the window capture phase — before DSH's document
 * listeners run — it resolves the one surface the user dropped on (a parallel window or the
 * main conversation pane) and hands the files to that surface's own composer input, so the
 * drop behaves exactly like the main view's, for exactly one conversation.
 *
 * The plugin also owns the drag *visual*: DSH renders one full-viewport drop mask per
 * mounted composer, so several masks compete and none matches the surface under the pointer.
 * Instead one plugin mask is laid over exactly the hovered surface, using DSH's own drop
 * tokens and illustration. Pastes stay untouched: DSH routes a paste to a single composer.
 */

const PC_INTAKE_SLOT = 'conversation.input.dock'
const PC_MAIN_PANE = '[data-conversation-content][data-conversation-region="chat"]'
const PC_FILE_INPUT = 'input[type="file"][multiple]'
const PC_DROP_MASK_ID = 'dsh-parallel-chat-drop-mask'

/** Upload one batch of browser files into one conversation's pending attachment list. */
async function pcQueueFiles(sessionId, files) {
  const key = String(sessionId || '')
  const list = Array.prototype.slice.call(files || []).filter(Boolean)
  if (!key || list.length === 0) return
  for (const file of list) {
    try {
      const item = await pcUploadAttachment(key, file)
      if (!item) continue
      pcSetPending(key, (pcPendingFor(key) || []).concat([item]))
    } catch (failure) {
      pcNotify(`${pcText.attachFailed}: ${pcErrorMessage(failure)}`)
    }
  }
}

/** Remove one staged attachment of a conversation by position. */
function pcDropPendingAt(sessionId, index) {
  const list = pcPendingFor(sessionId) || []
  pcSetPending(
    sessionId,
    list.filter((_, position) => position !== index),
  )
}

/** Send the staged attachments of one conversation as an attachment-only message. */
async function pcSendPending(sessionId) {
  const list = pcPendingFor(sessionId)
  if (!list || list.length === 0) return
  try {
    await pcSendMessage(sessionId, '', list)
    pcSetPending(sessionId, [])
  } catch (failure) {
    pcNotify(`${pcText.sendFailed}: ${pcErrorMessage(failure)}`)
  }
}

/**
 * The transfer of a file drag, or null when this drag carries no files.
 *
 * Desktop Chromium sometimes reports an empty `types` list on the first `dragenter` of a file
 * drag from Explorer, and later populates `items` — either way the drag must be claimed, or
 * DSH's own per-composer mask would appear on top of the parallel windows.
 */
function pcFileTransfer(event) {
  const transfer = event && event.dataTransfer
  if (!transfer) return null
  const types = transfer.types ? Array.prototype.slice.call(transfer.types) : []
  if (types.indexOf('Files') !== -1) return transfer
  const items = transfer.items ? Array.prototype.slice.call(transfer.items) : []
  if (items.some(item => item && item.kind === 'file')) return transfer
  /* A drag with no payload information at all: claim it, the drop decides with `files`. */
  if (types.length === 0 && items.length === 0) return transfer
  return null
}

/**
 * The one surface a file drag is over.
 * `childId` is the parallel chat id, or null when the drag is over the main conversation.
 */
function pcDropSpot(target) {
  if (!target || typeof target.closest !== 'function') return null
  const windowEl = target.closest('[data-parallel-chat-window]')
  if (windowEl) {
    const id = windowEl.getAttribute('data-parallel-chat-window')
    return id ? { childId: id, root: windowEl } : null
  }
  const pane = target.closest(PC_MAIN_PANE)
  return pane ? { childId: null, root: pane } : null
}

/** The native composer file input of one surface, when that surface can take files. */
function pcComposerFileInput(root) {
  if (!root || typeof root.querySelector !== 'function') return null
  return root.querySelector(PC_FILE_INPUT)
}

/** DSH's own drop illustration (115x84), so the mask looks exactly like the built-in one. */
const PC_DROP_ART =
  '<svg width="115" height="84" viewBox="0 0 115 84" fill="none" xmlns="http://www.w3.org/2000/svg">' +
  '<g clipPath="url(#pcDropOverlayClip)">' +
  '<rect y="17.0742" width="44.1832" height="43.6431" rx="12" transform="rotate(-22.7338 0 17.0742)" fill="#9CE5ED"/>' +
  '<rect x="73.4043" y="8.54297" width="43.7267" height="50.5284" rx="8" transform="rotate(17.403 73.4043 8.54297)" fill="#679EFE"/>' +
  '<path d="M30.4917 28.1369L40.8865 33.4564L37.2232 34.9524L29.5302 31.0159L26.7919 39.2122L23.1285 40.7082L26.8287 29.6338L16.8967 24.5516L20.5601 23.0556L27.7902 26.7549L30.3639 19.052L34.0273 17.556L30.4917 28.1369Z" fill="white"/>' +
  '<path d="M77.5088 26.3047L101.057 33.7966" stroke="white" stroke-width="3"/>' +
  '<path d="M72.2646 42.7871L86.3938 47.2823" stroke="white" stroke-width="3"/>' +
  '<path d="M74.8867 34.5469L98.4353 42.0388" stroke="white" stroke-width="3"/>' +
  '<rect x="31.583" y="38.6641" width="44.9157" height="44.3666" rx="12" transform="rotate(-0.134233 31.583 38.6641)" fill="#3964FE"/>' +
  '<path d="M38.9521 73.0337C39.6129 71.7086 41.7113 66.0937 43.5113 61.1663C44.1607 59.3885 46.7484 59.3923 47.4591 61.1465C48.9728 64.8828 50.7969 68.6922 51.9988 69.1925C54.2946 70.1482 57.9854 59.3573 68.0064 70.1801" stroke="white" stroke-width="3"/>' +
  '<circle cx="60.6157" cy="52.247" r="4.38794" transform="rotate(22.5996 60.6157 52.247)" fill="white"/>' +
  '</g><defs><clipPath id="pcDropOverlayClip"><rect width="115" height="84" fill="white"/></clipPath></defs></svg>'

const PC_DROP_MASK_INNER =
  '<div class="pc-drop-mask-wrap"><div class="pc-drop-mask-art" aria-hidden="true">' +
  PC_DROP_ART +
  '</div><div class="pc-drop-mask-title"></div><div class="pc-drop-mask-desc"></div></div>'

/**
 * The plugin's single drop mask.
 *
 * DSH renders one full-viewport mask per mounted composer, so with parallel chats open the
 * wrong mask wins and several appear at once. The plugin therefore owns the visual: one node,
 * laid exactly over the surface under the pointer, styled with DSH's own drop tokens.
 */
function pcDropMaskNode() {
  if (typeof document === 'undefined' || !document.body) return null
  let node = document.getElementById(PC_DROP_MASK_ID)
  if (node) return node
  node = document.createElement('div')
  node.id = PC_DROP_MASK_ID
  node.className = 'pc-drop-mask'
  node.setAttribute('role', 'status')
  node.style.display = 'none'
  node.innerHTML = PC_DROP_MASK_INNER
  document.body.appendChild(node)
  return node
}

/** The window currently showing the drop mask, so it is reused instead of being re-created. */
let pcWindowMaskOwner = null

/**
 * The mask that lives *inside* one parallel window.
 *
 * The windows are painted in the shell overlay layer and own the layer above the pane mask, so a
 * mask that must be visible on a window cannot be a page-level layer without also covering the
 * window. Painting it as the window's own absolutely-positioned child solves both asks at once:
 * the window stays above the pane mask, and hovering it shows a mask on it.
 *
 * A `dragover` fires many times per second, so the node is **reused** while the pointer stays in
 * the same window — re-creating it on every event would restart its fade-in and make the mask
 * flicker.
 */
function pcWindowDropMask(root) {
  if (!root || typeof root.appendChild !== 'function') return null
  if (pcWindowMaskOwner === root) {
    const existing = root.querySelector(':scope > .pc-drop-window-mask')
    if (existing) return existing
  }
  pcRemoveWindowDropMask()
  const node = document.createElement('div')
  node.className = 'pc-drop-window-mask'
  node.setAttribute('aria-hidden', 'true')
  node.innerHTML = PC_DROP_MASK_INNER
  root.appendChild(node)
  pcWindowMaskOwner = root
  return node
}

/** Remove the in-window mask from wherever it currently hangs. */
function pcRemoveWindowDropMask() {
  pcWindowMaskOwner = null
  if (typeof document === 'undefined') return
  for (const node of Array.from(document.querySelectorAll('.pc-drop-window-mask'))) {
    if (node.parentNode) node.parentNode.removeChild(node)
  }
}

/** The window currently showing the drop ring, so the ring can move with the pointer. */
let pcDropMaskOwner = null

/** Highlight the one parallel chat a drop would land in. */
function pcMarkDropTarget(root, childId) {
  if (pcDropMaskOwner && typeof pcDropMaskOwner.classList === 'object') {
    pcDropMaskOwner.classList.remove('pc-drop-target')
  }
  pcDropMaskOwner = null
  if (!childId || !root || typeof root.classList !== 'object') return
  root.classList.add('pc-drop-target')
  pcDropMaskOwner = root
}

/**
 * Show the mask on the surface the pointer is over.
 *
 * Two layers, one visible at a time: hovering a parallel window paints the mask *inside* that
 * window (and hides the pane mask), hovering the conversation pane paints the page-level mask
 * over the pane and hides any window mask. So the windows always stay above the pane mask, while
 * a window that a drop would land in shows the mask itself.
 */
function pcShowDropMask(root, childId) {
  const paneMask = pcDropMaskNode()
  if (childId && root) {
    const mask = pcWindowDropMask(root)
    if (mask) {
      const title = mask.querySelector('.pc-drop-mask-title')
      const desc = mask.querySelector('.pc-drop-mask-desc')
      const titleText = pcText.dropTitle || 'Drop files or images here to add them'
      if (title && title.textContent !== titleText) title.textContent = titleText
      const descText = pcText.dropDesc || ''
      if (desc && desc.textContent !== descText) desc.textContent = descText
    }
    if (paneMask) paneMask.style.display = 'none'
    pcMarkDropTarget(root, childId)
    return
  }
  pcRemoveWindowDropMask()
  if (!paneMask) return
  const title = paneMask.querySelector('.pc-drop-mask-title')
  const desc = paneMask.querySelector('.pc-drop-mask-desc')
  const titleText = pcText.dropTitle || 'Drop files or images here to add them'
  if (title && title.textContent !== titleText) title.textContent = titleText
  const descText = pcText.dropDesc || ''
  if (desc && desc.textContent !== descText) desc.textContent = descText
  const pane = document.querySelector(PC_MAIN_PANE)
  const rect = pane && typeof pane.getBoundingClientRect === 'function' ? pane.getBoundingClientRect() : null
  if (rect && rect.width > 0 && rect.height > 0) {
    paneMask.style.left = `${Math.round(rect.left)}px`
    paneMask.style.top = `${Math.round(rect.top)}px`
    paneMask.style.width = `${Math.round(rect.width)}px`
    paneMask.style.height = `${Math.round(rect.height)}px`
  } else {
    paneMask.style.left = '0px'
    paneMask.style.top = '0px'
    paneMask.style.width = '100vw'
    paneMask.style.height = '100vh'
  }
  paneMask.style.borderRadius = '0px'
  paneMask.style.display = 'flex'
  pcMarkDropTarget(null, null)
}

/** Hide the plugin's drop mask (both layers). */
function pcHideDropMask() {
  pcMarkDropTarget(null, null)
  if (typeof document === 'undefined') return
  pcRemoveWindowDropMask()
  const node = document.getElementById(PC_DROP_MASK_ID)
  if (node) node.style.display = 'none'
}

/**
 * Push dropped files into a surface's native composer chips.
 *
 * Returns false when the browser cannot build a FileList (or no composer is mounted),
 * so the caller can fall back to the plugin's staged rail for a parallel chat.
 */
function pcPushIntoComposer(root, files) {
  const input = pcComposerFileInput(root)
  const view = input && input.ownerDocument ? input.ownerDocument.defaultView : null
  const Transfer = view && typeof view.DataTransfer === 'function' ? view.DataTransfer : null
  if (!input || !Transfer) return false
  try {
    const transfer = new Transfer()
    for (const file of Array.prototype.slice.call(files || [])) transfer.items.add(file)
    input.files = transfer.files
    input.dispatchEvent(new view.Event('change', { bubbles: true }))
    return true
  } catch (failure) {
    return false
  }
}

/**
 * Clear DSH's drag state after the plugin consumed the drop.
 *
 * DSH resets its overlay from window's dragend listener; because the plugin stops the
 * drop before it reaches DSH, that reset has to be replayed or the overlay would stay up.
 */
function pcResetDshDragState() {
  try {
    window.dispatchEvent(new Event('dragend'))
  } catch (failure) {
    /* no window in a headless render: nothing to reset */
  }
}

/**
 * Own every file drag and drop of the frame.
 *
 * The whole drag is claimed in the window capture phase, before DSH's per-composer document
 * listeners run. That keeps DSH's masks from competing (several would appear at once), while
 * the plugin's single mask sits exactly on the surface under the pointer. The drop then reaches
 * exactly one composer.
 */
function pcInstallFileIntake() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  /**
   * Hide timer.
   *
   * `dragleave`/`dragenter` fire in pairs while the pointer travels between the elements of one
   * surface (and a nested leave can arrive without a matching enter). Hiding on every leave made
   * the mask flicker, so leaving only *schedules* a hide; any following `dragover` (they arrive
   * dozens of times per second while the pointer is over the surface) cancels it. The mask
   * therefore stays up until the pointer really leaves, or the files are dropped.
   */
  let hideTimer = null

  const cancelHide = () => {
    if (hideTimer === null) return
    clearTimeout(hideTimer)
    hideTimer = null
  }

  const scheduleHide = () => {
    cancelHide()
    hideTimer = setTimeout(() => {
      hideTimer = null
      pcHideDropMask()
    }, 160)
  }

  /** Claim a drag event and resolve the surface under the pointer. */
  const claim = event => {
    const transfer = pcFileTransfer(event)
    if (!transfer) return null
    event.preventDefault()
    event.stopPropagation()
    try {
      transfer.dropEffect = 'copy'
    } catch (failure) {
      /* dropEffect is read-only in some environments; the cursor hint is cosmetic */
    }
    return pcDropSpot(event.target) || { childId: null, root: document.querySelector(PC_MAIN_PANE) }
  }

  const show = event => {
    const spot = claim(event)
    if (!spot) return
    cancelHide()
    pcShowDropMask(spot.root, spot.childId)
  }

  const leave = event => {
    if (!pcFileTransfer(event)) return
    event.stopPropagation()
    scheduleHide()
  }

  const drop = event => {
    const transfer = pcFileTransfer(event)
    if (!transfer) return
    const files = Array.prototype.slice.call(transfer.files || [])
    if (files.length === 0) return
    /* Claimed before DSH's document listeners: one drop, one conversation. */
    event.preventDefault()
    event.stopPropagation()
    cancelHide()
    pcHideDropMask()
    const spot = pcDropSpot(event.target)
    const root = spot ? spot.root : document.querySelector(PC_MAIN_PANE)
    const childId = spot ? spot.childId : null
    if (root && pcPushIntoComposer(root, files)) {
      pcResetDshDragState()
      return
    }
    if (childId) {
      pcQueueFiles(childId, files)
      pcResetDshDragState()
      return
    }
    pcResetDshDragState()
    pcNotify(pcText.dropBlocked)
  }

  const end = () => {
    cancelHide()
    pcHideDropMask()
  }

  window.addEventListener('dragenter', show, true)
  window.addEventListener('dragover', show, true)
  window.addEventListener('dragleave', leave, true)
  window.addEventListener('drop', drop, true)
  window.addEventListener('dragend', end, true)
  return () => {
    cancelHide()
    pcHideDropMask()
    window.removeEventListener('dragenter', show, true)
    window.removeEventListener('dragover', show, true)
    window.removeEventListener('dragleave', leave, true)
    window.removeEventListener('drop', drop, true)
    window.removeEventListener('dragend', end, true)
  }
}

/** Staged attachments of the Session this dock belongs to; renders nothing when empty. */
function PcIntakeRail(props) {
  const sessionId = props && props.sessionId ? String(props.sessionId) : ''
  /* Only parallel chats stage attachments here; the main view keeps DSH's own composer. */
  const owned = Boolean(sessionId) && Boolean(pcFindChild(sessionId))
  const items = pcUseStore(state => (owned ? state.pending[sessionId] || null : null))
  if (!owned || !items || items.length === 0) return null
  return h(
    'div',
    { className: 'pc-intake', 'aria-label': pcText.attachPending },
    h(
      'div',
      { className: 'pc-intake-list' },
      items.map((item, index) =>
        h(
          'span',
          { key: `${item.name || 'file'}-${index}`, className: 'pc-intake-chip', title: item.name || '' },
          h('span', { className: 'pc-intake-name' }, item.name || item.kind || pcText.attachmentFile),
          h(
            'button',
            {
              type: 'button',
              className: 'pc-intake-remove',
              'aria-label': pcText.attachRemove,
              onClick: () => pcDropPendingAt(sessionId, index),
            },
            '×',
          ),
        ),
      ),
    ),
    h(
      'div',
      { className: 'pc-intake-actions' },
      h(
        'button',
        { type: 'button', className: 'pc-text-button', onClick: () => pcSendPending(sessionId) },
        pcText.sendAttachments,
      ),
      h(
        'button',
        { type: 'button', className: 'pc-text-button', onClick: () => pcSetPending(sessionId, []) },
        pcText.clearAttachments,
      ),
    ),
  )
}
