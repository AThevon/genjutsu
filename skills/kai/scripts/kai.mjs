#!/usr/bin/env node
// kai: opens a page in the installed Chrome, uses it the way a visitor does (wheel, pointer, Tab),
// and reports what its motion really does. No dependency, nothing installed, nothing sent.
// It never clicks, never types and never submits. Needs Node 22 or later, and Chrome or Chromium.
//
//   node kai.mjs <url or file.html> --out <folder> [--chrome <path>] [--wait 2500]
//   node kai.mjs compare <before/report.json> <after/report.json> --out <folder>
//   node kai.mjs --self-test
//
// Writes report.json, card.png and page captures in the folder, and prints the findings.
// Each finding: id, level (broken | heavy | look), title, where[], measured, how it was measured.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const sleep = ms => new Promise(r => setTimeout(r, ms))
const THROTTLE = 4 // a mid-range phone, roughly, seen from a laptop

function findChrome(explicit) {
  const paths = [explicit, process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean)
  for (const p of paths) if (existsSync(p)) return p
  for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome']) {
    try { const p = execFileSync('which', [n], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); if (p) return p } catch {}
  }
  throw new Error('no Chrome or Chromium found: pass --chrome <path> or set CHROME_PATH')
}

async function withBrowser(chrome, work) {
  if (typeof WebSocket === 'undefined') throw new Error('kai.mjs needs Node 22 or later')
  const profile = mkdtempSync(join(tmpdir(), 'kai-'))
  const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-extensions', '--mute-audio']
  if (process.platform === 'linux') flags.push('--disable-dev-shm-usage')
  if ((typeof process.getuid === 'function' && process.getuid() === 0) || (process.env.CI && process.platform === 'linux')) flags.push('--no-sandbox')
  const browser = spawn(findChrome(chrome), [...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const kill = () => { try { browser.kill('SIGKILL') } catch {} }
  const stop = () => { kill(); process.exit(130) }
  process.on('exit', kill); process.once('SIGINT', stop); process.once('SIGTERM', stop)
  try {
    const url = await new Promise((res, rej) => {
      let buf = ''
      const t = setTimeout(() => rej(new Error('the browser did not start within 20 s')), 20000)
      browser.stderr.on('data', d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(t); res(m[1]) } })
      browser.on('error', rej)
    })
    const ws = new WebSocket(url), pending = new Map(), listeners = new Set()
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
    let id = 0
    ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data)
      if (m.id) { const p = pending.get(m.id); pending.delete(m.id); if (p) m.error ? p.rej(new Error(m.error.message)) : p.res(m.result) } else for (const l of listeners) l(m)
    })
    const send = (method, params = {}, sessionId) => new Promise((res, rej) => { pending.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params, sessionId })) })
    const r = await work(send, listeners)
    ws.close()
    return r
  } finally {
    process.off('exit', kill); process.off('SIGINT', stop); process.off('SIGTERM', stop)
    const gone = browser.exitCode !== null ? 0 : new Promise(r => browser.once('exit', r))
    kill(); await Promise.race([gone, sleep(4000)])
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
  }
}

// One tab, set up as one kind of visitor.
async function open(send, listeners, url, { w, h, mobile = false, reduced = false, js = true, probe = '', wait = 2500 }) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const S = (m, p) => send(m, p, sessionId), errors = []
  let loaded
  const onload = new Promise(r => { loaded = r })
  const listen = m => {
    if (m.sessionId !== sessionId) return
    if (m.method === 'Page.loadEventFired') loaded()
    if (m.method === 'Page.javascriptDialogOpening') S('Page.handleJavaScriptDialog', { accept: false }).catch(() => {})
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push((d.exception?.description || d.text || '').split('\n')[0].slice(0, 200)) }
  }
  listeners.add(listen)
  await S('Page.enable'); await S('Runtime.enable'); await S('Performance.enable')
  await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile })
  if (mobile) await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] })
  await S('Emulation.setFocusEmulationEnabled', { enabled: true })
  if (!js) await S('Emulation.setScriptExecutionDisabled', { value: true })
  await S('Page.addScriptToEvaluateOnNewDocument', { source: `(${PAGE.toString()})()` })
  const nav = await S('Page.navigate', { url })
  if (nav.errorText) throw new Error(`${url}: ${nav.errorText}`)
  await Promise.race([onload, sleep(20000)])
  await sleep(wait)
  const ev = async expr => {
    const r = await Promise.race([S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }), sleep(30000).then(() => { throw new Error('the page did not answer within 30 s') })])
    if (r.exceptionDetails) throw new Error(`in the page: ${r.exceptionDetails.exception?.description?.split('\n')[0] || r.exceptionDetails.text}`)
    return r.result.value
  }
  if (!js) await ev(`(${PAGE.toString()})()`)
  const mouse = (type, x, y, more = {}) => S('Input.dispatchMouseEvent', { type, x, y, ...more })
  const shot = async (full = false) => (await S('Page.captureScreenshot', { format: 'png', ...(full ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(12000, await ev('document.documentElement.scrollHeight')), scale: 1 } } : {}) })).data
  const busy = async () => { const { metrics } = await S('Performance.getMetrics'); return metrics.find(m => m.name === 'TaskDuration').value * 1000 }
  const close = async () => { listeners.delete(listen); await send('Target.closeTarget', { targetId }).catch(() => {}) }
  return { S, ev, mouse, shot, busy, close, errors, w, h }
}

