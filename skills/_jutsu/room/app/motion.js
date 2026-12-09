/* The motion sheet: a thesis or its variants, performed. One master clock drives every
   option, so variants stay comparable and a flip from A to B lands on the same instant.
   Tracks are grouped by trigger and played in order (enter, hover there and back, press,
   loop, scroll, exit), each element's animation held paused and set to its time on every
   frame: that is what makes slow motion, frame stepping, scrubbing and the onion skin exact.
   The user can drag the bezier handles, the spring sliders and the red bars of the dope
   sheet; each change is a tuned value the agent reads back with its old number. */
(function () {
  'use strict'
  const R = window.Room, E = window.Ease
  const { h, svg, sanitize, cssClean, clamp, round } = R

  const ORDER = ['enter', 'hover', 'press', 'loop', 'scroll', 'exit']
  const HOLD = 520 // ms a hover or a press is held before it is let go
  const GAP = 360 // ms between two trigger groups
  const SPEEDS = [1, 0.5, 0.25, 0.1]
  const ONION = 7

  const PRESET_CSS = `
:host{all:initial;font:500 14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d1d22}
.stage-root{position:absolute;inset:0;display:grid;place-items:center;padding:22px}
.card{width:min(260px,80%);background:#fff;border:1px solid #d8dbe0;border-radius:12px;padding:14px;box-shadow:0 1px 2px rgba(20,20,30,.06)}
.card .media{height:84px;border-radius:8px;background:repeating-linear-gradient(135deg,#e6e9ee 0 8px,#eef0f3 8px 16px);margin-bottom:12px}
.card h3{font:600 16px/1.25 system-ui,sans-serif;margin:0 0 4px}
.card p{margin:0 0 10px;color:#5a5f69;font-size:13px}
.card b{font:600 18px/1 system-ui,sans-serif}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;width:min(640px,94%)}
.cards .card{width:auto;padding:12px}
.cards .card .media{height:60px}
.list{width:min(360px,90%);display:grid;gap:6px}
.row{display:grid;grid-template-columns:28px 1fr;gap:10px;align-items:center;background:#fff;border:1px solid #d8dbe0;border-radius:10px;padding:6px 10px}
.row i{width:28px;height:28px;border-radius:50%;background:#dfe3ea}
.row span{display:grid;gap:5px}.row span::before,.row span::after{content:"";height:8px;border-radius:4px;background:#e3e6eb}
.row span::before{width:70%;background:#c9ced7}.row span::after{width:45%}
.btn{font:600 15px/1 system-ui,sans-serif;padding:13px 22px;border-radius:10px;border:0;background:#1d1d22;color:#fff}
.heading{font:700 clamp(24px,4vw,40px)/1.1 system-ui,sans-serif;margin:0;max-width:16ch;text-align:center;letter-spacing:-.02em}
.heading .w{display:inline-block}
.image{width:min(340px,80%);aspect-ratio:4/3;border-radius:10px;background:linear-gradient(160deg,#c8d3e6,#8796b5);position:relative;overflow:hidden}
.image::after{content:"";position:absolute;inset:auto 12% 14% 12%;height:28%;border-radius:50% 50% 8px 8px;background:#5f6f90}
.scrim{position:absolute;inset:0;background:rgba(20,20,28,.35)}
.panel{position:relative;width:min(320px,82%);background:#fff;border-radius:14px;padding:18px;box-shadow:0 12px 32px rgba(20,20,30,.22)}
.panel h3{margin:0 0 6px;font:600 17px/1.2 system-ui,sans-serif}.panel p{margin:0;color:#5a5f69;font-size:13px}
.toast{position:absolute;right:18px;bottom:18px;background:#1d1d22;color:#fff;border-radius:10px;padding:11px 14px;font-size:13px;box-shadow:0 6px 18px rgba(20,20,30,.2)}
.nav{display:flex;gap:22px;position:relative;padding-bottom:6px;font-weight:600}
.nav .link{color:#1d1d22}
.nav .underline{position:absolute;left:0;bottom:0;height:2px;width:44px;background:#1d1d22}
`
  const PRESETS = {
    card: '<div class="card"><div class="media"></div><h3>Pro plan</h3><p>Everything in Team, plus audit logs.</p><b>$24</b></div>',
    cards: '<div class="cards"><div class="card"><div class="media"></div><h3>Starter</h3><b>$0</b></div><div class="card"><div class="media"></div><h3>Team</h3><b>$12</b></div><div class="card"><div class="media"></div><h3>Pro</h3><b>$24</b></div></div>',
    list: '<div class="list"><div class="row"><i></i><span></span></div><div class="row"><i></i><span></span></div><div class="row"><i></i><span></span></div><div class="row"><i></i><span></span></div><div class="row"><i></i><span></span></div></div>',
    button: '<button class="btn" type="button">Save changes</button>',
    heading: '<h2 class="heading"><span class="w">Every</span> <span class="w">frame</span> <span class="w">has</span> <span class="w">a</span> <span class="w">reason</span></h2>',
    image: '<div class="image"></div>',
    panel: '<div class="scrim"></div><div class="panel"><h3>Delete this project?</h3><p>It goes to the bin for 30 days.</p></div>',
    toast: '<div class="toast">Saved. Undo</div>',
    nav: '<nav class="nav"><span class="link">Work</span><span class="link">Studio</span><span class="link">Journal</span><span class="underline"></span></nav>',
  }

  const camel = k => (k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()))
  const kf = o => { const out = {}; for (const [k, v] of Object.entries(o || {})) out[camel(k)] = typeof v === 'number' && k !== 'opacity' && !/scale|zIndex|z-index/i.test(k) ? `${v}px` : v; return out }
  const fmt = ms => `${Math.round(ms)}ms`

  R.kinds.motion = R.kinds.variants = function motionSheet(sheet, ctx) {
    const multi = Array.isArray(sheet.options)
    const options = multi ? sheet.options : [{ id: '_', name: sheet.title, tracks: sheet.tracks, stage: sheet.stage }]
    const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const S = { T: 0, playing: false, speed: 1, loop: false, onion: false, reduced: false, flip: false, flipAt: 0, total: 0, last: 0, raf: 0, loopWait: 0 }
    const views = []

    const toolbar = h('div', { class: 'toolbar' })
    const grid = h('div', { class: `mo-grid${multi ? ' cols' : ''}` })
    const el = h('div', { class: 'motion' }, toolbar, grid)

    // ------------------------------------------------------------- one option

    function pathOf(o, i, field) { return `${multi ? `options.${o.id}.` : ''}tracks[${i}].${field}` }
    function labelOf(o, tr, field) { return `${multi ? `${o.name} · ` : ''}${tr.name} ${field}` }

    function effective(o, tr, i) {
      const get = (f, dflt) => { const v = ctx.tunedValue(pathOf(o, i, f)); return v === undefined ? (tr[f] === undefined ? dflt : tr[f]) : v }
      let easing = get('easing', 'linear')
      if (typeof easing === 'string' && easing.startsWith('{')) { try { easing = JSON.parse(easing) } catch {} }
      let duration = get('duration', undefined)
      let delay = get('delay', 0), stagger = get('stagger', 0)
      let from = tr.from, to = tr.to, keyframes = tr.keyframes
      let warn = null
      if (S.reduced) {
        const r = tr.reduced
        if (r === 'instant') { duration = 1; delay = 0; stagger = 0; easing = 'linear' }
        else if (r && typeof r === 'object') {
          if (r.from || r.to) { from = r.from || {}; to = r.to || {}; keyframes = undefined }
          if (r.keyframes) keyframes = r.keyframes
          if (r.duration !== undefined) duration = r.duration
          if (r.easing !== undefined) easing = r.easing
          if (r.delay !== undefined) delay = r.delay
          if (r.stagger !== undefined) stagger = r.stagger
        } else if (r !== 'same') warn = 'no reduced version given: shown as is'
      }
      const ez = E.parse(easing, typeof duration === 'number' ? duration : undefined)
      if (typeof duration !== 'number') duration = ez.duration || 400
      return { tr, i, trigger: tr.trigger || 'enter', easing, ez, duration: Math.max(1, duration), delay, stagger, from, to, keyframes, warn }
    }

    function makeView(o, idx) {
      const st = o.stage || sheet.stage || { preset: 'card' }
      const v = { o, idx, st, eff: [], anims: [], ghosts: [], sel: 0, hoverT: 0, pointer: false, schedule: null }
      const host = h('div', { class: 'host' })
      const root = host.attachShadow({ mode: 'open' })
      v.root = root
      const scrubIn = h('input', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': 'scroll position' })
      const stage = h('div', { class: 'stage', style: { '--h': `${st.height || (multi ? 230 : 320)}px`, background: st.background || '' }, 'data-note': `${multi ? `${o.name} · ` : ''}stage` },
        host, h('div', { class: 'scrub' }, h('span', null, 'scroll'), scrubIn), h('span', { class: 'lbl' }, st.label || (st.preset ? st.preset : '')),
        h('span', { class: 'hint' }))
      v.stageEl = stage
      v.hint = stage.querySelector('.hint')
      scrubIn.addEventListener('input', () => { pause(); const seg = v.schedule.segs.find(s => s.trigger === 'scroll'); if (seg) { stopSolo(); S.T = seg.at + (scrubIn.value / 1000) * seg.len; apply() } })
      v.scrubIn = scrubIn
      v.curve = h('div', { class: `curve${ctx.locked() ? ' locked' : ''}`, 'data-note': `${multi ? `${o.name} · ` : ''}curve` })
      v.dope = h('div', { class: `dope${ctx.locked() ? ' locked' : ''}`, 'data-note': `${multi ? `${o.name} · ` : ''}timing` })
      v.numbers = h('div', { class: 'tablewrap' })
      if (multi) {
        const letter = String.fromCharCode(65 + idx)
        const head = h('button', { class: 'option-head', onclick: () => ctx.pick(o.id), 'aria-label': `pick ${letter}` },
          h('span', { class: 'letter' }, letter, svg('svg', { viewBox: '0 0 46 46', 'aria-hidden': 'true' }, svg('path', { d: 'M23 3c11 0 20 8 20 19 0 12-9 21-21 21C10 43 3 34 3 23 3 12 12 4 25 4' }))),
          h('span', { class: 'nm' }, o.name), h('span', { class: 'pk' }, ctx.lang === 'fr' ? 'choisie' : 'picked'),
          o.summary && h('span', { class: 'sum' }, o.summary))
        const details = h('details', { class: 'tech' }, h('summary', { class: 'hintline', style: { cursor: 'pointer', padding: '2px 0' } }, ctx.lang === 'fr' ? 'les valeurs' : 'the numbers'), v.numbers)
        v.el = h('section', { class: 'option', 'data-option': o.id }, head, h('div', { class: 'option-body' }, stage, v.curve, v.dope, details))
      } else {
        v.el = h('section', { 'data-option': o.id },
          h('div', { class: 'mo-main' }, stage, v.curve),
          h('div', { class: 'sec tech' }, h('h2', null, ctx.lang === 'fr' ? 'timeline' : 'timeline', h('span', { class: 'aside muted' }, ctx.lang === 'fr' ? 'tire une barre rouge pour régler, clique pour te placer' : 'drag a red bar to tune it, click anywhere to scrub')), v.dope),
          h('div', { class: 'sec tech' }, h('h2', null, ctx.lang === 'fr' ? 'les valeurs' : 'the numbers'), v.numbers))
      }
      // Pointing at a take replays its entrance, that take alone. Only a real mouse movement counts
      // (a scroll that slides a card under a still pointer does not), the pointer has to rest a
      // moment, and a brush out of the card and back does not replay it twice.
      const zone = multi ? v.el : stage
      zone.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch' || (!e.movementX && !e.movementY)) return
        clearTimeout(v.leaveT)
        if (v.played || v.armed || v.solo != null) return
        v.armed = setTimeout(() => { v.armed = 0; v.played = true; replay(v) }, 140)
      })
      zone.addEventListener('pointerleave', () => {
        clearTimeout(v.armed); v.armed = 0
        clearTimeout(v.leaveT); v.leaveT = setTimeout(() => { v.played = false }, 300)
      })
      zone.addEventListener('pointerup', e => { if (e.pointerType === 'touch') replay(v, true) })
      // pointer: a hover or press track answers the real pointer when the clock is still
      stage.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') endIntro(); v.pointer = 'hover'; kick() })
      stage.addEventListener('pointerleave', () => { v.pointer = false; kick() })
      stage.addEventListener('pointerdown', () => { if (v.eff.some(e => e.trigger === 'press')) { v.pointer = 'press'; kick() } })
      stage.addEventListener('pointerup', () => { if (v.pointer === 'press') { v.pointer = 'hover'; kick() } })
      return v
    }

    function fill(v) {
      const st = v.st
      // the face and the color sit on the host, so a stage's "body" rule (rewritten to it) wins
      const css = PRESET_CSS + (st.css ? window.RoomRules.hostCSS(cssClean(st.css), 'stage-root') : '')
      // presets are the room's own markup; anything else goes through the sanitizer
      v.main = R.fillShadow(v.root, `${css}\n.ghost{pointer-events:none;filter:grayscale(1)}`, st.html ? st.html : PRESETS[st.preset] || PRESETS.card, 'stage-root')
    }

    function targetsIn(v, root, tr) {
      let list = []
      try { list = tr.target ? Array.from(root.querySelectorAll(tr.target)) : [root.firstElementChild].filter(Boolean) } catch { list = [] }
      return list
    }

    function buildAnims(v, root, store) {
      store.length = 0
      for (const e of v.eff) {
        const els = targetsIn(v, root, e.tr)
        const n = els.length
        els.forEach((node, k) => {
          let order = k
          if (e.tr.staggerFrom === 'end') order = n - 1 - k
          else if (e.tr.staggerFrom === 'center') order = Math.abs(k - (n - 1) / 2)
          let frames
          if (e.keyframes) frames = e.keyframes.map(kf)
          else {
            const from = kf(e.from), to = kf(e.to)
            const cs = getComputedStyle(node)
            for (const p of Object.keys(from)) if (!(p in to)) to[p] = cs[p] || ''
            for (const p of Object.keys(to)) if (!(p in from)) from[p] = cs[p] || ''
            frames = [from, to]
          }
          try {
            // Enter, loop and scroll tracks hold their first frame before they start. Hover,
            // press and exit tracks apply only while they run: held at rest, they would paint
            // their first frame over another track animating the same property.
            const held = e.trigger === 'enter' || e.trigger === 'loop' || e.trigger === 'scroll'
            const a = node.animate(frames, {
              duration: e.duration, delay: e.delay + order * e.stagger, easing: e.ez.css, fill: held ? 'both' : 'forwards',
              iterations: e.trigger === 'loop' ? Infinity : 1, direction: e.trigger === 'loop' && e.tr.alternate ? 'alternate' : 'normal',
            })
            a.pause()
            store.push({ a, e, held, start: e.delay + order * e.stagger })
          } catch (err) { e.warn = `cannot play: ${err.message}` }
        })
        e.count = n
        if (!n) e.warn = `no element matches "${e.tr.target || 'the first element'}"`
      }
    }

    // The order the trigger groups play in, with where each starts on the master clock.
    function schedule(v) {
      const segs = []
      let at = 0
      for (const trig of ORDER) {
        const es = v.eff.filter(e => e.trigger === trig)
        if (!es.length) continue
        const span = Math.max(...es.map(e => e.delay + Math.max(0, (e.count || 1) - 1) * e.stagger + e.duration))
        const len = trig === 'hover' || trig === 'press' ? span * 2 + HOLD : trig === 'loop' ? span * 2 : span
        segs.push({ trigger: trig, at, len, span })
        at += len + GAP
      }
      return { segs, total: Math.max(1, at - GAP) }
    }
    // The time an animation of a trigger group is at, for a master time T.
    function localTime(sched, trig, T) {
      const seg = sched.segs.find(s => s.trigger === trig)
      if (!seg) return 0
      const x = T - seg.at
      if (x <= 0) return 0
      if (trig === 'hover' || trig === 'press') {
        if (x <= seg.span) return x
        if (x <= seg.span + HOLD) return seg.span
        return Math.max(0, seg.span - (x - seg.span - HOLD))
      }
      return Math.min(x, seg.len)
    }

    function setTime(x, lt) { x.a.currentTime = !x.held && lt <= 0 ? -1 : lt }

    function rebuild(v) {
      v.eff = (v.o.tracks || []).map((tr, i) => effective(v.o, tr, i))
      fill(v)
      buildAnims(v, v.main, v.anims)
      v.schedule = schedule(v)
      v.stageEl.classList.toggle('has-scroll', v.eff.some(e => e.trigger === 'scroll'))
      const hasPointer = v.eff.some(e => e.trigger === 'hover' || e.trigger === 'press')
      v.hint.textContent = hasPointer ? (ctx.lang === 'fr' ? 'survole pour essayer' : 'hover to try it') : ''
      buildGhosts(v)
      drawCurve(v)
      drawDope(v)
      drawNumbers(v)
    }

    function buildGhosts(v) {
      v.root.querySelectorAll('.ghostwrap').forEach(g => g.remove())
      v.ghosts = []
      if (!S.onion) return
      for (let g = 0; g < ONION; g++) {
        const wrap = document.createElement('div')
        wrap.className = 'stage-root ghostwrap ghost'
        for (const n of v.main.childNodes) wrap.append(n.cloneNode(true))
        wrap.style.opacity = String(0.1 + (0.22 * g) / (ONION - 1))
        v.main.before(wrap)
        const store = []
        buildAnims(v, wrap, store)
        v.ghosts.push(store)
      }
    }

    function applyView(v, T) {
      for (const x of v.anims) setTime(x, localTime(v.schedule, x.e.trigger, T))
      if (S.onion && v.ghosts.length) {
        // the frames of the trigger group the clock is in (the first one at rest)
        const seg = v.schedule.segs.find(s => T >= s.at && T <= s.at + s.len) || v.schedule.segs[0]
        if (seg) v.ghosts.forEach((store, g) => {
          const at = seg.at + (seg.trigger === 'hover' || seg.trigger === 'press' ? seg.span : seg.len) * (g / (ONION - 1))
          for (const x of store) setTime(x, localTime(v.schedule, x.e.trigger, at))
        })
      }
      const seg = v.schedule.segs.find(s => s.trigger === 'scroll')
      if (seg && !v.scrubIn.matches(':active')) v.scrubIn.value = String(Math.round(clamp((T - seg.at) / seg.len, 0, 1) * 1000))
      headCurve(v, T)
      headDope(v, T)
    }

    // ------------------------------------------------------------- the curve

    function drawCurve(v) {
      const box = v.curve
      box.innerHTML = ''
      const e = v.eff[v.sel]
      if (!e) return
      const W = 200, H = 160, P = 14
      let lo = 0, hi = 1
      for (let i = 0; i <= 120; i++) { const y = e.ez.f(i / 120); lo = Math.min(lo, y); hi = Math.max(hi, y) }
      if (e.ez.kind === 'bezier') { lo = Math.min(lo, e.ez.p[1], e.ez.p[3]); hi = Math.max(hi, e.ez.p[1], e.ez.p[3]) }
      lo = Math.min(lo, -0.05); hi = Math.max(hi, 1.05)
      const X = x => P + x * (W - 2 * P)
      const Y = y => H - P - ((y - lo) / (hi - lo)) * (H - 2 * P)
      const pts = []
      for (let i = 0; i <= 120; i++) pts.push(`${X(i / 120).toFixed(2)},${Y(e.ez.f(i / 120)).toFixed(2)}`)
      const g = svg('g', { class: 'grid' })
      for (let i = 1; i < 4; i++) g.append(svg('line', { x1: X(i / 4), x2: X(i / 4), y1: Y(lo), y2: Y(hi) }))
      const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `easing ${e.ez.label}` }, g,
        svg('rect', { class: 'frame', x: X(0), y: Y(1), width: X(1) - X(0), height: Y(0) - Y(1) }),
        (hi > 1.05 || lo < -0.05) && svg('line', { class: 'over', x1: X(0), x2: X(1), y1: Y(1), y2: Y(1) }),
        svg('polyline', { class: 'path', points: pts.join(' ') }))
      v.curveMap = { X, Y, lo, hi, W, H, P }
      v.headLine = svg('line', { class: 'headline', x1: X(0), x2: X(0), y1: Y(lo), y2: Y(hi) })
      v.headDot = svg('circle', { class: 'head', r: 4.5, cx: X(0), cy: Y(0) })
      s.append(v.headLine)
      if (e.ez.kind === 'bezier' && !ctx.locked()) {
        const p = e.ez.p.slice()
        const a1 = svg('line', { class: 'arm', x1: X(0), y1: Y(0), x2: X(p[0]), y2: Y(p[1]) })
        const a2 = svg('line', { class: 'arm', x1: X(1), y1: Y(1), x2: X(p[2]), y2: Y(p[3]) })
        const h1 = svg('circle', { class: 'handle', r: 6, cx: X(p[0]), cy: Y(p[1]) })
        const h2 = svg('circle', { class: 'handle', r: 6, cx: X(p[2]), cy: Y(p[3]) })
        s.append(a1, a2, h1, h2)
        const drag = (handle, which) => handle.addEventListener('pointerdown', ev => {
          ev.preventDefault()
          handle.setPointerCapture(ev.pointerId)
          const move = mv => {
            const r = s.getBoundingClientRect()
            const sx = ((mv.clientX - r.left) / r.width) * W, sy = ((mv.clientY - r.top) / r.height) * H
            const x = round(clamp((sx - P) / (W - 2 * P), 0, 1), 3)
            const y = round(clamp(lo + ((H - P - sy) / (H - 2 * P)) * (hi - lo), -1, 2), 3)
            if (which === 1) { p[0] = x; p[1] = y } else { p[2] = x; p[3] = y }
            ctx.tune(pathOf(v.o, e.i, 'easing'), labelOf(v.o, e.tr, 'easing'), originalEasing(e), E.fmtBezier(p))
            softRebuild(v)
          }
          const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); drawCurve(v); applyView(v, S.T) }
          handle.addEventListener('pointermove', move)
          handle.addEventListener('pointerup', up)
        })
        drag(h1, 1); drag(h2, 2)
      }
      s.append(v.headDot)
      box.append(h('div', { class: 'pick' }, v.eff.length > 1 ? `${e.tr.name}  (${v.sel + 1}/${v.eff.length})` : e.tr.name), s,
        h('div', { class: 'ez' }, tunedText(v, e, 'easing', e.ez.kind === 'spring' ? e.ez.label : typeof e.easing === 'string' ? e.easing : e.ez.label)),
        h('div', { class: 'meta' }, h('span', null, `${fmt(e.duration)}${e.delay ? ` +${fmt(e.delay)}` : ''}${e.stagger ? ` · ${fmt(e.stagger)} stagger` : ''}`),
          h('span', null, e.ez.kind === 'spring' ? `${ctx.lang === 'fr' ? 'au repos' : 'settles'} ${fmt(e.ez.settleMs)}${e.ez.overshoot > 0.005 ? ` · +${Math.round(e.ez.overshoot * 100)}%` : ''}` : e.ez.overshoot > 0.005 ? `+${Math.round(e.ez.overshoot * 100)}%` : '')))
      if (e.ez.kind === 'spring') box.append(springSliders(v, e))
      if (e.ez.kind === 'fn') box.append(h('div', { class: 'meta' }, h('span', null, ctx.lang === 'fr' ? 'tracée depuis sa définition, jouée en linear()' : 'drawn from its definition, played as linear()')))
      if (e.ez.unknown) box.append(h('div', { class: 'meta' }, h('span', { class: 't' }, ctx.lang === 'fr' ? 'easing inconnue : jouée en linéaire' : 'unknown easing: played as linear')))
    }
    function originalEasing(e) {
      const o = e.tr.easing
      return typeof o === 'string' ? o : Array.isArray(o) ? `[${o.join(', ')}]` : JSON.stringify(o)
    }
    function tunedText(v, e, field, now) {
      const t = ctx.draft.tuned.get(pathOf(v.o, e.i, field))
      if (!t) return now
      return h('span', null, h('span', { class: 'was' }, String(t.from)), ' ', h('span', { class: 'pencil' }, String(t.to)))
    }
    function springSliders(v, e) {
      const sp = typeof e.easing === 'object' && e.easing.spring ? { ...e.easing.spring } : {}
      const ranges = {
        stiffness: [10, 1500, 1], damping: [0, 120, 0.5], mass: [0.1, 5, 0.1], response: [0.1, 2, 0.01], dampingFraction: [0.05, 1.5, 0.01],
        dampingRatio: [0.05, 1.5, 0.01], duration: [0.1, 2, 0.01], bounce: [-0.5, 0.95, 0.01],
      }
      const wrap = h('div', { class: 'sliders' })
      for (const k of Object.keys(sp)) {
        if (!ranges[k] || typeof sp[k] !== 'number') continue
        const [mn, mx, step] = ranges[k]
        const out = h('output', null, String(sp[k]))
        const inp = h('input', { type: 'range', min: String(mn), max: String(mx), step: String(step), value: String(sp[k]), disabled: ctx.locked() || undefined })
        inp.addEventListener('input', () => {
          sp[k] = Number(inp.value)
          out.textContent = inp.value
          ctx.tune(pathOf(v.o, e.i, 'easing'), labelOf(v.o, e.tr, 'easing'), originalEasing(e), JSON.stringify({ spring: sp }))
          softRebuild(v)
        })
        inp.addEventListener('change', () => { drawCurve(v); applyView(v, S.T) })
        wrap.append(h('label', null, k, inp, out))
      }
      return wrap
    }
    function headCurve(v, T) {
      const e = v.eff[v.sel]
      if (!e || !v.curveMap || !v.headDot) return
      const local = localTime(v.schedule, e.trigger, T) - e.delay
      let x = clamp(local / e.duration, 0, 1)
      if (e.trigger === 'loop') x = ((local % e.duration) + e.duration) % e.duration / e.duration
      const { X, Y } = v.curveMap
      v.headDot.setAttribute('cx', X(x)); v.headDot.setAttribute('cy', Y(e.ez.f(x)))
      v.headLine.setAttribute('x1', X(x)); v.headLine.setAttribute('x2', X(x))
    }

    // ------------------------------------------------------------- the dope sheet

    function drawDope(v) {
      const box = v.dope
      box.innerHTML = ''
      const total = S.total || v.schedule.total
      const pct = ms => `${(ms / total) * 100}%`
      const ticks = h('div', { class: 'ticks' })
      const step = [50, 100, 200, 250, 500, 1000, 2000].find(s => total / s <= (multi ? 6 : 12)) || 5000
      for (let ms = 0; ms <= total; ms += step) ticks.append(h('i', { style: { left: pct(ms) } }), h('span', { style: { left: pct(ms) } }, ms === 0 ? '0' : ms >= 1000 ? `${ms / 1000}s` : ms))
      box.append(h('div', { class: 'ruler', style: { '--names': multi ? '110px' : '150px' } }, h('div'), ticks))
      const lanes = h('div')
      v.playhead = h('div', { class: 'playhead' })
      v.eff.forEach((e, i) => {
        const seg = v.schedule.segs.find(s => s.trigger === e.trigger)
        const lane = h('div', { class: 'lane' })
        const bars = Math.min(e.count || 1, 8)
        for (let k = 0; k < bars; k++) {
          const start = seg.at + e.delay + k * e.stagger
          const bar = h('div', { class: `bar-ms${k ? ' ghost' : ''}`, style: { left: pct(start), width: pct(e.duration), marginTop: `${-4.5 + (k ? Math.min(k, 3) * 2 : 0)}px`, height: k ? '3px' : '9px' } })
          if (!k && !ctx.locked() && !S.reduced) {
            const grip = h('div', { class: 'grip', title: 'duration' }), mover = h('div', { class: 'move', title: 'delay' })
            bar.append(mover, grip)
            dragBar(v, e, grip, 'duration', lane, total)
            dragBar(v, e, mover, 'delay', lane, total)
          }
          lane.append(bar)
          if (!k && e.delay) lane.append(h('div', { class: 'delay', style: { left: pct(seg.at), width: pct(e.delay) } }))
          if (!k && (e.trigger === 'hover' || e.trigger === 'press')) lane.append(h('div', { class: 'bar-ms ghost', style: { left: pct(seg.at + seg.span + HOLD + (seg.span - e.delay - e.duration)), width: pct(e.duration) } }))
        }
        const name = h('div', { class: 'nm', title: e.tr.name, onclick: () => { v.sel = i; drawCurve(v); drawDope(v); applyView(v, S.T) } },
          e.tr.name, h('small', null, `${e.trigger}${e.count > 1 ? ` ×${e.count}` : ''}`))
        lanes.append(h('div', { class: 'row', 'aria-selected': i === v.sel ? 'true' : 'false', style: { '--names': multi ? '110px' : '150px' } }, name, lane))
      })
      // The names select a track, the red bars tune it, and the rest of the lanes scrub: the
      // rows let the pointer through to the scrub zone under them, except on those two.
      const zone = h('div', { class: 'scrubzone', style: { left: multi ? '110px' : '150px' } })
      zone.addEventListener('pointerdown', ev => {
        if (ev.target !== zone) return
        pause()
        zone.setPointerCapture(ev.pointerId)
        const at = mv => { const r = zone.getBoundingClientRect(); stopSolo(); S.T = clamp((mv.clientX - r.left) / r.width, 0, 1) * total; apply() }
        at(ev)
        const up = () => { zone.removeEventListener('pointermove', at); zone.removeEventListener('pointerup', up) }
        zone.addEventListener('pointermove', at)
        zone.addEventListener('pointerup', up)
      })
      lanes.classList.add('lanes')
      box.append(h('div', { class: 'lanes-wrap' }, zone, lanes, h('div', { class: 'headzone', style: { left: multi ? '110px' : '150px' } }, v.playhead)))
      v.dopeTotal = total
    }
    function dragBar(v, e, handle, field, lane, total) {
      handle.addEventListener('pointerdown', ev => {
        ev.preventDefault(); ev.stopPropagation()
        pause()
        handle.setPointerCapture(ev.pointerId)
        const x0 = ev.clientX, w = lane.getBoundingClientRect().width
        const base = field === 'duration' ? e.duration : e.delay
        const orig = e.tr[field] === undefined ? (field === 'delay' ? 0 : e.duration) : e.tr[field]
        const move = mv => {
          const ms = Math.round(clamp(base + ((mv.clientX - x0) / w) * total, field === 'duration' ? 20 : 0, 8000) / 10) * 10
          ctx.tune(pathOf(v.o, e.i, field), labelOf(v.o, e.tr, field), orig, ms)
          softRebuild(v, true)
        }
        const up = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); fullRebuild() }
        handle.addEventListener('pointermove', move)
        handle.addEventListener('pointerup', up)
      })
    }
    function headDope(v, T) {
      if (v.playhead) v.playhead.style.left = `${(T / (v.dopeTotal || S.total || 1)) * 100}%`
    }

    // ------------------------------------------------------------- the numbers

    function drawNumbers(v) {
      const lockedNow = ctx.locked()
      const fr = ctx.lang === 'fr'
      const cell = (e, field, val) => {
        const t = ctx.draft.tuned.get(pathOf(v.o, e.i, field))
        if (lockedNow || S.reduced) return h('td', null, t ? [h('span', { class: 'was v' }, String(t.from)), ' ', h('span', { class: 'pencil v' }, String(t.to))] : h('span', { class: 't' }, val === undefined ? '0' : String(val)))
        const inp = h('input', { type: 'number', min: '0', max: '20000', step: '10', value: String(Math.round(val || 0)), class: 'v', style: { width: '72px', border: '0', borderBottom: '1px solid currentColor', background: 'transparent', color: t ? 'var(--blue)' : 'var(--red)', fontSize: '12.5px' }, 'aria-label': `${e.tr.name} ${field}` })
        inp.addEventListener('change', () => {
          const orig = e.tr[field] === undefined ? (field === 'duration' ? e.duration : 0) : e.tr[field]
          ctx.tune(pathOf(v.o, e.i, field), labelOf(v.o, e.tr, field), orig, Math.max(field === 'duration' ? 1 : 0, Number(inp.value) || 0))
          fullRebuild()
        })
        return h('td', null, inp, t && h('span', { class: 'was v', style: { marginLeft: '6px', fontSize: '11px' } }, String(t.from)))
      }
      const props = e => {
        const fmtObj = o => Object.entries(o || {}).map(([k, val]) => `${k}: ${val}`).join('; ')
        if (e.keyframes) return e.keyframes.map(fmtObj).join('  →  ')
        return `${fmtObj(e.from) || '(as is)'}  →  ${fmtObj(e.to) || '(as is)'}`
      }
      const reducedText = e => {
        const r = e.tr.reduced
        if (r === 'instant') return fr ? 'instantané' : 'instant'
        if (r === 'same') return fr ? 'identique' : 'same'
        if (r && typeof r === 'object') {
          const fmtObj = o => Object.entries(o || {}).map(([k, val]) => `${k}: ${val}`).join('; ')
          const move = r.keyframes ? r.keyframes.map(fmtObj).join('  →  ') : (r.from || r.to) ? `${fmtObj(r.from) || '(as is)'}  →  ${fmtObj(r.to) || '(as is)'}` : ''
          return [move, r.duration !== undefined ? `${r.duration}ms` : ''].filter(Boolean).join(', ')
        }
        return h('span', { class: 'warn' }, fr ? 'manquant' : 'missing')
      }
      v.numbers.innerHTML = ''
      v.numbers.append(h('table', { class: 'numbers' },
        h('thead', null, h('tr', null, ['track', 'trigger', 'duration', 'delay', 'stagger', 'easing', 'from → to', 'reduced motion'].map(x => h('th', null, x)))),
        h('tbody', null, v.eff.map(e => h('tr', null,
          h('td', null, e.tr.name, e.warn && h('div', { class: 'warn' }, e.warn)), h('td', { class: 'mono' }, e.trigger),
          cell(e, 'duration', e.tr.duration === undefined ? e.duration : e.duration), cell(e, 'delay', e.delay), cell(e, 'stagger', e.stagger),
          h('td', { class: 't', style: { fontSize: '11.5px', wordBreak: 'break-all' } }, tunedText(v, e, 'easing', e.ez.kind === 'spring' ? e.ez.label : originalEasing(e))),
          h('td', { class: 'props' }, props(e)), h('td', { class: 'props' }, reducedText(e)))))))
    }

    // ------------------------------------------------------------- the clock

    function softRebuild(v, keepDope) {
      v.eff = (v.o.tracks || []).map((tr, i) => effective(v.o, tr, i))
      fill(v)
      buildAnims(v, v.main, v.anims)
      v.schedule = schedule(v)
      buildGhosts(v)
      if (!keepDope) drawDope(v)
      totals()
      apply()
    }
    function fullRebuild() {
      views.forEach(rebuild)
      totals()
      views.forEach(v => { drawDope(v) })
      apply()
    }
    function totals() { S.total = Math.max(1, ...views.map(v => v.schedule.total)) }
    function apply() { views.forEach(v => { if (v.solo == null) applyView(v, Math.min(S.T, v.schedule.total + 1)) }) }

    function tick(now) {
      S.raf = 0
      const dt = Math.min(64, now - (S.last || now))
      S.last = now
      let again = false
      if (S.playing) {
        S.T += dt * S.speed
        if (S.T >= S.total) {
          S.T = S.total
          if (S.loop) { S.loopWait += dt; if (S.loopWait > 650) { S.loopWait = 0; S.T = 0 } }
          else { S.playing = false; S.intro = false; syncPlay(); if (hasExit()) { S.T = restT(); views.forEach(v => { v.hoverT = 0 }) } }
        }
        // a pointer already on a stage when the clock stops takes over at once
        again = S.playing || views.some(v => v.pointer)
        apply()
      } else {
        // a take replaying on its own clock, after the pointer came onto it
        views.forEach(v => {
          if (v.solo == null) return
          v.solo += dt * S.speed
          if (v.solo >= v.soloEnd) { v.solo = null; applyView(v, v.soloEnd); v.hoverT = 0; if (v.pointer) again = true }
          else { applyView(v, v.solo); again = true }
        })
        // the real pointer drives hover and press tracks while the clock is still
        views.forEach(v => {
          if (v.solo != null) return
          const seg = v.schedule.segs.find(s => s.trigger === 'hover') || v.schedule.segs.find(s => s.trigger === 'press')
          if (!seg) return
          const want = v.pointer ? seg.span : 0
          if (v.hoverT === want) return
          v.hoverT = want > v.hoverT ? Math.min(want, v.hoverT + dt * S.speed) : Math.max(0, v.hoverT - dt * S.speed)
          const T = seg.at + v.hoverT
          for (const x of v.anims) if (x.e.trigger === 'hover' || x.e.trigger === 'press') setTime(x, localTime(v.schedule, x.e.trigger, T))
          headCurve(v, T)
          again = true
        })
      }
      if (again) kick()
    }
    function kick() { if (!S.raf) { S.last = performance.now(); S.raf = requestAnimationFrame(tick) } }
    // the state a take rests in: entered, before any hover, press or exit
    function restT() { return Math.max(0, ...views.flatMap(v => v.schedule.segs.filter(s => s.trigger === 'enter').map(s => s.at + s.len))) }
    function hasExit() { return views.some(v => v.schedule.segs.some(s => s.trigger === 'exit')) }
    function stopSolo() { views.forEach(v => { v.solo = null }) }
    // The opening play is a courtesy: the moment the user points at something, it steps aside and
    // every take rests entered, so the pointer is never ignored while it runs.
    function endIntro() {
      if (!S.intro || !S.playing) return
      S.intro = false; S.playing = false; syncPlay()
      S.T = restT(); views.forEach(v => { v.hoverT = 0 }); apply()
    }
    function play() { S.intro = false; stopSolo(); if (S.T >= S.total) S.T = 0; S.playing = true; S.loopWait = 0; syncPlay(); kick() }
    // the entrance of one take, again; a take with no entrance answers the pointer as before
    function replay(v, again) {
      endIntro()
      if (S.playing || prefersReduced || (v.solo != null && !again)) return
      const enter = v.schedule.segs.filter(s => s.trigger === 'enter')
      // where hovering is the thing shown, the pointer tries the hover; the entrance replays from the button
      if (!enter.length || (!again && v.schedule.segs.some(s => s.trigger === 'hover' || s.trigger === 'press'))) return
      v.soloEnd = Math.max(...enter.map(s => s.at + s.len))
      v.solo = 0
      v.hoverT = 0
      applyView(v, 0)
      kick()
    }
    function pause() { S.playing = false; syncPlay() }
    function toggle() { S.playing ? pause() : play() }

    // ------------------------------------------------------------- the toolbar

    const fr = ctx.lang === 'fr'
    const playBtn = h('button', { class: 'btn small act', onclick: toggle, style: { minWidth: '112px' } })
    function syncPlay() { playBtn.textContent = ''; playBtn.append(S.playing ? (fr ? 'Pause' : 'Pause') : multi ? (fr ? 'Tout jouer' : 'Play all') : (fr ? 'Jouer' : 'Play'), ' ', h('kbd', null, 'space')) }
    syncPlay()
    const tog = (label, key, get, set) => {
      const b = h('button', { class: 'tog', 'aria-pressed': String(get()), onclick: () => { set(!get()); b.setAttribute('aria-pressed', String(get())) } }, label, h('span', { class: 'k' }, key))
      return b
    }
    const loopB = tog(fr ? 'Boucle' : 'Loop', 'l', () => S.loop, v => { S.loop = v; if (v && !S.playing) play() })
    // the one speed control a first-time viewer needs: slow it down to see it
    const slowB = tog(fr ? 'Ralenti' : 'Slow motion', 's', () => S.speed < 1, v => setSpeed(v ? 0.25 : 1))
    slowB.classList.add('simple-only')
    const onionB = tog(fr ? "Pelure d'oignon" : 'Onion skin', 'o', () => S.onion, v => { S.onion = v; views.forEach(buildGhosts); apply() })
    const reducedB = tog(fr ? 'Mouvement réduit' : 'Reduced motion', 'm', () => S.reduced, v => { S.reduced = v; fullRebuild() })
    const speedSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'speed' }, h('span', { class: 'name' }, fr ? 'vitesse' : 'speed'),
      SPEEDS.map(sp => h('button', { 'aria-pressed': String(sp === S.speed), onclick: () => setSpeed(sp) }, sp === 1 ? '1×' : sp === 0.5 ? '½×' : sp === 0.25 ? '¼×' : '⅒×')))
    function setSpeed(sp) { S.speed = sp; speedSeg.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(SPEEDS[i] === sp))); slowB.setAttribute('aria-pressed', String(sp < 1)) }
    onionB.classList.add('tech'); reducedB.classList.add('tech'); speedSeg.classList.add('tech')
    const flipB = multi && tog(fr ? 'Alterner sur place' : 'Swap in place', 'f', () => S.flip, v => setFlip(v))
    // the native append writes a false as text: the list is filtered first
    toolbar.append(...[playBtn, slowB, loopB, flipB, onionB, reducedB, speedSeg, h('span', { class: 'grow' }),
      multi && h('span', { class: 'hintline simple-only' }, fr ? 'pointe une prise pour la revoir' : 'point at a take to see it again'),
      h('span', { class: 'hintline tech' }, fr ? '← → une image à la pause' : '← → one frame when paused')].filter(Boolean))

    const flipBar = h('div', { class: 'flipbar', style: { display: 'none' } })
    function setFlip(on) {
      S.flip = on
      grid.classList.toggle('cols', !on)
      flipBar.style.display = on ? 'flex' : 'none'
      if (on) { const p = ctx.picked()[0]; const i = options.findIndex(o => o.id === p); S.flipAt = i >= 0 ? i : 0 }
      showFlip()
    }
    function showFlip() {
      views.forEach((v, i) => { v.el.style.display = !S.flip || i === S.flipAt ? '' : 'none' })
      // the take that comes up plays; while the clock runs, it lands on the same instant instead
      if (S.flip && views[S.flipAt]) replay(views[S.flipAt], true)
      flipBar.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === S.flipAt)))
      apply()
    }
    if (multi) {
      options.forEach((o, i) => flipBar.append(h('button', { class: 'tog', 'aria-pressed': 'false', onclick: () => { S.flipAt = i; showFlip() } }, String.fromCharCode(65 + i))))
      flipBar.append(h('span', { class: 'hintline', style: { marginLeft: '8px' } }, fr ? 'une prise à la fois : 1 2 3 ou ← →' : 'one take at a time: 1 2 3 or ← →'))
      el.insertBefore(flipBar, grid)
    }

    // ------------------------------------------------------------- start

    options.forEach((o, i) => { const v = makeView(o, i); views.push(v); grid.append(v.el) })
    // the stages need to be in the document before their elements can be measured
    requestAnimationFrame(() => {
      views.forEach(rebuild)
      totals()
      views.forEach(v => drawDope(v))
      apply()
      onPick(ctx.picked())
      // a confirmed sheet plays too: confirming locks the values, not the view
      if (prefersReduced) { S.T = restT(); apply() } else S.autoT = setTimeout(() => { play(); S.intro = true }, 450)
    })

    function onPick(ids) { views.forEach(v => v.el.classList.toggle('picked', ids.includes(v.o.id))) }

    function onKey(e) {
      if (e.key === ' ') { toggle(); return true }
      if (e.key === 'l') { loopB.click(); return true }
      if (e.key === 's') { slowB.click(); return true }
      if (e.key === 'o') { onionB.click(); return true }
      if (e.key === 'm') { reducedB.click(); return true }
      if (e.key === '[' || e.key === ']') { const i = SPEEDS.indexOf(S.speed); setSpeed(SPEEDS[clamp(i + (e.key === '[' ? 1 : -1), 0, SPEEDS.length - 1)]); return true }
      if (e.key === 'f' && multi) { flipB.click(); return true }
      if (S.flip && /^[1-8]$/.test(e.key) && options[Number(e.key) - 1]) { S.flipAt = Number(e.key) - 1; showFlip(); return false }
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && S.flip) { S.flipAt = (S.flipAt + (e.key === 'ArrowRight' ? 1 : options.length - 1)) % options.length; showFlip(); return true }
      if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !S.playing) { stopSolo(); S.T = clamp(S.T + (e.key === 'ArrowRight' ? 1 : -1) * (1000 / 60), 0, S.total); apply(); return true }
      return false
    }

    return {
      el, onKey, onPick,
      keys: [['space', fr ? 'jouer, pause' : 'play, pause'], ['s', fr ? 'ralenti' : 'slow motion'], ['← →', fr ? 'une image (à la pause)' : 'one frame (paused)'], ['[  ]', fr ? 'ralentir, accélérer' : 'slower, faster'], ['l', fr ? 'boucle' : 'loop'], ['o', fr ? "pelure d'oignon" : 'onion skin'], ['m', fr ? 'mouvement réduit' : 'reduced motion']].concat(multi ? [['f', fr ? 'feuilleter les prises' : 'flip between takes']] : []),
      destroy() {
        if (S.raf) cancelAnimationFrame(S.raf)
        S.raf = 0; S.playing = false
        clearTimeout(S.autoT)
        views.forEach(v => { clearTimeout(v.armed); clearTimeout(v.leaveT); v.solo = null })
      },
    }
  }
})()
