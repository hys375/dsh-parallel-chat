/* Parallel Chat — shared visual atoms (icons, buttons, status dots). */
const PC_ICON_PATHS = {
  parallel: ['M6 4v7a4 4 0 0 0 4 4h8', 'M15 11l4 4-4 4'],
  panel: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
  plus: ['M12 5v14', 'M5 12h14'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  minimize: ['M6 12h12'],
  restore: ['M8 9h7v7H8z', 'M11 6h7v7'],
  send: ['M4 12l16-8-5 16-3.5-6.5L4 12z'],
  stop: ['M7 7h10v10H7z'],
  copy: ['M9 9h9v9H9z', 'M6 15V6h9'],
  external: ['M14 4h6v6', 'M20 4l-9 9', 'M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5'],
  grid: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  columns: ['M4 4h7v16H4z', 'M13 4h7v16h-7z'],
  reset: ['M4 10a8 8 0 1 1 2.3 6.4', 'M4 4v6h6'],
  pencil: ['M4 20h4L20 8l-4-4L4 16v4z'],
  trash: ['M5 7h14', 'M9 7V5h6v2', 'M7 7l1 13h8l1-13'],
  archive: ['M4 5h16v4H4z', 'M6 9v11h12V9', 'M10 13h4'],
  refresh: ['M20 12a8 8 0 1 1-2.4-5.7', 'M20 4v5h-5'],
  lock: ['M7 11V8a5 5 0 0 1 10 0v3', 'M5 11h14v9H5z'],
  maximize: ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5'],
  windowed: ['M4 9h13v9H4z', 'M8 5h11v9'],
  back: ['M10 6l-6 6 6 6', 'M4 12h16'],
  'chevron-up': ['M6 14l6-6 6 6'],
  'chevron-down': ['M6 10l6 6 6-6'],
}

function pcIcon(name, size) {
  const paths = PC_ICON_PATHS[name] || []
  const dimension = typeof size === 'number' ? size : 16
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: dimension,
      height: dimension,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      focusable: 'false',
      className: 'pc-icon',
    },
    paths.map((d, index) => h('path', { key: String(index), d })),
  )
}

function PcIconButton(props) {
  const { icon, label, onClick, disabled, tone } = props
  return h(
    'button',
    {
      type: 'button',
      className: `pc-icon-button${tone ? ` is-${tone}` : ''}`,
      title: label,
      'aria-label': label,
      disabled: disabled === true,
      onClick: event => {
        event.stopPropagation()
        if (disabled === true) return
        if (typeof onClick === 'function') onClick(event)
      },
    },
    pcIcon(icon, 15),
  )
}

function PcTextButton(props) {
  const { label, icon, onClick, disabled, primary } = props
  return h(
    'button',
    {
      type: 'button',
      className: `pc-text-button${primary ? ' is-primary' : ''}`,
      title: label,
      'aria-label': label,
      disabled: disabled === true,
      onClick: event => {
        event.stopPropagation()
        if (disabled === true) return
        if (typeof onClick === 'function') onClick(event)
      },
    },
    icon ? pcIcon(icon, 14) : null,
    h('span', null, label),
  )
}

function PcStatusDot(props) {
  const state = props.state === 'running' || props.state === 'error' ? props.state : 'idle'
  return h('span', { className: `pc-status-dot is-${state}`, title: props.label || '', 'aria-label': props.label || '' })
}

function PcSpinner() {
  return h('span', { className: 'pc-spinner', 'aria-hidden': 'true' })
}
