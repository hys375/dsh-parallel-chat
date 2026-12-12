/* Parallel Chat — a dependency-free Markdown renderer.
 *
 * The floating windows show the same assistant output the main chat shows, so they
 * need the same Markdown. This module parses a CommonMark-flavoured subset and returns
 * React elements, never HTML strings, so model output cannot inject markup. It is also
 * streaming-tolerant: an unclosed fence, list or table renders as far as it goes.
 */
const PC_MD_UNSAFE_URL = /^(?:javascript|vbscript|data:text\/html)/i

function pcMdUrl(raw) {
  const value = String(raw == null ? '' : raw).trim()
  if (!value) return null
  return PC_MD_UNSAFE_URL.test(value) ? null : value
}

/** Inline rules in priority order; each is anchored at the current scan position. */
const PC_MD_INLINE_RULES = [
  { test: /^`([^`\n]+)`/, render: match => h('code', { className: 'pc-md-code' }, match[1]) },
  {
    test: /^!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/,
    render: match => {
      const url = pcMdUrl(match[2])
      if (!url) return match[0]
      return h('img', { className: 'pc-md-image', src: url, alt: match[1] || '', loading: 'lazy' })
    },
  },
  {
    test: /^\[([^\]\n]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/,
    render: match => {
      const url = pcMdUrl(match[2])
      if (!url) return match[0]
      return h(
        'a',
        { className: 'pc-md-link', href: url, title: match[3] || undefined, target: '_blank', rel: 'noreferrer noopener' },
        pcMdInline(match[1]),
      )
    },
  },
  {
    test: /^https?:\/\/[^\s<>"'`]+/,
    render: match => {
      const url = pcMdUrl(match[0])
      if (!url) return match[0]
      return h('a', { className: 'pc-md-link', href: url, target: '_blank', rel: 'noreferrer noopener' }, match[0])
    },
  },
  { test: /^\*\*([\s\S]+?)\*\*/, render: match => h('strong', null, pcMdInline(match[1])) },
  { test: /^__([\s\S]+?)__/, render: match => h('strong', null, pcMdInline(match[1])) },
  { test: /^~~([\s\S]+?)~~/, render: match => h('del', null, pcMdInline(match[1])) },
  { test: /^\*([^*\n]+?)\*/, render: match => h('em', null, pcMdInline(match[1])) },
  {
    test: /^_([^_\n]+?)_/,
    guard: previous => !/[A-Za-z0-9_\\]/.test(previous || ''),
    render: match => h('em', null, pcMdInline(match[1])),
  },
]

/** Parse one line of inline Markdown into React nodes (strings and elements). */
function pcMdInline(text) {
  const source = String(text == null ? '' : text)
  const nodes = []
  let buffer = ''
  let index = 0
  let key = 0
  const flush = () => {
    if (!buffer) return
    nodes.push(buffer)
    buffer = ''
  }
  while (index < source.length) {
    const rest = source.slice(index)
    const previous = index > 0 ? source[index - 1] : ''
    let matched = false
    for (const rule of PC_MD_INLINE_RULES) {
      const match = rule.test.exec(rest)
      if (!match) continue
      if (rule.guard && !rule.guard(previous)) continue
      flush()
      const node = rule.render(match)
      if (typeof node === 'string') buffer += node
      else if (node !== null && node !== undefined) {
        nodes.push(h(React.Fragment, { key: `inline-${key}` }, node))
        key += 1
      }
      index += match[0].length
      matched = true
      break
    }
    if (matched) continue
    buffer += source[index]
    index += 1
  }
  flush()
  return nodes
}

const PC_MD_FENCE = /^(\s*)(`{3,}|~{3,})\s*([^`\s]*)\s*$/
const PC_MD_HEADING = /^\s{0,3}(#{1,6})\s+(.*)$/
const PC_MD_HR = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/
const PC_MD_LIST_ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/
const PC_MD_QUOTE = /^\s{0,3}>\s?(.*)$/
const PC_MD_TABLE_DIVIDER = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)+\|?\s*$/

/** Split a table row into trimmed cells, honouring optional outer pipes. */
function pcMdTableCells(line) {
  let text = String(line).trim()
  if (text.startsWith('|')) text = text.slice(1)
  if (text.endsWith('|')) text = text.slice(0, -1)
  return text.split('|').map(cell => cell.trim())
}

function pcMdIsBlank(line) {
  return /^\s*$/.test(line)
}

function pcMdTableStart(lines, index) {
  const line = lines[index]
  if (line === undefined || !line.includes('|')) return false
  const next = lines[index + 1]
  return next !== undefined && PC_MD_TABLE_DIVIDER.test(next)
}

/** True when a line opens a block that ends the current paragraph. */
function pcMdStartsBlock(lines, index) {
  const line = lines[index]
  return PC_MD_FENCE.test(line) || PC_MD_HEADING.test(line) || PC_MD_HR.test(line) ||
    PC_MD_LIST_ITEM.test(line) || PC_MD_QUOTE.test(line) || pcMdTableStart(lines, index)
}

