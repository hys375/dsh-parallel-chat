/* Parallel Chat — transient in-frame notice (errors that need to be seen). */
const PC_NOTICE_MS = 3600
let pcNoticeTimer = null

function pcNotify(text) {
  if (!text) return
  if (pcNoticeTimer) {
    clearTimeout(pcNoticeTimer)
    pcNoticeTimer = null
  }
  pcSet({ notice: { text: String(text), at: Date.now() } })
  pcNoticeTimer = setTimeout(() => {
    pcNoticeTimer = null
    pcSet({ notice: null })
  }, PC_NOTICE_MS)
}

function pcDismissNotice() {
  if (pcNoticeTimer) {
    clearTimeout(pcNoticeTimer)
    pcNoticeTimer = null
  }
  if (pcState.notice) pcSet({ notice: null })
}
