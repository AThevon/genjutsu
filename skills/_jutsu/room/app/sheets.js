/* The other sheets: a visual identity, a design system, directions, a choice, a comparison
   and the run's report. Agent-written mockups are shown in frames that run no script; the
   colours are measured here, not trusted: every contrast ratio on the page is computed. */
(function () {
  'use strict'
  const R = window.Room, E = window.Ease
  const { h, svg, sanitize, cssClean, clamp, round } = R

  // ----------------------------------------------------------------- colour

  // Any CSS colour the browser can parse, to sRGB through a canvas.
  const cv = document.createElement('canvas'); cv.width = cv.height = 1
  const cx = cv.getContext('2d', { willReadFrequently: true })
  function rgb(c) {
    cx.clearRect(0, 0, 1, 1)
    cx.fillStyle = '#000'; cx.fillStyle = c
    cx.fillRect(0, 0, 1, 1)
    const d = cx.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }
  function lum([r, g, b]) {
    const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  function ratio(a, b) {
    const x = lum(rgb(a)), y = lum(rgb(b))
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  }
  function grade(r, large) {
    if (r >= 7) return 'AAA'
    if (r >= 4.5) return large ? 'AAA' : 'AA'
    if (r >= 3) return large ? 'AA large' : 'fails body'
    return 'fails'
  }
  // the same grade, in words a non-developer reads at a glance
  function plain(r, fr) {
    if (r >= 7) return fr ? 'très lisible' : 'very easy to read'
    if (r >= 4.5) return fr ? 'lisible' : 'easy to read'
    if (r >= 3) return fr ? 'gros texte seulement' : 'large text only'
    return fr ? 'trop pâle pour du texte' : 'too faint for text'
  }
  function hex(c) { const [r, g, b] = rgb(c); return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}` }
  const TEXTISH = /text|ink|fg|foreground|body|heading|muted|label|on-|accent|link|primary/i
  const GROUNDISH = /bg|background|surface|paper|ground|base|canvas|page|card/i

  // ----------------------------------------------------------------- fonts

  const asked = new Set()
  function loadFace(f) {
    if (!f || !f.family || f.source !== 'google') return
    const key = `${f.family}:${f.weight || ''}`
    if (asked.has(key)) return
    asked.add(key)
    const w = [].concat(f.weights || f.weight || [400, 700]).map(Number).filter(Boolean).sort((a, b) => a - b)
    const href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.family).replace(/%20/g, '+')}:wght@${w.join(';')}&display=swap`
    document.head.append(h('link', { rel: 'stylesheet', href }))
  }
  function faceStack(f) {
    if (!f) return 'system-ui, sans-serif'
    return `"${f.family}", ${f.fallback || (/mono/i.test(f.family) ? 'ui-monospace, monospace' : 'system-ui, sans-serif')}`
  }
  // Is the face really drawing, or is the fallback standing in for it?
  async function rendered(f) {
    if (!f || !f.family) return true
    if (f.source === 'system') return true
    try {
      await document.fonts.load(`${f.weight || 400} 20px "${f.family}"`)
      return document.fonts.check(`${f.weight || 400} 20px "${f.family}"`) && [...document.fonts].some(ff => ff.family.replace(/"/g, '') === f.family && ff.status === 'loaded')
    } catch { return false }
  }

  // ----------------------------------------------------------------- frames

  // A mockup the agent wrote, at its own width, scaled to the box. No script runs in it.
  function frame(content, ctx, opts) {
    opts = opts || {}
    const box = h('div', { class: 'frame', style: opts.fill ? { position: 'absolute', inset: '0', border: '0' } : { aspectRatio: opts.aspect || '16 / 10' }, 'data-note': opts.note || 'mockup' })
    if (!content) return box
    if (content.image) { box.append(h('img', { src: ctx.fileURL(content.image), alt: content.alt || opts.note || '', loading: 'lazy' })); return box }
    if (content.video) { box.append(h('video', { src: ctx.fileURL(content.video), muted: true, loop: true, autoplay: true, playsinline: true })); return box }
    const widths = { desktop: content.width || 1280, mobile: 390 }
    let dev = 'desktop'
    const fonts = (opts.fonts || []).filter(f => f && f.source === 'google').map(f => {
      const w = [].concat(f.weights || f.weight || [400, 700]).map(Number).filter(Boolean).sort((a, b) => a - b).join(';')
      return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.family).replace(/%20/g, '+')}:wght@${w}&display=swap">`
    }).join('')
    const doc = `<!doctype html><html><head><meta charset="utf-8">${fonts}<style>html,body{margin:0}${cssClean(content.css)}</style></head><body>${sanitize(content.html)}</body></html>`
    const ifr = h('iframe', { sandbox: '', title: opts.note || 'mockup', loading: 'lazy', referrerpolicy: 'no-referrer' })
    ifr.srcdoc = doc
    box.append(ifr)
    const fit = () => {
      const w = box.clientWidth, H = box.clientHeight
      const dw = widths[dev], s = w / dw
      ifr.style.width = `${dw}px`
      ifr.style.height = `${H / s}px`
      ifr.style.transform = `scale(${s})`
      if (dev === 'mobile') { const mw = Math.min(w, 390 * Math.min(1, H / 844) * 1.6); ifr.style.left = `${(w - dw * s) / 2}px`; void mw }
      else ifr.style.left = '0'
    }
    if (opts.devices !== false) {
      const bar = h('div', { class: 'dev' })
      ;['desktop', 'mobile'].forEach(d => bar.append(h('button', { 'aria-pressed': String(d === dev), onclick: () => { dev = d; bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === d))); box.style.aspectRatio = d === 'mobile' ? '9 / 16' : opts.aspect || '16 / 10'; requestAnimationFrame(fit) } }, d)))
      box.append(bar)
    }
    new ResizeObserver(fit).observe(box)
    return box
  }

  function optionCard(s, o, i, ctx, body, extraHead) {
    const letter = String.fromCharCode(65 + i)
    const multi = (s.options || []).length > 1
    const head = h(multi ? 'button' : 'div', { class: 'option-head', onclick: multi ? () => ctx.pick(o.id) : undefined },
      h('span', { class: 'letter' }, letter, svg('svg', { viewBox: '0 0 46 46', 'aria-hidden': 'true' }, svg('path', { d: 'M23 3c11 0 20 8 20 19 0 12-9 21-21 21C10 43 3 34 3 23 3 12 12 4 25 4' }))),
      h('span', { class: 'nm' }, o.name || o.label, s.canon === o.id && h('span', { class: 'canon' }, ctx.lang === 'fr' ? 'le défaut de la catégorie' : "the category's default")),
      h('span', { class: 'pk' }, ctx.lang === 'fr' ? 'choisie' : 'picked'),
      (o.summary || o.thesis) && h('span', { class: 'sum' }, o.summary || o.thesis), extraHead)
    return h('section', { class: 'option', 'data-option': o.id }, head, h('div', { class: 'option-body' }, body))
  }
  function picker(el) {
    return ids => el.querySelectorAll('[data-option]').forEach(n => n.classList.toggle('picked', ids.includes(n.getAttribute('data-option'))))
  }

  // ----------------------------------------------------------------- identity

  R.kinds.identity = function (s, ctx) {
    const list = s.options || [Object.assign({ id: '_', name: s.title }, s)]
    const multi = !!s.options
    const fr = ctx.lang === 'fr'
    const el = h('div', { class: multi ? 'cards' : '' })

    list.forEach((o, i) => {
      const pre = multi ? `options.${o.id}.` : ''
      const ty = o.type || {}
      ;[ty.display, ty.body, ty.mono].forEach(loadFace)
      const pal = (o.palette || []).map((c, k) => ({ ...c, k, value: ctx.tunedValue(`${pre}palette[${k}].value`) || c.value }))
      const ground = pal.find(c => GROUNDISH.test(`${c.role || ''} ${c.name}`)) || pal.find(c => lum(rgb(c.value)) > 0.8) || { value: '#ffffff', name: 'white' }
      const swatches = h('div', { class: 'swatches' })
      const pairs = h('div', { class: 'pairs' })
      const drawPairs = () => {
        pairs.innerHTML = ''
        const grounds = pal.filter(c => GROUNDISH.test(`${c.role || ''} ${c.name}`))
        const inks = pal.filter(c => TEXTISH.test(`${c.role || ''} ${c.name}`) && !grounds.includes(c))
        const list2 = (o.pairs || []).length ? o.pairs.map(([a, b]) => [pal.find(c => c.name === a) || { name: a, value: a }, pal.find(c => c.name === b) || { name: b, value: b }])
          : inks.flatMap(f => (grounds.length ? grounds : [ground]).map(g => [f, g]))
        for (const [f, g] of list2.slice(0, 12)) {
          const r = ratio(f.value, g.value)
          pairs.append(h('div', { class: 'pair', style: { background: g.value, color: f.value }, 'data-note': `${f.name} on ${g.name}` },
            h('span', null, `${f.name} ${fr ? 'sur' : 'on'} ${g.name}`), h('span', { class: `aa${r < 4.5 ? ' low' : ''}`, style: { color: f.value } }, h('span', { class: 'word' }, plain(r, fr)), h('span', { class: 'tech' }, ` · ${round(r, 2)}:1 · ${grade(r)}`))))
        }
      }
      pal.forEach(c => {
        const r = ratio(c.value, ground.value)
        const input = !ctx.locked() && h('input', { type: 'color', value: hex(c.value), 'aria-label': `tune ${c.name}` })
        const chip = h('div', { class: 'chip-c', style: { background: c.value } }, input)
        const meta = h('div', { class: 'meta' }, h('b', null, c.name), c.role && h('span', { class: 'role' }, c.role), h('span', { class: 'tech' }, c.value),
          c !== ground && TEXTISH.test(`${c.role || ''} ${c.name}`) && !GROUNDISH.test(c.role || '') && h('span', { class: `ratio tech${r < 4.5 ? ' low' : ''}` }, `${round(r, 2)}:1 ${fr ? 'sur' : 'on'} ${ground.name}`))
        const sw = h('div', { class: `swatch${ctx.tunedValue(`${pre}palette[${c.k}].value`) ? ' tuned' : ''}`, 'data-note': `${multi ? `${o.name} · ` : ''}colour ${c.name}` }, chip, meta)
        if (input) input.addEventListener('input', () => {
          c.value = input.value
          chip.style.background = c.value
          meta.children[1].textContent = c.value
          sw.classList.add('tuned')
          ctx.tune(`${pre}palette[${c.k}].value`, `${multi ? `${o.name} · ` : ''}${c.name}`, (o.palette[c.k] || {}).value, c.value)
          drawPairs()
        })
        swatches.append(sw)
      })
      drawPairs()

      const spec = h('div', { class: 'specimen', 'data-note': `${multi ? `${o.name} · ` : ''}type`, style: { background: ground.value, color: (pal.find(c => /text|ink|fg/i.test(`${c.role || ''} ${c.name}`)) || {}).value || '#1d1d22' } })
      const faces = [['display', ty.display], ['body', ty.body], ['mono', ty.mono]].filter(([, f]) => f)
      faces.forEach(([role, f]) => {
        const line = h('div', { class: 'face' }, h('span', null, `${role} · ${f.family}${f.weight ? ` ${f.weight}` : ''}${f.source ? ` · ${f.source}` : ''}`))
        spec.append(line)
        rendered(f).then(ok => { if (!ok) line.append(h('span', { class: 'missing' }, fr ? 'non rendue dans cette session' : 'not rendered in this session')) })
      })
      const scale = (ty.scale || []).slice().sort((a, b) => b.size - a.size)
      const sample = ty.sample || o.name || 'The quick brown fox'
      scale.forEach(st => {
        const f = st.role === 'body' || st.size < 20 ? ty.body || ty.display : ty.display || ty.body
        spec.append(h('div', { class: 'step' }, h('span', { class: 'px' }, `${st.name || ''}`, h('span', { class: 'tech' }, ` ${st.size}px`)),
          h('span', { class: 'tx', style: { fontFamily: faceStack(f), fontSize: `${st.size}px`, fontWeight: String(st.weight || (f && f.weight) || 400), lineHeight: String(st.line || 1.15), letterSpacing: st.tracking || '' } }, st.text || sample)))
      })
      if (ty.body) spec.append(h('p', { class: 'para', style: { fontFamily: faceStack(ty.body), fontSize: '16px', fontWeight: String(ty.body.weight || 400) } }, ty.paragraph || (fr ? "Un paragraphe de texte courant, pour juger de la couleur d'un bloc, de l'interlignage et de la façon dont le corps se tient à côté du titre." : 'A paragraph of running text, to judge the colour of a block, the leading, and how the body holds up next to the display face.')))

      const extras = h('div', { class: 'sec' })
      if (o.radii || o.spacing || o.shadows) {
        const row = h('div', { style: { display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'end' } })
        ;(o.radii || []).forEach(r => row.append(h('div', { 'data-note': `radius ${r.name || r.value}` }, h('div', { class: 'radbox', style: { borderRadius: typeof r === 'object' ? r.value : r } }), h('div', { class: 'hintline', style: { fontSize: '11.5px' } }, typeof r === 'object' ? `${r.name} ${r.value}` : r))))
        ;(o.shadows || []).forEach(sh => row.append(h('div', null, h('div', { class: 'shadowbox', style: { boxShadow: typeof sh === 'object' ? sh.value : sh } }), h('div', { class: 'hintline', style: { fontSize: '11.5px' } }, typeof sh === 'object' ? sh.name : ''))))
        ;(o.spacing || []).forEach(sp => row.append(h('div', null, h('div', { class: 'spacebar', style: { width: `${typeof sp === 'object' ? parseFloat(sp.value) : sp}px` } }), h('div', { class: 'hintline', style: { fontSize: '11.5px' } }, typeof sp === 'object' ? `${sp.name} ${sp.value}` : sp))))
        extras.append(h('h2', null, fr ? 'formes et rythme' : 'shape and rhythm'), row)
      }

      const body = h('div', { style: { display: 'grid', gap: '16px' } },
        o.sample && h('div', null, h('div', { class: 'kicker', style: { marginBottom: '6px' } }, fr ? 'premier écran' : 'first screen'), frame(o.sample, ctx, { note: `${multi ? `${o.name} · ` : ''}first screen`, fonts: faces.map(([, f]) => f) })),
        h('div', null, h('div', { class: 'kicker', style: { marginBottom: '6px' } }, fr ? 'couleurs, clique pour retoucher' : 'colours, click one to tune it'), swatches),
        pairs.childNodes.length ? h('div', null, h('div', { class: 'kicker', style: { marginBottom: '6px' } }, fr ? 'contrastes mesurés' : 'measured contrast'), pairs) : null,
        faces.length || scale.length ? h('div', null, h('div', { class: 'kicker', style: { marginBottom: '6px' } }, fr ? 'typographie' : 'type'), spec) : null,
        extras.childNodes.length ? extras : null)
      el.append(multi ? optionCard(s, o, i, ctx, body) : h('div', { 'data-option': o.id }, body))
    })
    return { el, onPick: picker(el) }
  }

  // ----------------------------------------------------------------- system

  R.kinds.system = function (s, ctx) {
    const fr = ctx.lang === 'fr'
    const tk = s.tokens || {}
    const el = h('div', { class: 'tokens' })
    const themes = s.themes && Object.keys(s.themes).length ? s.themes : { '': {} }
    const varsCSS = vars => Object.entries(vars || {}).map(([k, v]) => R.cssVar(k, v)).filter(Boolean).join(';')
    const ground = (tk.color || []).find(c => GROUNDISH.test(`${c.role || ''} ${c.name}`))

    if (tk.color) {
      const sw = h('div', { class: 'swatches' })
      tk.color.forEach(c => {
        const r = ground ? ratio(c.value, ground.value) : null
        sw.append(h('div', { class: 'swatch', 'data-note': `token ${c.name}` }, h('div', { class: 'chip-c', style: { background: c.value } }),
          h('div', { class: 'meta' }, h('b', null, c.name), c.role && h('span', { class: 'role' }, c.role), h('span', { class: 'tech' }, c.value),
            r && c !== ground && TEXTISH.test(`${c.role || ''} ${c.name}`) && !GROUNDISH.test(c.role || '') && [
              h('span', { class: `ratio word${r < 4.5 ? ' low' : ''}` }, plain(r, fr)),
              h('span', { class: `ratio tech${r < 4.5 ? ' low' : ''}` }, `${round(r, 2)}:1 ${fr ? 'sur' : 'on'} ${ground.name}`)])))
      })
      el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, fr ? 'couleur' : 'colour'), sw))
    }
    if (tk.type) {
      el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, fr ? 'échelle typographique' : 'type scale'),
        tk.type.map(t => {
          loadFace(t.family ? { family: t.family, source: t.source, weight: t.weight } : null)
          return h('div', { class: 'trow', 'data-note': `type ${t.name}` }, h('span', { class: 'nm' }, t.name),
            h('span', { style: { fontFamily: t.family ? `"${t.family}", ${t.fallback || 'system-ui, sans-serif'}` : '', fontSize: `${t.size}px`, fontWeight: String(t.weight || 400), lineHeight: String(t.line || 1.2), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, t.text || s.sample || 'Every token, in place'),
            h('span', { class: 'val' }, `${t.size}/${t.line || ''} ${t.weight || ''}`))
        })))
    }
    if (tk.space) el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, fr ? 'espacements' : 'space'),
      tk.space.map(x => h('div', { class: 'trow' }, h('span', { class: 'nm' }, x.name), h('span', null, h('div', { class: 'spacebar', style: { width: `${parseFloat(x.value)}px` } })), h('span', { class: 'val' }, x.value)))))
    if (tk.radius) el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, fr ? 'arrondis' : 'radius'),
      tk.radius.map(x => h('div', { class: 'trow' }, h('span', { class: 'nm' }, x.name), h('span', null, h('div', { class: 'radbox', style: { borderRadius: x.value } })), h('span', { class: 'val' }, x.value)))))
    if (tk.shadow) el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, fr ? 'ombres' : 'shadow'),
      tk.shadow.map(x => h('div', { class: 'trow' }, h('span', { class: 'nm' }, x.name), h('span', null, h('div', { class: 'shadowbox', style: { boxShadow: x.value } })), h('span', { class: 'val', style: { fontSize: '10px' } }, x.value)))))
    if (tk.motion) {
      const rows = tk.motion.map(m => {
        const ez = E.parse(m.easing || 'linear', m.duration)
        const dot = h('i')
        const row = h('div', { class: 'trow', 'data-note': `motion ${m.name}` }, h('span', { class: 'nm' }, m.name), h('div', { class: 'motok' }, dot), h('span', { class: 'val' }, `${m.duration || ez.duration}ms`))
        let a = null
        const play = () => { if (a) a.cancel(); a = dot.animate([{ left: '0%' }, { left: 'calc(100% - 12px)' }], { duration: m.duration || ez.duration || 300, easing: ez.css, fill: 'both' }) }
        row.addEventListener('pointerenter', play)
        row.title = `${m.easing}`
        return { row, play }
      })
      el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, fr ? 'mouvement, survole pour jouer' : 'motion, hover to play'), rows.map(r => r.row)))
      setTimeout(() => rows.forEach((r, i) => setTimeout(r.play, i * 120)), 400)
    }
    if (s.components && s.components.length) {
      const pairs = h('div', { class: 'themepair' })
      Object.entries(themes).forEach(([name, vars]) => {
        const col = h('div', { class: 'states' }, name && h('div', { class: 'kicker' }, name))
        s.components.forEach(c => {
          const states = c.states && c.states.length ? c.states : ['default']
          const bgOf = (vars && (vars['--bg'] || vars['--background'] || vars['--surface'])) || ''
          const cells = h('div', { class: 'cells', style: { background: bgOf } })
          states.forEach(stn => {
            const host = h('div', { class: 'host' })
            const root = host.attachShadow({ mode: 'open' })
            R.fillShadow(root, `:host{all:initial;${varsCSS(s.themes ? vars : {})};display:block;font:500 14px/1.4 system-ui,sans-serif}${cssClean(s.css)}${cssClean(c.css)}`, c.html, 'room-cell', { 'data-state': stn })
            const first = root.querySelector('.room-cell > *')
            if (first) {
              first.setAttribute('data-state', stn)
              if (stn === 'disabled') first.setAttribute('aria-disabled', 'true')
            }
            const bg = (vars && (vars['--bg'] || vars['--background'] || vars['--surface'])) || ''
            cells.append(h('div', { class: 'cell', style: { background: bg }, 'data-note': `${c.name} · ${stn}${name ? ` · ${name}` : ''}` }, h('span', { class: 'sn' }, stn), host))
          })
          col.append(h('div', { class: 'comp' }, h('h3', null, c.name, c.note && h('span', { class: 'muted', style: { fontSize: '12px' } }, c.note)), cells))
        })
        pairs.append(col)
      })
      el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, fr ? 'composants, état par état' : 'components, state by state'), pairs))
    }
    return { el }
  }

  // ----------------------------------------------------------------- directions

  R.kinds.directions = function (s, ctx) {
    const fr = ctx.lang === 'fr'
    const el = h('div', { class: 'cards' })
    s.options.forEach((o, i) => {
      const pal = (o.palette || []).map(c => (typeof c === 'object' ? c.value : c))
      const line = (k, v) => v && h('div', null, h('span', { class: 'k' }, k), v)
      const view = o.viewport ? frame(o.viewport, ctx, { note: `${o.name} · first viewport`, aspect: '16 / 10', fonts: o.fonts }) : o.image ? frame({ image: o.image }, ctx, { note: o.name }) : null
      const larger = view && h('button', { class: 'larger', onclick: e => { e.stopPropagation(); R.overlay(h('div', { class: 'panel large' }, h('h2', null, o.name), frame(o.viewport || { image: o.image }, ctx, { note: o.name, aspect: '16 / 10', fonts: o.fonts }))) } }, fr ? 'agrandir' : 'larger')
      const body = h('div', { class: 'dir' }, larger && h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginBottom: '6px' } }, larger), view,
        h('div', { class: 'lines' },
          line(fr ? 'monde' : 'world', o.world), line(fr ? 'histoire' : 'story', o.story),
          pal.length ? h('div', null, h('span', { class: 'k' }, fr ? 'palette' : 'palette'), h('div', { class: 'chips' }, pal.map(c => h('i', { style: { background: c }, title: c })))) : null,
          line('type', o.type), line(fr ? 'mouvement' : 'motion', o.motion), line(fr ? 'motifs permis' : 'allowed patterns', o.allowed),
          o.details && h('details', null, h('summary', { class: 'hintline', style: { cursor: 'pointer' } }, fr ? 'détails' : 'details'), h('p', { style: { marginTop: '6px', fontSize: '13.5px' } }, o.details))))
      el.append(optionCard(s, o, i, ctx, body))
    })
    return { el, onPick: picker(el) }
  }

  // ----------------------------------------------------------------- choice

  R.kinds.choice = function (s, ctx) {
    const fr = ctx.lang === 'fr'
    const el = h('div', { class: 'choices', role: s.multi ? 'group' : 'radiogroup', 'aria-label': s.question })
    s.options.forEach((o, i) => {
      const b = h('button', { class: `choiceopt${s.multi ? '' : ' radio'}`, role: s.multi ? 'checkbox' : 'radio', 'aria-checked': 'false', 'data-option': o.id, 'data-note': o.label, onclick: () => ctx.pick(o.id, !!s.multi) },
        h('span', { class: 'mk' }), h('span', { class: 'lb' }, h('span', { class: 'mono muted', style: { fontSize: '11px', marginRight: '8px' } }, String(i + 1)), o.label),
        o.recommended ? h('span', { class: 'rec' }, fr ? 'recommandée' : 'recommended') : h('span'),
        o.detail && h('span', { class: 'dt' }, o.detail),
        o.visual && h('span', { class: 'vis' }, frame(o.visual, ctx, { note: o.label, aspect: '16 / 9', devices: false })))
      el.append(b)
    })
    // The last option is the user's own: none of the above, in their words. Typing picks it.
    if (s.other !== false) {
      const field = h('input', { class: 'field', type: 'text', maxlength: '4000', disabled: ctx.locked(), placeholder: fr ? 'Décris ce que tu veux' : 'Say what you want instead', 'aria-label': fr ? 'Autre chose' : 'Something else' })
      field.value = ctx.other()
      const pickIt = () => { if (!ctx.picked().includes('_other')) ctx.pick('_other', !!s.multi) }
      field.addEventListener('input', () => { if (field.value.trim()) pickIt(); ctx.other(field.value) })
      field.addEventListener('focus', () => { if (field.value.trim()) pickIt() })
      field.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ctx.confirm() } else if (e.key === 'Escape') field.blur() })
      const row = h('div', { class: `choiceopt other${s.multi ? '' : ' radio'}`, role: s.multi ? 'checkbox' : 'radio', tabindex: '-1', 'aria-checked': 'false', 'data-option': '_other', 'data-note': 'something else',
        onclick: e => { if (e.target !== field) { pickIt(); field.focus() } } },
        h('span', { class: 'mk' }), h('span', { class: 'lb' }, h('span', { class: 'mono muted', style: { fontSize: '11px', marginRight: '8px' } }, String(s.options.length + 1)), fr ? 'Autre chose' : 'Something else'),
        h('span'), h('span', { class: 'dt' }, fr ? 'Aucune ne convient : dis-le avec tes mots.' : 'None of these fits: say it in your own words.'),
        h('span', { class: 'vis' }, field))
      el.append(row)
    }
    const onPick = ids => el.querySelectorAll('[data-option]').forEach(n => n.setAttribute('aria-checked', String(ids.includes(n.getAttribute('data-option')))))
    return { el, onPick }
  }

  // ----------------------------------------------------------------- compare

  R.kinds.compare = function (s, ctx) {
    const fr = ctx.lang === 'fr'
    const el = h('div', { style: { display: 'grid', gap: '26px' } })
    const layer = (x, note) => {
      if (x.image) return h('img', { src: ctx.fileURL(x.image), alt: note })
      if (x.video) return h('video', { src: ctx.fileURL(x.video), muted: true, loop: true, autoplay: true, playsinline: true })
      return frame(x, ctx, { note, devices: false, fill: true })
    }
    s.pairs.forEach((p, i) => {
      const bl = p.beforeLabel || (fr ? 'avant' : 'before'), al = p.afterLabel || (fr ? 'après' : 'after')
      const wipe = h('div', { class: 'wipe', style: { '--ar': p.aspect || '16 / 10' }, 'data-note': `${p.label || `pair ${i + 1}`}` },
        h('div', { class: 'layer before' }, layer(p.before, bl)), h('div', { class: 'layer after' }, layer(p.after, al)),
        h('div', { class: 'line', role: 'slider', tabindex: '0', 'aria-label': 'before and after', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '50' }),
        h('span', { class: 'tagl' }, bl), h('span', { class: 'tagr' }, al))
      const set = x => { wipe.style.setProperty('--x', `${x}%`); wipe.querySelector('.line').setAttribute('aria-valuenow', String(Math.round(x))) }
      wipe.addEventListener('pointerdown', e => {
        if (R.noting) return
        wipe.setPointerCapture(e.pointerId)
        const mv = ev => { const r = wipe.getBoundingClientRect(); set(clamp(((ev.clientX - r.left) / r.width) * 100, 0, 100)) }
        mv(e)
        const up = () => { wipe.removeEventListener('pointermove', mv); wipe.removeEventListener('pointerup', up) }
        wipe.addEventListener('pointermove', mv); wipe.addEventListener('pointerup', up)
      })
      wipe.querySelector('.line').addEventListener('keydown', e => {
        const now = Number(wipe.querySelector('.line').getAttribute('aria-valuenow'))
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); set(clamp(now + (e.key === 'ArrowLeft' ? -5 : 5), 0, 100)) }
      })
      el.append(h('section', null, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, p.label || `${fr ? 'paire' : 'pair'} ${i + 1}`), wipe, p.note && h('p', { class: 'muted', style: { fontSize: '13.5px', marginTop: '6px' } }, p.note)))
    })
    return { el }
  }

  // ----------------------------------------------------------------- report

  R.kinds.report = function (s, ctx) {
    const MARK = { pass: '✓', fail: '✗', warn: '!', unverified: '?', info: '·' }
    const el = h('div', { class: 'rep' },
      s.verdict && h('p', { class: 'verdict' }, s.verdict),
      s.sections.map(sec => h('section', { 'data-note': sec.title }, h('h2', { class: 'kicker', style: { marginBottom: '8px' } }, sec.title),
        h('ul', null, sec.items.map(it => {
          if (typeof it === 'string') return h('li', null, h('span', { class: 'mk info' }, '·'), h('span', null, it))
          return h('li', null, h('span', { class: `mk ${it.status || 'info'}`, title: it.status || '' }, MARK[it.status] || '·'), h('span', null, it.label),
            it.detail && h('span', { class: 'dt' }, it.detail), it.file && h('span', { class: 'loc' }, `${it.file}${it.line ? `:${it.line}` : ''}`))
        })))),
      s.links && s.links.length ? h('div', { class: 'links' }, s.links.map(l => h('a', { class: 'btn small', href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.label))) : null)
    void ctx
    return { el }
  }
})()