// Runs in the page, before its own scripts. Only watches.
function PAGE() {
  if (window.__kai) return
  const k = window.__kai = { frames: 0, long: [], shift: [], path: [], anims: new Map() }
  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = f => raf(t => { k.frames++; f(t) })
  k.raf = raf
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) k.long.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ type: 'longtask', buffered: true }) } catch {}
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) k.shift.push({ t: Math.round(e.startTime), v: e.value, who: (e.sources || []).map(s => s.node && s.node.nodeType === 1 ? k.name(s.node) : '').filter(Boolean).slice(0, 2) }) }).observe({ type: 'layout-shift', buffered: true }) } catch {}
  k.name = el => {
    if (!el || el.nodeType !== 1) return ''
    const text = (el.getAttribute('aria-label') || el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(c => '.' + c).join('') : ''
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : cls}${text ? ` "${text}"` : ''}`
  }
  k.near = y => { // the heading a scroll position falls under
    let best = 'the top'
    for (const h of document.querySelectorAll('h1,h2,h3')) { const r = h.getBoundingClientRect(); if (r.width && r.top + scrollY <= y + innerHeight * 0.6) best = `"${h.innerText.trim().replace(/\s+/g, ' ').slice(0, 50)}"` }
    return best
  }
  const LAYOUT = /^(width|height|top|left|right|bottom|margin.*|padding.*|inset.*|blockSize|inlineSize|fontSize|maxHeight|maxWidth|gridTemplate.*|flexBasis)$/
  k.collect = () => {
    for (const a of document.getAnimations()) {
      const el = a.effect?.target; if (!el) continue
      const props = a.effect.getKeyframes().flatMap(f => Object.keys(f)).filter(p => !['offset', 'computedOffset', 'easing', 'composite'].includes(p))
      const t = a.effect.getComputedTiming(), key = `${k.name(el)}|${[...new Set(props)].join()}`
      if (!k.anims.has(key)) k.anims.set(key, { who: k.name(el), props: [...new Set(props)], layout: [...new Set(props)].filter(p => LAYOUT.test(p)), seen: (r => r.bottom > 0 && r.top < innerHeight && r.width > 0)(el.getBoundingClientRect()), moves: props.some(p => ['transform', 'translate', 'scale', 'rotate', 'offsetDistance'].includes(p)), ms: Math.round(Number(t.duration) || 0), endless: t.iterations === Infinity, scroll: !!a.timeline && a.timeline.constructor.name !== 'DocumentTimeline' })
    }
    return [...k.anims.values()]
  }
  k.opacity = el => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' && e === el) return 0; o *= Number(c.opacity) } return o }
  k.texts = () => [...document.querySelectorAll('h1,h2,h3,h4,p,li,figcaption,blockquote,a,button,td')].filter(e => {
    if (e.closest('[aria-hidden=true],[inert],[hidden],dialog,nav,template,details:not([open]),[role=menu],[role=dialog],[role=tooltip],[role=tabpanel]')) return false
    const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 8 && (e.innerText || e.textContent).trim().length > 2 && getComputedStyle(e).clipPath !== 'inset(50%)'
  })
  k.shown = new WeakSet() // every text seen readable at least once: one that fades out on purpose is not lost
  k.watch = () => { for (const e of k.texts()) { if (k.shown.has(e)) continue; const r = e.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight && k.opacity(e) > 0.5) k.shown.add(e) } }
  k.lost = async () => { // the second chance: stop on each one, then walk its section slowly, the way a reader does
    const pause = ms => new Promise(r => setTimeout(r, ms)), missing = () => k.texts().filter(e => !k.shown.has(e) && k.opacity(e) < 0.1)
    for (const e of missing().slice(0, 12)) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); await pause(600); k.watch() }
    const walked = new Set()
    for (const e of missing()) { // a pinned scene shows each part for a moment only
      let tall = null; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (p.offsetHeight > innerHeight * 1.4) { tall = p; break }
      if (!tall || walked.has(tall) || walked.size > 3) continue
      walked.add(tall); const top = tall.getBoundingClientRect().top + scrollY - innerHeight * 0.5, end = Math.min(top + tall.offsetHeight + innerHeight, top + innerHeight * 9)
      for (let y = top; y < end; y += 45) { scrollTo({ top: y, behavior: 'instant' }); await pause(28); k.watch() }
    }
    return missing().map(k.name)
  }
  k.waiting = () => { // blocks that stand hidden until something reveals them, by the way they come in
    const out = {}
    for (const e of document.querySelectorAll('body *')) {
      if (e.closest('[aria-hidden=true],[inert],nav,dialog,svg')) continue
      const c = getComputedStyle(e); if (Number(c.opacity) > 0.05) continue
      const r = e.getBoundingClientRect(); if (r.width < 40 || r.height < 12 || c.display === 'inline') continue
      if (e.parentElement && e.parentElement.__kai) continue // the words of one line are one entrance
      e.parentElement.__kai = true
      const m = c.transform === 'none' ? [0, 0] : c.transform.match(/[-\d.]+/g).map(Number).slice(-2)
      const key = Math.abs(m[1]) > 2 ? (m[1] > 0 ? 'fade up' : 'fade down') : Math.abs(m[0]) > 2 ? 'fade from the side' : c.translate !== 'none' && c.translate ? 'fade up' : 'fade'
      ;(out[key] ||= []).push(k.name(e))
    }
    return out
  }
  const LOOK = ['color', 'backgroundColor', 'backgroundImage', 'backgroundPosition', 'backgroundSize', 'opacity', 'transform', 'translate', 'scale', 'rotate', 'boxShadow', 'textDecorationLine', 'textDecorationColor', 'textDecorationThickness', 'textUnderlineOffset', 'outlineStyle', 'outlineWidth', 'outlineColor', 'borderTopColor', 'borderBottomColor', 'borderTopWidth', 'borderBottomWidth', 'filter', 'clipPath', 'width', 'letterSpacing', 'fontWeight', 'textShadow', 'strokeDashoffset', 'fill', 'stroke']
  k.look = el => {
    const one = (e, p) => { const c = getComputedStyle(e, p); return p && c.content === 'none' ? '' : LOOK.map(x => c[x]).join('|') }
    const parts = [el, ...[...el.querySelectorAll('*')].slice(0, 24)]
    return parts.map(e => one(e) + one(e, '::before') + one(e, '::after')).join('§') + (el.parentElement ? one(el.parentElement) : '')
  }
}

async function wheel(tab, { limit = 14000 } = {}) {
  const { ev, mouse, w, h } = tab
  await ev(`(() => { scrollTo({ top: 0, behavior: 'instant' }); const k = __kai; k.path = []; k.on = true; const s = t => { if (!k.on) return; k.path.push([Math.round(t), Math.round(scrollY)]); if (k.path.length % 8 === 0) { k.collect(); k.watch() } k.raf(s) }; k.raf(s) })()`)
  await sleep(200)
  const t0 = Date.now(), from = await ev('performance.now()'), work0 = await tab.busy()
  let still = 0, last = -1
  while (Date.now() - t0 < limit) {
    for (let i = 0; i < 6; i++) { await mouse('mouseWheel', w / 2, h / 2, { deltaX: 0, deltaY: 90 }); await sleep(16) }
    const [y, max] = await ev('[Math.round(scrollY), document.documentElement.scrollHeight - innerHeight]')
    if (y >= max - 2) break
    if (y === last) { if (++still > 7) break } else still = 0
    last = y
  }
  await sleep(500)
  const r = await ev(`(() => { const k = __kai; k.on = false; return { path: k.path, long: k.long.filter(l => l[0] >= ${from}), shift: k.shift.filter(s => s.t >= ${from}), y: Math.round(scrollY), max: document.documentElement.scrollHeight - innerHeight } })()`)
  const work = (await tab.busy()) - work0
  r.frames = r.path.length; r.workPerFrame = r.frames ? work / r.frames : 0
  r.at = t => { let y = 0; for (const p of r.path) { if (p[0] > t) break; y = p[1] } return y }
  return r
}

export async function audit(target, { out, chrome, wait = 2500 } = {}) {
  const url = /^https?:|^file:/.test(target) ? target : existsSync(target) ? pathToFileURL(resolve(target)).href : `https://${target}`
  mkdirSync(out, { recursive: true })
  const findings = [], checked = [], skipped = []
  const add = (id, level, title, where, measured, how) => findings.push({ id, level, title, where: [...new Set(where)].slice(0, 8), measured, how })
  const step = async (name, fn) => { try { await fn(); checked.push(name) } catch (e) { skipped.push({ name, why: String(e.message || e).slice(0, 200) }) } }
  let page = {}

  await withBrowser(chrome, async (send, listeners) => {
    // the first visitor: a desktop with a mouse
    const d = await open(send, listeners, url, { w: 1440, h: 900, wait })
    page = await d.ev('({ title: document.title, height: document.documentElement.scrollHeight, words: document.body.innerText.split(/\\s+/).length })')
    if (!page.words) skipped.push({ name: 'content', why: 'the page shows no text: a wall, a login or a blank page' })
    writeFileSync(join(out, 'first-screen.png'), Buffer.from(await d.shot(), 'base64'))

    const soft = await d.ev(`(() => { try { const g = document.createElement('canvas').getContext('webgl'), x = g.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|software|basic render/i.test(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)) && document.querySelectorAll('canvas').length > 0 } catch { return false } })()`)
    page.softwareGpu = soft // a canvas drawn by the processor stalls far more than on a real machine
    const gpu = soft ? '. This page has a canvas and this browser has no graphics card: these times are overstated, measure again on a real screen' : ''

    await step('entrances', async () => {
      const waiting = await d.ev('__kai.waiting()')
      const all = Object.entries(waiting).sort((a, b) => b[1].length - a[1].length)
      if (all[0] && all[0][1].length >= 6) add('one-entrance', 'look', 'Everything comes in the same way', all[0][1], `${all[0][1].length} blocks wait to "${all[0][0]}"`, 'elements at opacity 0 before any scroll, grouped by where they come from')
    })

    await step('rest', async () => {
      await sleep(1500)
      const f0 = await d.ev('__kai.frames'), b0 = await d.busy(), a = await d.shot()
      await sleep(1000); const b = await d.shot(); await sleep(1000)
      const c = await d.shot(), fps = Math.round((await d.ev('__kai.frames') - f0) / 2.4), work = Math.round(((await d.busy()) - b0) / 2.4)
      if (fps > 20 && a === b && b === c) add('idle-loop', 'heavy', 'A loop runs while nothing moves', [], `${fps} frame callbacks per second, ${work} ms of work per second, and the screen did not change`, 'counted for 2 s with no input, three captures compared')
      const endless = (await d.ev('__kai.collect()')).filter(x => x.endless && !x.scroll && x.seen)
      if (endless.length > 3) add('endless', 'look', 'Several things never stop moving', endless.map(x => x.who), `${endless.length} endless animations on the first screen`, 'document.getAnimations()')
    })

    await step('scroll', async () => {
      await d.S('Emulation.setCPUThrottlingRate', { rate: THROTTLE })
      const r = await wheel(d)
      await d.S('Emulation.setCPUThrottlingRate', { rate: 1 })
      if (r.max > 300 && r.y < 40) { add('scroll-locked', 'broken', 'The wheel does not move the page', [], `after a full turn of the wheel the page is at ${r.y} px of ${r.max}`, 'real wheel events in the middle of the window'); return }
      if (r.max > 300 && r.y < r.max * 0.6) skipped.push({ name: 'scroll to the end', why: `stopped at ${r.y} px of ${r.max}` })
      const slow = r.long.filter(l => l[1] >= 80).sort((a, b) => b[1] - a[1])
      if (slow.length) {
        const spots = []
        for (const [t, ms] of slow.sort((a, b) => b[1] - a[1]).slice(0, 6)) spots.push(`${ms} ms near ${await d.ev(`__kai.near(${r.at(t)})`)} (${r.at(t)} px)`)
        add('scroll-stalls', !soft && slow.some(l => l[1] >= 200) ? 'broken' : 'heavy', 'The page stalls while it scrolls', spots, `${slow.length} blocks of 80 ms or more, the longest ${slow[0][1]} ms`, `long tasks during a wheel scroll, processor slowed ${THROTTLE} times${gpu}`)
      }
      if (r.workPerFrame > 12) add('scroll-heavy', 'heavy', 'Each scrolled frame costs too much', [], `${r.workPerFrame.toFixed(1)} ms of work per frame, for 16.7 ms at 60 Hz`, `main thread time over ${r.frames} frames, processor slowed ${THROTTLE} times${gpu}`)
      const cls = r.shift.reduce((s, x) => s + x.v, 0)
      if (cls > 0.1) add('jumps', 'broken', 'Content jumps while the page scrolls', r.shift.flatMap(s => s.who), `layout shift ${cls.toFixed(2)} (0.1 is the usual limit)`, 'layout-shift entries during the scroll')
      const lay = (await d.ev('__kai.collect()')).filter(x => x.layout.length && !x.scroll)
      if (lay.length) add('layout-motion', 'heavy', 'Motion on properties that move the layout', lay.map(x => `${x.who}: ${x.layout.join(', ')}`), `${lay.length} animations or transitions`, 'keyframes of every animation seen while loading and scrolling')
      const lost = await d.ev('__kai.lost()')
      if (lost.length) add('never-shown', 'broken', 'Text that never appears', lost, `${lost.length} texts never became readable`, 'computed opacity during a full scroll, then stopped on each one, then walking its section slowly')
    })

    await step('hover', async () => {
      // one of each kind: twenty cards with the same class are one answer
      const list = await d.ev(`(() => { scrollTo({ top: 0, behavior: 'instant' }); const seen = new Set(), out = []; __kai.els = [];
        for (const e of document.querySelectorAll('a[href],button,[role=button],summary')) { const r = e.getBoundingClientRect(); if (r.width < 12 || r.height < 12 || e.disabled || __kai.opacity(e) < 0.2) continue;
          const key = e.tagName + e.className + (e.parentElement ? e.parentElement.className : ''); if (seen.has(key)) continue; seen.add(key); __kai.els.push(e); out.push(__kai.name(e)); if (out.length >= 28) break } return out })()`)
      const shaky = [], mute = []
      for (let i = 0; i < list.length; i++) {
        await d.mouse('mouseMoved', 1, 1)
        const box = await d.ev(`(async () => { const e = __kai.els[${i}]; e.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 260)); const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const hit = document.elementFromPoint(x, y); __kai.before = __kai.look(e); return { x: r.left, y: r.top, w: r.width, h: r.height, open: !!hit && (e.contains(hit) || hit.contains(e)) } })()`)
        if (!box.open || box.y < 0 || box.y + box.h > d.h) continue
        await d.mouse('mouseMoved', box.x + box.w / 2, box.y + box.h / 2); await sleep(320)
        if (await d.ev(`__kai.look(__kai.els[${i}]) === __kai.before`)) mute.push(list[i])
        // the edges: an element that moves away from the pointer loses it, comes back, and shakes
        for (const [x, y] of [[box.x + box.w / 2, box.y + box.h - 1.5], [box.x + 1.5, box.y + box.h / 2]]) {
          await d.mouse('mouseMoved', 1, 1); await sleep(220)
          await d.mouse('mouseMoved', x, y)
          let flips = 0, on = null
          for (let n = 0; n < 9; n++) { // a hand is never quite still, and the browser re-reads hover on a move
            await sleep(60); await d.mouse('mouseMoved', x + (n % 2) * 0.4, y)
            const now = await d.ev(`__kai.els[${i}].matches(':hover')`); if (on !== null && now !== on) flips++; on = now
          }
          if (flips >= 2) { shaky.push(`${list[i]} (${flips} times in 0.6 s)`); break }
        }
      }
      if (shaky.length) add('hover-shakes', 'broken', 'Hover flickers at the edge', shaky, `${shaky.length} of ${list.length} kinds of control`, 'pointer held 1.5 px inside the edge, hover state read ten times')
      if (mute.length > list.length * 0.3 && mute.length > 2) add('hover-mute', 'look', 'Controls that do not answer the pointer', mute, `${mute.length} of ${list.length} kinds of control`, 'computed style before and after the pointer is on it')
    })

    await step('keyboard', async () => {
      await d.mouse('mouseMoved', 1, 1); await sleep(600) // the hover it leaves has to finish, or its end reads as a focus style
      await d.ev(`(() => { scrollTo({ top: 0, behavior: 'instant' }); document.activeElement?.blur?.(); __kai.rest = new Map(); for (const e of document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')) __kai.rest.set(e, __kai.look(e)) })()`)
      const blind = []; let stops = 0
      for (let i = 0; i < 24; i++) {
        for (const type of ['keyDown', 'keyUp']) await d.S('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
        await sleep(170)
        const r = await d.ev(`(() => { const e = document.activeElement; if (!e || e === document.body || !__kai.rest.has(e)) return null; return { n: __kai.name(e), same: __kai.look(e) === __kai.rest.get(e) } })()`)
        if (!r) continue
        stops++; if (r.same) blind.push(r.n)
      }
      if (blind.length) add('focus-hidden', 'broken', 'The keyboard focus cannot be seen', blind, `${blind.length} of ${stops} stops`, 'computed style before and after Tab reaches the control')
    })
    if (d.errors.length) add('script-errors', 'broken', 'Scripts of the page fail', d.errors, `${d.errors.length} uncaught errors`, 'uncaught exceptions during the visit')
    await d.close()

    // the second: someone whose system asks for less motion
    await step('reduced motion', async () => {
      const m = await open(send, listeners, url, { w: 1440, h: 900, reduced: true, wait })
      await sleep(1200)
      const a = await m.shot(); await sleep(700); const b = await m.shot(); await sleep(700); const c = await m.shot()
      if (a !== b && b !== c) add('reduced-moves', 'broken', 'Still moving for people who asked for less motion', [], 'the first screen keeps changing with nobody touching it', 'three captures 0.7 s apart, prefers-reduced-motion: reduce')
      await wheel(m, { limit: 9000 })
      const moving = (await m.ev('__kai.collect()')).filter(x => x.moves && x.ms > 80 && !x.scroll)
      if (moving.length > 2) add('reduced-ignored', 'broken', 'Movement is not reduced on request', moving.map(x => x.who), `${moving.length} animations still move or scale`, 'animations seen during a scroll, prefers-reduced-motion: reduce')
      const lost = await m.ev('__kai.lost()')
      if (lost.length) add('reduced-lost', 'broken', 'Text missing for people who asked for less motion', lost, `${lost.length} texts never became readable`, 'the same check, prefers-reduced-motion: reduce')
      await m.close()
    })

    // the third: a page whose script failed to load
    await step('without script', async () => {
      const n = await open(send, listeners, url, { w: 1440, h: 900, js: false, wait: 800 })
      const [all, lost] = await n.ev('(() => { const t = __kai.texts(); return [t.length, t.filter(e => __kai.opacity(e) < 0.1).map(__kai.name)] })()')
      if (lost.length > 2 && all) add('script-only', 'heavy', 'Text that only a script can show', lost, `${lost.length} of ${all} texts invisible when the script does not run`, 'the page opened with JavaScript off')
      await n.close()
    })

    // the last: a phone
    await step('phone', async () => {
      const p = await open(send, listeners, url, { w: 390, h: 844, mobile: true, wait })
      writeFileSync(join(out, 'phone.png'), Buffer.from(await p.shot(), 'base64'))
      const wide = await p.ev(`(() => { const o = document.documentElement.scrollWidth - ${p.w}; if (o <= 1) return null; const who = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.right > ${p.w} + 1 && r.width > 0 }).map(__kai.name); return { o, who: who.slice(0, 5) } })()`)
      if (wide) add('phone-wide', 'broken', 'The page slides sideways on a phone', wide.who, `${wide.o} px wider than the screen`, 'a 390 px wide phone')
      await p.S('Emulation.setCPUThrottlingRate', { rate: THROTTLE })
      const r = await wheel(p, { limit: 9000 }), slow = r.long.filter(l => l[1] >= 100).sort((a, b) => b[1] - a[1])
      if (slow.length) {
        const spots = []; for (const [t, ms] of slow.slice(0, 5)) spots.push(`${ms} ms near ${await p.ev(`__kai.near(${r.at(t)})`)} (${r.at(t)} px)`)
        add('phone-stalls', !soft && slow[0][1] >= 200 ? 'broken' : 'heavy', 'The page stalls on a phone', spots, `${slow.length} blocks of 100 ms or more, the longest ${slow[0][1]} ms`, `long tasks during a scroll at 390 px, processor slowed ${THROTTLE} times${gpu}`)
      }
      await p.close()
    })
  })

  const rank = { broken: 0, heavy: 1, look: 2 }
  findings.sort((a, b) => rank[a.level] - rank[b.level])
  const report = { tool: 'genjutsu kai', url, title: page.title || '', date: new Date().toISOString().slice(0, 10), page, checked, skipped, findings, limits: 'Headless Chrome on this machine. Safari, real phones and the graphics card are not measured.' }
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1))
  await card([report], join(out, 'card.png'), chrome)
  return report
}