/** Parse a Markdown document into a list of block descriptors. */
function pcMdParse(source) {
  const lines = String(source == null ? '' : source).replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]
    if (pcMdIsBlank(line)) {
      index += 1
      continue
    }

    const fence = PC_MD_FENCE.exec(line)
    if (fence) {
      const marker = fence[2]
      const language = fence[3] || ''
      const body = []
      index += 1
      while (index < lines.length) {
        const closing = PC_MD_FENCE.exec(lines[index])
        if (closing && closing[2][0] === marker[0] && closing[2].length >= marker.length) {
          index += 1
          break
        }
        body.push(lines[index])
        index += 1
      }
      blocks.push({ type: 'code', language, text: body.join('\n') })
      continue
    }

    const heading = PC_MD_HEADING.exec(line)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].replace(/\s+#+\s*$/, '') })
      index += 1
      continue
    }

    if (PC_MD_HR.test(line)) {
      blocks.push({ type: 'hr' })
      index += 1
      continue
    }

    if (PC_MD_QUOTE.test(line)) {
      const body = []
      while (index < lines.length) {
        const quoted = PC_MD_QUOTE.exec(lines[index])
        if (quoted) {
          body.push(quoted[1])
          index += 1
          continue
        }
        if (pcMdIsBlank(lines[index]) || body.length === 0) break
        body.push(lines[index])
        index += 1
      }
      blocks.push({ type: 'quote', blocks: pcMdParse(body.join('\n')) })
      continue
    }

    if (PC_MD_LIST_ITEM.test(line)) {
      const items = []
      while (index < lines.length) {
        const item = PC_MD_LIST_ITEM.exec(lines[index])
        if (!item) break
        const indent = item[1].replace(/\t/g, '  ').length
        const ordered = /\d/.test(item[2])
        let text = item[3]
        let checked = null
        const task = /^\[([ xX])\]\s+(.*)$/.exec(text)
        if (task) {
          checked = task[1].toLowerCase() === 'x'
          text = task[2]
        }
        items.push({ depth: Math.min(3, Math.floor(indent / 2)), ordered, text, checked })
        index += 1
      }
      blocks.push({ type: 'list', items })
      continue
    }

    if (pcMdTableStart(lines, index)) {
      const header = pcMdTableCells(line)
      index += 2
      const rows = []
      while (index < lines.length && lines[index].includes('|') && !pcMdIsBlank(lines[index])) {
        rows.push(pcMdTableCells(lines[index]))
        index += 1
      }
      blocks.push({ type: 'table', header, rows })
      continue
    }

    const paragraph = [line.trim()]
    index += 1
    while (index < lines.length && !pcMdIsBlank(lines[index]) && !pcMdStartsBlock(lines, index)) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    blocks.push({ type: 'paragraph', text: paragraph.join('\n') })
  }
  return blocks
}

/**
 * Render one nested list run, consuming every item at `start` and its children.
 * Returns the element plus the index after the consumed items.
 */
function pcMdList(items, start) {
  const level = items[start].depth
  const tag = items[start].ordered ? 'ol' : 'ul'
  const children = []
  let index = start
  let key = 0
  while (index < items.length) {
    const item = items[index]
    if (item.depth < level) break
    if (item.depth > level) {
      // A stray deeper item with no parent is flattened into this list.
      index += 1
      continue
    }
    const content = []
    if (item.checked !== null) {
      content.push(
        h(
          'span',
          { key: 'box', className: `pc-md-checkbox${item.checked ? ' is-checked' : ''}` },
          item.checked ? '[x]' : '[ ]',
        ),
      )
    }
    content.push(...pcMdInline(item.text))
    index += 1
    while (index < items.length && items[index].depth > level) {
      const nested = pcMdList(items, index)
      content.push(nested.node)
      index = nested.index
    }
    children.push(h('li', { key: `li-${key}`, className: 'pc-md-li' }, content))
    key += 1
  }
  return { node: h(tag, { className: 'pc-md-list' }, children), index }
}

/** Render one parsed block descriptor as a React element. */
function pcMdBlockNode(block, key) {
  switch (block.type) {
    case 'heading': {
      const tag = `h${Math.min(6, Math.max(1, block.level))}`
      return h(tag, { key, className: `pc-md-heading is-level-${block.level}` }, pcMdInline(block.text))
    }
    case 'code':
      return h(
        'pre',
        { key, className: 'pc-md-pre' },
        block.language ? h('span', { className: 'pc-md-lang' }, block.language) : null,
        h('code', { className: 'pc-md-codeblock' }, block.text),
      )
    case 'hr':
      return h('hr', { key, className: 'pc-md-hr' })
    case 'quote':
      return h(
        'blockquote',
        { key, className: 'pc-md-quote' },
        block.blocks.map((inner, at) => pcMdBlockNode(inner, `${key}-${at}`)),
      )
    case 'list':
      return h('div', { key, className: 'pc-md-list-group' }, pcMdList(block.items, 0).node)
    case 'table':
      return h(
        'div',
        { key, className: 'pc-md-table-wrap' },
        h(
          'table',
          { className: 'pc-md-table' },
          h('thead', null, h('tr', null, block.header.map((cell, at) => h('th', { key: `th-${at}` }, pcMdInline(cell))))),
          h(
            'tbody',
            null,
            block.rows.map((row, rowIndex) => h(
              'tr',
              { key: `tr-${rowIndex}` },
              block.header.map((_, cellIndex) => h('td', { key: `td-${cellIndex}` }, pcMdInline(row[cellIndex] || ''))),
            )),
          ),
        ),
      )
    default:
      return h('p', { key, className: 'pc-md-p' }, pcMdInline(block.text))
  }
}

/** Render a Markdown string into an array of React elements. */
function pcRenderMarkdown(text) {
  const source = String(text == null ? '' : text)
  if (!source.trim()) return []
  return pcMdParse(source).map((block, index) => pcMdBlockNode(block, `md-${index}`))
}
