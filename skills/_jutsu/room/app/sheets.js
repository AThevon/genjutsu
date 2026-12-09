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
    if (!opts.fill) {
      // only its round button opens the visual full screen: a click anywhere else on the card picks it
      box.classList.add('zoomable')
      box.append(h('button', { class: 'zoom', 'aria-label': R.t('viewOpen'), title: R.t('viewOpen'), onpointerdown: e => e.stopPropagation(),
        onclick: e => { e.stopPropagation(); e.preventDefault(); if (!R.noting) view(box) } }, expandIcon()))
    }
    if (content.image) { box.append(h('img', { src: ctx.fileURL(content.image), alt: content.alt || opts.note || '', loading: 'lazy' })); return box }
    if (content.video) { box.append(h('video', { src: ctx.fileURL(content.video), muted: true, loop: true, autoplay: true, playsinline: true })); return box }
    const widths = { desktop: content.width || 1280, mobile: 390 }
    let dev = 'desktop'
    // the whole page, when the agent gave its height: the card shows its top, full screen shows it all
    const page = Number(content.height)
    if (page >= 200 && page <= 8000) { box.dataset.pageW = String(widths.desktop); box.dataset.pageH = String(Math.round(page)) }
    const fonts = (opts.fonts || []).filter(f => f && f.source === 'google').map(f => {
      const w = [].concat(f.weights || f.weight || [400, 700]).map(Number).filter(Boolean).sort((a, b) => a - b).join(';')
      // display=block: the fallback never draws, so the layout never jumps when the face arrives
      return `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(f.family).replace(/%20/g, '+')}:wght@${w}&display=block">`
    }).join('')
    const doc = `<!doctype html><html><head><meta charset="utf-8">${fonts}<style>html,body{margin:0}${cssClean(content.css)}</style></head><body>${sanitize(content.html)}</body></html>`
    const ifr = h('iframe', { sandbox: '', title: opts.note || 'mockup', loading: 'lazy', referrerpolicy: 'no-referrer' })
    ifr.srcdoc = doc
    box.append(ifr)
    const fit = () => {
      const w = box.clientWidth, H = box.clientHeight
      const dw = widths[dev]
      // mobile: a whole phone screen (390 by 844) stood in the same box, centred, never blown up
      const s = dev === 'mobile' ? Math.min(w / dw, H / 844, 1) : w / dw
      ifr.style.width = `${dw}px`
      ifr.style.height = `${(dev === 'mobile' ? Math.min(844, H / s) : H / s)}px`
      ifr.style.transform = `scale(${s})`
      ifr.style.left = dev === 'mobile' ? `${(w - dw * s) / 2}px` : '0'
      ifr.style.top = dev === 'mobile' ? `${Math.max(0, (H - 844 * s) / 2)}px` : '0'
      box.classList.toggle('phone', dev === 'mobile')
    }
    if (opts.devices !== false) {
      const bar = h('div', { class: 'dev' })
      ;['desktop', 'mobile'].forEach(d => bar.append(h('button', { 'aria-pressed': String(d === dev), onclick: () => { dev = d; bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === d))); requestAnimationFrame(fit) } }, d)))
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
      h('span', { class: 'nm' }, o.kicker && h('span', { class: 'kick' }, o.kicker), o.name || o.label, s.canon === o.id && h('span', { class: 'canon' }, ctx.lang === 'fr' ? 'le défaut de la catégorie' : "the category's default")),
      h('span', { class: 'pk' }, ctx.lang === 'fr' ? 'choisie' : 'picked'),
      (o.summary || o.thesis) && h('span', { class: 'sum' }, o.summary || o.thesis), extraHead)
    return h('section', { class: `option${o.quiet ? ' quiet' : ''}`, 'data-option': o.id }, head, h('div', { class: 'option-body' }, body))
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

  // The motion line in a few words: its first sentence, without the values in brackets. The
  // whole line stays one click away, and in Technical details.
  function gist(t) {
    let s = String(t || '').trim()
    for (let prev = ''; prev !== s;) { prev = s; s = s.replace(/\s*\([^()]*\)/g, '') }
    const m = s.match(/^[\s\S]*?[.!?](?=\s|$)/)
    s = (m ? m[0] : s).replace(/^\s*signature\s*:\s*/i, '').trim()
    if (s.length > 170) s = `${s.slice(0, 168).replace(/[\s,;:]+\S*$/, '')}…`
    return s.charAt(0).toUpperCase() + s.slice(1)
  }

  // The decision, laid out: the directions still in play side by side in full, the ones set
  // aside in a compact row under them, the category's standard as a quiet way out at the end.
  R.kinds.directions = function (s, ctx) {
    const fr = ctx.lang === 'fr'
    const el = h('div', { class: 'dirs' })
    const lead = [], aside = [], out = []
    s.options.forEach((o, i) => (s.canon === o.id && o.quiet ? out : o.quiet ? aside : lead).push([o, i]))
    if (!lead.length) lead.push(...aside.splice(0, Math.min(2, aside.length)))
    const pick = o => ctx.pick(o.id)
    const pal = o => (o.palette || []).map(c => (typeof c === 'object' ? c.value : c))
    const letterOf = i => String.fromCharCode(65 + i)

    const leadEl = h('div', { class: `dirs-lead${lead.length === 1 ? ' one' : ''}` })
    for (const [o, i] of lead) {
      const view = o.viewport ? frame(o.viewport, ctx, { note: `${o.name} · ${fr ? 'premier écran' : 'first viewport'}`, aspect: o.viewport.aspect || '16 / 10', fonts: o.fonts })
        : o.image ? frame({ image: o.image }, ctx, { note: o.name }) : null
      const insp = (o.inspiration || []).length ? h('div', { class: 'insp' }, o.inspiration.map(x => h('figure', { 'data-insp': '' },
        frame({ image: x.image }, ctx, { note: `${o.name} · inspiration`, aspect: '4 / 3', devices: false }),
        h('figcaption', null, 'inspiration', x.label ? ` · ${x.label}` : '')))) : null
      if (insp) insp.querySelectorAll('img').forEach(img => img.addEventListener('error', () => { const f = img.closest('[data-insp]'); if (f) f.remove() }, { once: true }))
      const p = pal(o)
      const row = (k, v, cls) => v && h('div', { class: cls || '' }, h('span', { class: 'k' }, k), v)
      const short = o.motion ? gist(o.motion) : ''
      // everything else, folded: the user decides on the screen, the world, the palette and the motion
      const more = [
        o.motion && short !== o.motion ? row(fr ? 'mouvement, en entier' : 'motion, in full', o.motion) : null,
        row('type', o.type), row(fr ? 'histoire' : 'story', o.story), row(fr ? 'motifs permis' : 'allowed patterns', o.allowed),
        ...(o.facts || []).map(f => row(f.label, f.text)),
        o.details ? h('p', null, o.details) : null,
      ].filter(Boolean)
      const body = h('div', { class: 'dir' }, view, insp,
        h('div', { class: 'lines' },
          row(fr ? 'monde' : 'world', o.world),
          p.length ? h('div', null, h('span', { class: 'k' }, 'palette'), h('div', { class: 'dots' }, p.map(c => h('span', { class: 'dot', title: c }, h('i', { style: { background: c } }), h('span', { class: 'tech' }, hex(c)))))) : null,
          row(fr ? 'mouvement' : 'motion', short)),
        h('button', { class: 'btn pickbtn', onclick: e => { e.stopPropagation(); pick(o) } },
          h('span', { class: 'to' }, fr ? `Choisir ${letterOf(i)}` : `Pick ${letterOf(i)}`), h('span', { class: 'is' }, fr ? `${letterOf(i)} choisie` : `${letterOf(i)} picked`)),
        more.length ? h('details', { class: 'more' }, h('summary', null, fr ? `Détails (${more.length})` : `Details (${more.length})`), h('div', { class: 'lines' }, more)) : null)
      leadEl.append(optionCard(s, o, i, ctx, body))
    }
    el.append(leadEl)

    // set aside: a thumbnail, the name and what it leaves to the others, still pickable
    if (aside.length) {
      const grid = h('div', { class: 'dirs-aside' })
      for (const [o, i] of aside) {
        const img = (o.inspiration || [])[0]
        const thumb = img ? h('img', { src: ctx.fileURL(img.image), alt: '', loading: 'lazy', onerror: e => e.target.remove() })
          : pal(o).length ? h('span', { class: 'band' }, pal(o).map(c => h('i', { style: { background: c } }))) : null
        grid.append(h('section', { class: 'option mini', 'data-option': o.id },
          h('button', { class: 'option-head', onclick: () => pick(o) },
            h('span', { class: 'thumb' }, thumb),
            h('span', { class: 'letter' }, letterOf(i), svg('svg', { viewBox: '0 0 46 46', 'aria-hidden': 'true' }, svg('path', { d: 'M23 3c11 0 20 8 20 19 0 12-9 21-21 21C10 43 3 34 3 23 3 12 12 4 25 4' }))),
            h('span', { class: 'nm' }, o.name), h('span', { class: 'pk' }, fr ? 'choisie' : 'picked'),
            h('span', { class: 'sum' }, o.kept ? h('span', null, h('b', null, fr ? 'Ce qui en reste : ' : 'What it leaves: '), o.kept) : o.thesis))))
      }
      el.append(h('section', { class: 'dirs-others' }, h('h2', { class: 'kicker' }, fr ? `Écartées (${aside.length}) : on peut encore en prendre une` : `Set aside (${aside.length}): still yours to take`), grid))
    }

    // the category's standard: the way out, never a contender on the same footing
    for (const [o, i] of out) {
      el.append(h('section', { class: 'option exit', 'data-option': o.id },
        h('button', { class: 'option-head', onclick: () => pick(o) },
          h('span', { class: 'letter' }, letterOf(i), svg('svg', { viewBox: '0 0 46 46', 'aria-hidden': 'true' }, svg('path', { d: 'M23 3c11 0 20 8 20 19 0 12-9 21-21 21C10 43 3 34 3 23 3 12 12 4 25 4' }))),
          h('span', { class: 'nm' }, h('span', { class: 'kick' }, fr ? 'ou, en sortie' : 'or, as a way out'), o.name, h('span', { class: 'canon' }, fr ? 'le défaut de la catégorie' : "the category's default")),
          h('span', { class: 'pk' }, fr ? 'choisie' : 'picked'),
          h('span', { class: 'sum' }, o.thesis, o.risk ? h('span', { class: 'risk' }, fr ? ` Le prix : ${o.risk}` : ` The cost: ${o.risk}`) : null))))
    }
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
        o.visual && h('span', { class: 'vis' }, frame(o.visual, ctx, { note: o.label, aspect: o.visual.aspect || '16 / 9', devices: false })))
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
        h('span'), h('span', { class: 'vis' }, field))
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
      wipe.append(h('button', { class: 'zoom', 'aria-label': R.t('viewOpen'), title: R.t('viewOpen'), onpointerdown: e => e.stopPropagation(), onclick: e => { e.stopPropagation(); view(wipe) } }, expandIcon()))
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

  // ----------------------------------------------------------------- the viewer

  // A visual seen full screen. It grows out of where it sits on the sheet and goes back there;
  // it zooms around the pointer (wheel, pinch, double click or tap, + and -), pans by dragging,
  // never leaves the screen, and steps through the sheet's other visuals with the arrows. When
  // the visual belongs to an option, it can be picked from here.
  const expandIcon = () => svg('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, svg('path', { d: 'M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9' }))
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const V = { el: null }

  function visuals() {
    const sheet = document.querySelector('main .sheet')
    return sheet ? [...sheet.querySelectorAll('.frame.zoomable, .wipe')].filter(n => n.querySelector('img, video, iframe')) : []
  }
  function labelOf(src) {
    const card = src.closest('[data-option]')
    const nm = card && (card.querySelector('.option-head .nm') || card.querySelector('.lb'))
    const name = nm ? [...nm.childNodes].filter(n => n.nodeType === 3 || (n.classList && !n.classList.contains('mono') && !n.classList.contains('canon'))).map(n => n.textContent).join('').trim() : ''
    return { option: card ? card.getAttribute('data-option') : null, title: name || src.getAttribute('data-note') || '' }
  }
  const px = v => parseFloat(v) || 0

  // A fresh copy of the visual at its own size: the image's pixels, the mockup's design width.
  async function copyOf(src) {
    if (src.classList.contains('wipe')) {
      const ar = (src.style.getPropertyValue('--ar') || '16 / 10').split('/').map(Number)
      const ratio = ar[0] && ar[1] ? ar[0] / ar[1] : 1.6
      const ifr = src.querySelector('iframe'), img = src.querySelector('img'), vid = src.querySelector('video')
      const w = (ifr && px(ifr.style.width)) || (img && img.naturalWidth) || (vid && vid.videoWidth) || 1280
      const hh = Math.round(w / ratio)
      const node = src.cloneNode(true)
      node.querySelectorAll('.zoom').forEach(b => b.remove())
      node.removeAttribute('data-note')
      node.style.width = `${w}px`; node.style.height = `${hh}px`
      node.querySelectorAll('iframe').forEach(f => Object.assign(f.style, { width: `${w}px`, height: `${hh}px`, transform: 'none', left: '0' }))
      node.querySelectorAll('video').forEach(v => { v.muted = true; v.play && v.play().catch(() => {}) })
      // the line still wipes; anywhere else, the drag pans
      const line = node.querySelector('.line')
      line.addEventListener('pointerdown', e => {
        e.stopPropagation(); e.preventDefault()
        try { line.setPointerCapture(e.pointerId) } catch {}
        const mv = ev => { const r = node.getBoundingClientRect(); const x = clamp(((ev.clientX - r.left) / r.width) * 100, 0, 100); node.style.setProperty('--x', `${x}%`); src.style.setProperty('--x', `${x}%`) }
        const up = () => { line.removeEventListener('pointermove', mv); line.removeEventListener('pointerup', up); line.removeEventListener('pointercancel', up) }
        line.addEventListener('pointermove', mv); line.addEventListener('pointerup', up); line.addEventListener('pointercancel', up)
      })
      return { node, w, h: hh, kind: 'wipe' }
    }
    const img = src.querySelector(':scope > img'), vid = src.querySelector(':scope > video'), ifr = src.querySelector(':scope > iframe')
    if (img) {
      if (!img.complete) await new Promise(r => { img.addEventListener('load', r, { once: true }); img.addEventListener('error', r, { once: true }) })
      const w = img.naturalWidth || src.clientWidth, hh = img.naturalHeight || src.clientHeight
      return { node: h('img', { src: img.currentSrc || img.src, alt: img.alt, draggable: 'false' }), w, h: hh, kind: 'image' }
    }
    if (vid) {
      const w = vid.videoWidth || 1280, hh = vid.videoHeight || 720
      return { node: h('video', { src: vid.currentSrc || vid.src, muted: true, loop: true, autoplay: true, playsinline: true }), w, h: hh, kind: 'video' }
    }
    const w = px(ifr.style.width) || 1280
    const hh = (src.dataset.pageH && Number(src.dataset.pageW) === w ? Math.max(Number(src.dataset.pageH), px(ifr.style.height)) : 0) || px(ifr.style.height) || Math.round(w / 1.6)
    const f = h('iframe', { sandbox: '', referrerpolicy: 'no-referrer', title: ifr.title || 'mockup', tabindex: '-1' })
    f.srcdoc = ifr.srcdoc
    Object.assign(f.style, { width: `${w}px`, height: `${hh}px` })
    return { node: f, w, h: hh, kind: 'mockup' }
  }

  async function view(src) {
    if (V.el) return
    const list = visuals()
    let at = Math.max(0, list.indexOf(src))
    const back = document.activeElement
    const st = { s: 1, x: 0, y: 0, fit: 1, min: 1, max: 4, w: 1, h: 1, src }
    const content = h('div', { class: 'vcontent' })
    const stage = h('div', { class: 'vstage' }, content)
    const title = h('span', { class: 'vtitle' }), count = h('span', { class: 'vcount' })
    const pct = h('button', { class: 'vbtn pct', 'aria-label': R.t('viewFit'), title: R.t('viewFit'), onclick: () => to(st.fit, null, true) })
    const pickB = h('button', { class: 'vbtn pick', onclick: () => { const o = labelOf(st.src).option; if (o) { R.pickNow(o); syncPick() } } })
    const closeB = h('button', { class: 'vbtn', 'aria-label': R.t('close'), title: R.t('close'), onclick: () => close() }, '×')
    const prev = h('button', { class: 'vnav vprev', 'aria-label': R.t('viewPrev'), onclick: () => step(-1) }, '‹')
    const next = h('button', { class: 'vnav vnext', 'aria-label': R.t('viewNext'), onclick: () => step(1) }, '›')
    const top = h('header', { class: 'vtop' }, title, count, h('span', { class: 'sp' }),
      h('button', { class: 'vbtn', 'aria-label': R.t('viewOut'), title: R.t('viewOut'), onclick: () => zoomBy(1 / 1.5) }, '−'), pct,
      h('button', { class: 'vbtn', 'aria-label': R.t('viewIn'), title: R.t('viewIn'), onclick: () => zoomBy(1.5) }, '+'), pickB, closeB)
    const el = h('div', { class: 'viewer', role: 'dialog', 'aria-modal': 'true' }, stage, top, list.length > 1 && prev, list.length > 1 && next)
    V.el = el
    V.close = () => close()
    const oldOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'

    // ---- geometry
    const area = () => { const vw = innerWidth, vh = innerHeight, small = vw < 640; const pad = small ? 8 : 28, topH = small ? 104 : 64; return { x: pad, y: topH, w: vw - pad * 2, h: vh - topH - pad, vw, vh } }
    function bounds() {
      const a = area(), sw = st.w * st.s, sh = st.h * st.s
      st.x = sw <= a.w ? a.x + (a.w - sw) / 2 : clamp(st.x, a.vw - sw - a.x, a.x)
      st.y = sh <= a.h ? a.y + (a.h - sh) / 2 : clamp(st.y, a.vh - sh - a.x, a.y)
    }
    function apply() {
      content.style.transform = `translate(${st.x}px, ${st.y}px) scale(${st.s})`
      content.style.setProperty('--inv', String(1 / st.s))
      pct.textContent = `${Math.round(st.s * 100)}%`
      stage.classList.toggle('zoomed', st.s > st.fit * 1.01)
    }
    function measure() {
      const a = area()
      st.fit = Math.min(a.w / st.w, a.h / st.h, st.kind === 'image' ? 2 : 4)
      st.min = st.fit
      st.max = Math.max(st.fit * 6, 3)
    }
    let animT = 0
    function animate(on) {
      clearTimeout(animT)
      content.classList.toggle('anim', on && !reduced())
      if (on) animT = setTimeout(() => content.classList.remove('anim'), 320)
    }
    function to(s, at, smooth) {
      const a = area(), cx = at ? at[0] : a.x + a.w / 2, cy = at ? at[1] : a.y + a.h / 2
      const ns = clamp(s, st.min, st.max)
      st.x = cx - (cx - st.x) * (ns / st.s); st.y = cy - (cy - st.y) * (ns / st.s); st.s = ns
      bounds(); animate(!!smooth); apply()
    }
    const zoomBy = (k, at) => to(st.s * k, at, true)

    // ---- what is shown
    function syncPick() {
      const o = labelOf(st.src).option
      const can = !!o && R.canPick(o)
      pickB.hidden = !can
      if (!can) return
      const on = R.pickedNow().includes(o)
      pickB.setAttribute('aria-pressed', String(on))
      pickB.textContent = on ? R.t('viewPicked') : R.t('viewPick')
    }
    let token = 0
    async function show(i, from) {
      const my = ++token
      at = i; st.src = list[i]
      const c = await copyOf(st.src)
      if (my !== token || !V.el) return
      Object.assign(st, { w: c.w, h: c.h, kind: c.kind })
      content.innerHTML = ''
      content.style.width = `${c.w}px`; content.style.height = `${c.h}px`
      content.append(c.node)
      // a mockup shows once its page has loaded, faces included: never a half-drawn layout
      const frames = [...content.querySelectorAll('iframe')]
      if (frames.length) {
        content.classList.add('loading')
        Promise.all(frames.map(f => new Promise(r => { f.addEventListener('load', r, { once: true }); setTimeout(r, 2500) })))
          .then(() => { if (my === token) content.classList.remove('loading') })
      } else content.classList.remove('loading')
      const lb = labelOf(st.src)
      title.textContent = lb.title
      el.setAttribute('aria-label', lb.title || R.t('viewOpen'))
      count.textContent = list.length > 1 ? `${i + 1} / ${list.length}` : ''
      prev.disabled = i === 0; next.disabled = i === list.length - 1
      syncPick()
      measure()
      st.s = st.fit; bounds()
      if (from && !reduced()) {
        // grow out of the card: start where the visual sits, then settle
        const end = { s: st.s, x: st.x, y: st.y }
        st.s = from.width / st.w; st.x = from.left; st.y = from.top
        apply()
        content.getBoundingClientRect()
        Object.assign(st, end); animate(true); apply()
      } else apply()
    }
    const step = d => { const i = at + d; if (i >= 0 && i < list.length) show(i) }

    let closing = false
    function close() {
      if (closing) return
      closing = true
      token++
      const r = st.src.isConnected ? st.src.getBoundingClientRect() : null
      const visible = r && r.width > 0 && r.bottom > 0 && r.top < innerHeight
      el.classList.add('closing')
      if (visible && !reduced()) { st.s = r.width / st.w; st.x = r.left; st.y = r.top; animate(true); apply() }
      const done = () => {
        el.remove(); V.el = null
        removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize)
        document.documentElement.style.overflow = oldOverflow
        if (back && back.isConnected && back.focus) back.focus({ preventScroll: true })
      }
      reduced() ? done() : setTimeout(done, 260)
    }

    // ---- gestures
    const ptrs = new Map()
    let pan = null, lastTap = null, tapTimer = 0
    stage.addEventListener('pointerdown', e => {
      if (closing || e.button > 0) return
      try { stage.setPointerCapture(e.pointerId) } catch {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      pan = { moved: false, x: st.x, y: st.y, s: st.s, pts: [...ptrs.values()].map(p => ({ ...p })), onContent: !!e.target.closest('.vcontent') }
      stage.classList.add('dragging')
    })
    stage.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId) || !pan) return
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const now = [...ptrs.values()]
      if (now.length === 1 && pan.pts.length === 1) {
        const dx = now[0].x - pan.pts[0].x, dy = now[0].y - pan.pts[0].y
        if (Math.hypot(dx, dy) > 4) pan.moved = true
        st.x = pan.x + dx; st.y = pan.y + dy; bounds(); apply()
      } else if (now.length >= 2) {
        if (pan.pts.length < 2) { pan = { moved: true, x: st.x, y: st.y, s: st.s, pts: now.slice(0, 2).map(p => ({ ...p })) }; return }
        const d0 = Math.hypot(pan.pts[0].x - pan.pts[1].x, pan.pts[0].y - pan.pts[1].y) || 1
        const d1 = Math.hypot(now[0].x - now[1].x, now[0].y - now[1].y)
        const m0 = [(pan.pts[0].x + pan.pts[1].x) / 2, (pan.pts[0].y + pan.pts[1].y) / 2]
        const m1 = [(now[0].x + now[1].x) / 2, (now[0].y + now[1].y) / 2]
        const ns = clamp(pan.s * d1 / d0, st.min, st.max)
        st.x = m1[0] - (m0[0] - pan.x) * (ns / pan.s); st.y = m1[1] - (m0[1] - pan.y) * (ns / pan.s); st.s = ns
        pan.moved = true; bounds(); apply()
      }
    })
    const lift = e => {
      if (!ptrs.has(e.pointerId)) return
      ptrs.delete(e.pointerId)
      if (ptrs.size) { pan = { moved: true, x: st.x, y: st.y, s: st.s, pts: [...ptrs.values()].map(p => ({ ...p })) }; return }
      stage.classList.remove('dragging')
      const p = pan; pan = null
      if (!p || p.moved || e.type === 'pointercancel') return
      // a tap closes, on the visual or beside it; two quick taps on the visual zoom in or back
      const t = { at: performance.now(), x: e.clientX, y: e.clientY }
      if (lastTap && t.at - lastTap.at < 320 && Math.hypot(t.x - lastTap.x, t.y - lastTap.y) < 24) {
        lastTap = null
        clearTimeout(tapTimer)
        st.s > st.fit * 1.05 ? to(st.fit, null, true) : to(st.fit * 2.5, [t.x, t.y], true)
        return
      }
      lastTap = t
      if (!p.onContent) return close()
      // on the visual, wait a beat: a second tap makes it a zoom
      clearTimeout(tapTimer)
      tapTimer = setTimeout(() => { if (lastTap === t) close() }, 320)
    }
    stage.addEventListener('pointerup', lift)
    stage.addEventListener('pointercancel', lift)
    stage.addEventListener('wheel', e => {
      e.preventDefault()
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY
      to(st.s * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), [e.clientX, e.clientY])
    }, { passive: false })

    // ---- keys: the viewer has them all while it is open
    function onKey(e) {
      e.stopPropagation()
      const k = e.key
      if (k === 'Escape') { e.preventDefault(); return close() }
      if (k === 'ArrowLeft') { e.preventDefault(); return step(-1) }
      if (k === 'ArrowRight') { e.preventDefault(); return step(1) }
      if (k === '+' || k === '=') { e.preventDefault(); return zoomBy(1.5) }
      if (k === '-' || k === '_') { e.preventDefault(); return zoomBy(1 / 1.5) }
      if (k === '0') { e.preventDefault(); return to(st.fit, null, true) }
      if (k === 'Tab') {
        const f = [...el.querySelectorAll('button')].filter(b => !b.hidden && !b.disabled)
        const i = f.indexOf(document.activeElement)
        e.preventDefault()
        const n = f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]
        if (n) n.focus()
      }
    }
    let rz = 0
    function onResize() { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { const wasFit = st.s <= st.fit * 1.01; measure(); if (wasFit) st.s = st.fit; st.s = clamp(st.s, st.min, st.max); bounds(); apply() }) }
    addEventListener('keydown', onKey, true)
    addEventListener('resize', onResize)

    document.body.append(el)
    closeB.focus({ preventScroll: true })
    await show(at, src.getBoundingClientRect())
  }
  R.view = view
  // a sheet drawn again (a new round, another sheet) closes the viewer: what it shows is gone
  R.viewClose = () => { if (V.el && V.close) V.close() }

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