// ------------------------------------------------------------------ the picture to share
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const WORD = { broken: 'broken', heavy: 'heavy', look: 'to look at' }
function cardHtml(reports) {
  const [a, b] = reports, host = (() => { try { const u = new URL((b && !/^file:|\/\/(localhost|127\.|\[::1)/.test(b.url) ? b : a).url); return u.protocol === 'file:' ? (b || a).title || 'local page' : u.host + (u.pathname === '/' ? '' : u.pathname) } catch { return (b || a).url } })()
  const count = r => r.findings.length
  const left = new Set((b || a).findings.map(f => f.id))
  const rows = b ? [...a.findings.map(f => ({ ...f, done: !left.has(f.id) })), ...b.findings.filter(f => !a.findings.some(x => x.id === f.id)).map(f => ({ ...f, fresh: true }))] : a.findings
  const shown = rows.slice(0, 7)
  return `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:675px;padding:52px 60px;background:#f1f2f0;color:#202126;font:500 21px/1.4 "Zen Kaku Gothic New","Hiragino Sans","Inter","Segoe UI",system-ui,sans-serif;display:grid;grid-template-columns:380px 1fr;gap:56px;align-items:center}
h1{font-size:27px;line-height:1.2;font-weight:700;overflow-wrap:anywhere}.n{font-size:150px;line-height:1;font-weight:700;letter-spacing:-.04em;margin:26px 0 6px;white-space:nowrap}.n i{font-style:normal;color:#5c5f66;font-size:74px;letter-spacing:0;font-weight:500}.s{color:#5c5f66}
ul{list-style:none;padding:12px 30px;background:#fff;border-radius:18px}li{display:grid;grid-template-columns:1fr auto;gap:18px;padding:13px 0;align-items:baseline}li b{font-weight:700}li span{color:#5c5f66;font-size:17px;white-space:nowrap}li.broken span{color:#c8312a;font-weight:700}li.done b{color:#5c5f66;font-weight:500;text-decoration:line-through}li.done span{color:#202126;font-weight:500}
.f{position:absolute;left:60px;bottom:40px;font-size:17px;color:#5c5f66}</style>
<div><h1>${esc(host)}</h1><p class="n">${b ? `<i>${count(a)} to</i> ${count(b)}` : count(a)}</p><p class="s">${b ? 'findings, before and after' : count(a) === 1 ? 'finding' : 'findings'}</p></div>
<ul>${shown.length ? shown.map(f => `<li class="${f.done ? 'done' : f.level}"><b>${esc(f.title)}</b><span>${f.done ? 'fixed' : f.fresh ? 'new' : WORD[f.level]}</span></li>`).join('') : '<li><b>Nothing found by the checks that ran</b><span></span></li>'}${rows.length > shown.length ? `<li><b>${rows.length - shown.length} more</b><span></span></li>` : ''}</ul>
<p class="f">Checked in a real browser with genjutsu kai, ${esc((b || a).date)}</p>`
}
async function card(reports, file, chrome) {
  await withBrowser(chrome, async (send, listeners) => {
    const t = await open(send, listeners, 'about:blank', { w: 1200, h: 675, wait: 0 }).catch(() => null)
    if (!t) return
    await t.ev(`document.open(), document.write(${JSON.stringify(cardHtml(reports))}), document.close()`); await sleep(150)
    const { data } = await t.S('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(data, 'base64'))
  })
}

function print(r) {
  const lines = [`kai: ${r.url}`, `${r.findings.length} finding${r.findings.length === 1 ? '' : 's'}. Checked: ${r.checked.join(', ')}.`]
  for (const f of r.findings) { lines.push('', `[${f.level}] ${f.title} (${f.id})`, `  measured: ${f.measured}`, `  how: ${f.how}`); for (const w of f.where) lines.push(`  - ${w}`) }
  if (r.skipped.length) { lines.push('', 'Not checked:'); for (const s of r.skipped) lines.push(`  - ${s.name}: ${s.why}`) }
  lines.push('', r.limits)
  return lines.join('\n')
}

// A page with known faults, and the same page without them.
async function selfTest() {
  const dir = mkdtempSync(join(tmpdir(), 'kai-test-')), problems = []
  const page = bad => `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>${bad ? 'bad' : 'good'}</title><style>body{margin:0;font:18px sans-serif}section{min-height:700px;padding:40px}a{display:inline-block;padding:20px;background:#eee;color:#111}
${bad ? `a{outline:none;transition:transform .3s}a:hover{transform:translateY(-40px)}.r{opacity:0;transform:translateY(30px);transition:opacity .4s,transform .4s}.r.in{opacity:1;transform:none}.never{opacity:0}.w{width:700px;height:10px}@keyframes g{to{width:300px}}.g{width:100px;height:9px;background:red;animation:g .5s 3s 4}` : 'a:hover{background:#ccc}@media (prefers-reduced-motion:no-preference){.g{transition:opacity .3s}}'}</style>
<h1>Page</h1>${[1, 2, 3, 4, 5, 6, 7].map(i => `<section><h2 class="r">Part ${i}</h2><p>Some words here.</p><a href="#${i}" class="k${i}">Link ${i}</a></section>`).join('')}<p class="never">Lost words</p><div class="g"></div><div class="w"></div>
<script>${bad ? `new IntersectionObserver((l,o)=>l.forEach(e=>e.isIntersecting&&e.target.classList.add('in'))).observe(document.querySelector('.r'));document.querySelectorAll('.r').forEach(x=>new IntersectionObserver(l=>l[0].isIntersecting&&x.classList.add('in')).observe(x));(function f(){requestAnimationFrame(f)})();let done=0;addEventListener('scroll',()=>{if(scrollY>1500&&!done){done=1;const t=performance.now();while(performance.now()-t<160);}});setTimeout(()=>{throw new Error('kai fixture')},50)` : ''}</script>`
  try {
    writeFileSync(join(dir, 'bad.html'), page(true)); writeFileSync(join(dir, 'good.html'), page(false))
    const [bad, good] = await Promise.all([audit(join(dir, 'bad.html'), { out: join(dir, 'b'), wait: 600 }), audit(join(dir, 'good.html'), { out: join(dir, 'g'), wait: 600 })])
    const ids = new Set(bad.findings.map(f => f.id))
    for (const id of ['one-entrance', 'idle-loop', 'scroll-stalls', 'never-shown', 'hover-shakes', 'focus-hidden', 'script-errors', 'reduced-ignored', 'script-only', 'phone-wide', 'layout-motion']) if (!ids.has(id)) problems.push(`the faulty page did not give ${id}`)
    if (good.findings.length) problems.push(`the sound page gave ${good.findings.map(f => `${f.id} (${f.measured}; ${f.where.join(' / ')})`).join(', ')}`)
    for (const r of [bad, good]) if (r.skipped.length) problems.push(`not checked: ${JSON.stringify(r.skipped)}`)
    await card([bad, good], join(dir, 'c.png'))
    if (readFileSync(join(dir, 'c.png')).subarray(1, 4).toString() !== 'PNG') problems.push('no before and after card')
    for (const p of problems) console.log(`FAIL [kai self-test]: ${p}`)
    if (!problems.length) console.log('OK   [kai self-test]: eleven planted faults found, none on the sound page, both cards drawn')
    return problems.length ? 1 : 0
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

const same = (a, b) => { try { return realpathSync(a) === realpathSync(b) } catch { return false } }
if (process.argv[1] && same(process.argv[1], fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined }
  try {
    if (argv.includes('--self-test')) process.exit(await selfTest())
    const out = opt('--out'), chrome = opt('--chrome')
    if (!argv[0] || argv[0].startsWith('--') || !out) { console.error('usage: node kai.mjs <url or file.html> --out <folder> [--chrome <path>] [--wait <ms>]\n       node kai.mjs compare <before.json> <after.json> --out <folder>'); process.exit(2) }
    if (argv[0] === 'compare') {
      const [a, b] = [argv[1], argv[2]].map(f => JSON.parse(readFileSync(f, 'utf8'))), left = new Set(b.findings.map(f => f.id)), had = new Set(a.findings.map(f => f.id))
      mkdirSync(out, { recursive: true }); await card([a, b], join(out, 'before-after.png'), chrome)
      console.log(`fixed: ${[...had].filter(i => !left.has(i)).join(', ') || 'none'}\nleft: ${[...left].filter(i => had.has(i)).join(', ') || 'none'}\nnew: ${[...left].filter(i => !had.has(i)).join(', ') || 'none'}\ncard: ${join(out, 'before-after.png')}`)
    } else console.log(print(await audit(argv[0], { out, chrome, wait: Number(opt('--wait')) || 2500 })))
  } catch (e) { console.error(`kai.mjs: ${e.message}`); process.exit(1) }
}
