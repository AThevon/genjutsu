#!/usr/bin/env node
// Every seal in skills/_jutsu/seals/web/ is one self-contained file: it parses, imports nothing,
// names its resting state and its reduced motion in its head, declares bounded options, returns
// destroy(), and is listed in the module's table (and nothing else is).
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = new URL('../skills/_jutsu/seals/', import.meta.url).pathname, tmp = mkdtempSync(join(tmpdir(), 'seals-')), bad = []
const files = readdirSync(join(dir, 'web')).filter(f => f.endsWith('.js')).sort()
const listed = [...readFileSync(join(dir, 'SKILL.md'), 'utf8').matchAll(/^\| `([a-z]+)` \|/gm)].map(m => m[1]).sort()
if (files.map(f => f.slice(0, -3)).join() !== listed.join()) bad.push(`the table lists ${listed.join(', ')}; web/ holds ${files.join(', ')}`)
for (const f of files) {
  const src = readFileSync(join(dir, 'web', f), 'utf8'), say = m => bad.push(`${f}: ${m}`), head = src.split('export const options')[0]
  copyFileSync(join(dir, 'web', f), join(tmp, `${f}.mjs`))
  try { execFileSync(process.execPath, ['--check', join(tmp, `${f}.mjs`)], { stdio: 'pipe' }) } catch (e) { say(`does not parse: ${String(e.stderr).split('\n')[4]}`) }
  if (/^\s*import\s|\brequire\(|\bfetch\(|https?:\/\/(?!www\.w3\.org)/m.test(src)) say('imports or loads something')
  for (const word of ['Changes:', 'Markup:', 'At rest:', 'educed motion']) if (!head.includes(word)) say(`its head does not say "${word}"`)
  if (!src.includes("matchMedia('(prefers-reduced-motion: reduce)')")) say('never reads prefers-reduced-motion')
  if (!/export default function \w+\(/.test(src) || !/\n {4}destroy\(\)|, destroy\(\)|destroy\(\) \{/.test(src)) say('needs a default export that returns destroy()')
  const m = /export const options = (\{[\s\S]*?\n\});/.exec(src)
  if (!m) { say('no options'); continue }
  for (const [k, o] of Object.entries(new Function(`return ${m[1]}`)())) if (!(o.min <= o.value && o.value <= o.max && o.step > 0)) say(`option ${k} is out of its bounds`)
}
rmSync(tmp, { recursive: true, force: true })
for (const b of bad) console.log(`FAIL [seals]: ${b}`)
if (!bad.length) console.log(`OK   [seals]: ${files.length} files, all listed, self-contained and bounded`)
process.exit(bad.length ? 1 : 0)
