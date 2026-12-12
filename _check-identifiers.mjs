import { readFile, readdir } from 'node:fs/promises'
const dir = 'src/client'
const files = (await readdir(dir)).filter(f => f.endsWith('.js')).sort()
const all = []
for (const f of files) all.push([f, await readFile(`${dir}/${f}`, 'utf8')])
const declared = new Set()
const declRe = /(?:^|\n)\s*(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g
const exportRe = /(?:^|\n)\s*(?:const|function)\s+(pc[A-Za-z0-9_]*)/g
for (const [, text] of all) {
  let m
  while ((m = declRe.exec(text))) declared.add(m[1])
  while ((m = exportRe.exec(text))) declared.add(m[1])
}
const used = new Map()
for (const [f, text] of all) {
  const re = /\b((?:pc|Pc)[A-Za-z0-9_]*)\b/g
  let m
  while ((m = re.exec(text))) {
    const name = m[1]
    if (!used.has(name)) used.set(name, new Set())
    used.get(name).add(f)
  }
}
const missing = [...used.keys()].filter(n => !declared.has(n)).sort()
console.log('declared', declared.size, 'used', used.size)
console.log('MISSING:', missing.length ? missing.join(', ') : '(none)')
const unused = [...declared].filter(n => !used.has(n)).sort()
console.log('UNUSED-DECL:', unused.length ? unused.join(', ') : '(none)')
