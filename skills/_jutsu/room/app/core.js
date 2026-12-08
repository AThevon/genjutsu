/* The room's frame: the cut list, the sheet header, the action bar, the blue-pencil notes,
   the thread with the agent, the keyboard, and the way an answer leaves the page (posted to
   the room in live mode, copied for the agent in a static page). Each kind of sheet draws its
   own body: see motion.js and sheets.js, which register into Room.kinds. */
(function () {
  'use strict'

  // ----------------------------------------------------------------- small helpers

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag)
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue
      if (k === 'class') el.className = v
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sv === undefined || sv === null || sv === '') continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv } }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v)
      else if (k === 'text') el.textContent = v
      else if (k === 'html') el.innerHTML = v
      else el.setAttribute(k, v === true ? '' : String(v))
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === undefined || kid === null || kid === false) continue
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)))
    }
    return el
  }
  function svg(tag, attrs, ...kids) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, String(v))
    for (const kid of kids.flat(Infinity)) if (kid) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)))
    return el
  }

  // Agent-written markup goes into the page through here: no script, no handler, no frame, no
  // style element, no javascript: URL. The page's own policy blocks scripts too; this is the
  // second lock. The cleaned tree is moved into the page as nodes, never serialized and parsed
  // again, so nothing can change meaning on the way.
  const DROP = 'script,iframe,object,embed,frame,frameset,base,meta,link,form,noscript,template,style,foreignObject,portal'
  const URL_ATTRS = ['href', 'src', 'xlink:href', 'action', 'poster', 'srcset', 'formaction', 'background', 'ping']
  function cleanTree(html) {
    const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html')
    doc.querySelectorAll(DROP).forEach(n => n.remove())
    doc.body.querySelectorAll('*').forEach(el => {
      for (const a of Array.from(el.attributes)) {
        const n = a.name.toLowerCase()
        // browsers ignore controls and whitespace inside a scheme: "java&#9;script:" still runs
        const v = a.value.replace(/[\u0000-\u0020\u007f-\u009f]/g, '').toLowerCase()
        if (n.startsWith('on') || n === 'srcdoc' || n === 'formaction' || n === 'is') el.removeAttribute(a.name)
        else if (URL_ATTRS.includes(n) && /(^|,)(javascript|vbscript|data:text\/html|data:image\/svg)/.test(v)) el.removeAttribute(a.name)
      }
    })
    return doc.body
  }
  // as a string, only for a sandboxed iframe's srcdoc, where nothing can run anyway
  function sanitize(html) { return cleanTree(html).innerHTML }
  // as nodes, for the page and its shadow roots
  function sanitizeNodes(html) {
    const frag = document.createDocumentFragment()
    for (const n of Array.from(cleanTree(html).childNodes)) frag.append(document.importNode(n, true))
    return frag
  }
  // CSS text never leaves its style element: "<" cannot be written at all, so neither can
  // "</style>"; @import and expression() are dropped.
  function cssClean(css) {
    return String(css || '').replace(/</g, '\\3c ').replace(/@import[^;]*;?/gi, '').replace(/expression\s*\(/gi, '(').replace(/behavior\s*:/gi, 'x-behavior:')
  }
  // A shadow root filled with a style element (by textContent) and sanitized markup.
  function fillShadow(root, css, html, wrapClass, attrs) {
    root.replaceChildren()
    const st = document.createElement('style')
    st.textContent = css
    const wrap = document.createElement('div')
    wrap.className = wrapClass
    for (const [k, v] of Object.entries(attrs || {})) wrap.setAttribute(k, String(v))
    if (html instanceof Node) wrap.append(html)
    else wrap.append(sanitizeNodes(html))
    root.append(st, wrap)
    return wrap
  }
  // A custom property, name and value, safe to write into a declaration.
  function cssVar(k, v) {
    const name = String(k).startsWith('--') ? String(k) : `--${k}`
    if (!/^--[A-Za-z0-9_-]{1,64}$/.test(name)) return ''
    return `${name}:${String(v).replace(/[<>{};\\]/g, '').slice(0, 300)}`
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const round = (v, d = 0) => { const m = Math.pow(10, d); return Math.round(v * m) / m }

  // ----------------------------------------------------------------- words

  const WORDS = {
    en: {
      cuts: 'Sheets', listening: 'The agent is listening', busy: 'The agent is working; it reads your answer when it comes back',
      offline: 'Room offline, reconnecting', closed: 'The agent closed this room', staticMode: 'Static page: your answer is copied for the agent',
      open: 'open', sealed: 'confirmed', chosen: '{x} picked', confirmAll: 'Confirm {n} choices', confirmList: 'Confirms: {list}', retake: 'retake asked', asked: 'question asked', left: 'left', received: 'received by the agent', copied2: 'to paste',
      round: 'round', seal: 'Confirm', sealPick: 'Confirm {x}', pickFirst: 'Pick a card', retakeBtn: 'Retake', ask: 'Ask a question',
      sendRetake: 'Ask for a retake', cancel: 'Cancel', note: 'Note', notes: '{n} notes', note1: '1 note', tuned: '{n} values tuned', tuned1: '1 value tuned',
      say: 'A word for the agent (optional)', sayAsk: 'Your question about this sheet', steer: 'Steer', noting: 'Blue pencil: click where the note goes. Esc to stop.',
      notePh: 'What should change here?', save: 'Pin', remove: 'Remove', you: 'you', agent: 'agent', thread: 'Thread', thesis: 'Interaction thesis',
      vthesis: 'Visual thesis', allowed: 'Allowed patterns', copyTitle: 'Copy this for the agent', copy: 'Copy', copied: 'Copied', copyHelp: 'This page cannot reach the agent by itself. Paste this in the conversation.',
      help: 'Keys', close: 'Close', theme: 'Theme', waiting: 'waiting for the agent', sealedLine: 'Confirmed. The agent goes on from here.',
      changeMind: 'Change my mind', holdLine: 'Confirmed. The agent takes it in {n} s.', unreadLine: 'Confirmed. The agent has not taken it yet.',
      readLine: 'Confirmed, the agent has it. To change your mind, tell it in the conversation.',
      nextTitle: 'The agent carries on', nextDefault: 'It has your choice. The next sheet lands here by itself: stay on this page.',
      nextQuiet: 'Nothing new for {n} min', nextQuietNote: 'The agent may be talking to you in the conversation.', since: 'for {n} min', sinceNow: 'just now',
      sheetArrived: 'New sheet', newToast: 'New sheet: "{x}"', sealedStatic: 'Confirmed. Paste the answer into the conversation.',
      larger: 'Larger', leave: 'Leave without answering', nothing: 'No sheet yet. The agent posts one when it has something to show.',
      platform: 'Drawn in the browser: timing and curve are exact, rendering is an approximation of {p}.', reset: 'Reset',
      newSheet: 'new',
      takeTitle: 'A new take is on its way', takeSent: 'Asked', takeRead: 'The agent has it', takeNext: 'The new take lands here',
      takeAway: 'The agent is not listening to this sheet right now. It reads your request when it comes back, or tell it in the conversation.',
      takeLong: 'This takes longer than usual. The take still lands here when it is ready; you can carry on elsewhere.',
      takeCancel: 'Cancel the request', takeLetGo: 'Show the current take', takeArrived: 'New take', takeToast: 'The new take of "{x}" is here', see: 'See it',
      cutWorking: 'new take on its way', askWorking: 'the agent is answering',
      viewOpen: 'See it full screen', viewFit: 'Fit to the screen', viewIn: 'Zoom in', viewOut: 'Zoom out', viewPrev: 'Previous', viewNext: 'Next',
      viewPick: 'Pick this one', viewPicked: 'Picked',
    },
    fr: {
      cuts: 'Feuilles', listening: "L'agent écoute", busy: "L'agent travaille : il lira ta réponse en revenant",
      offline: 'Room hors ligne, reconnexion', closed: "L'agent a fermé cette room", staticMode: "Page statique : ta réponse se copie pour l'agent",
      open: 'ouverte', sealed: 'validée', chosen: '{x} choisie', confirmAll: 'Valider les {n} choix', confirmList: 'Valide : {list}', retake: 'reprise demandée', asked: 'question posée', left: 'laissée', received: "reçue par l'agent", copied2: 'à coller',
      round: 'tour', seal: 'Valider', sealPick: 'Valider {x}', pickFirst: 'Choisis une carte', retakeBtn: 'Reprise', ask: 'Poser une question',
      sendRetake: 'Demander une reprise', cancel: 'Annuler', note: 'Note', notes: '{n} notes', note1: '1 note', tuned: '{n} valeurs réglées', tuned1: '1 valeur réglée',
      say: "Un mot pour l'agent (facultatif)", sayAsk: 'Ta question sur cette feuille', steer: 'Orienter', noting: 'Crayon bleu : clique où va la note. Échap pour arrêter.',
      notePh: 'Que faut-il changer ici ?', save: 'Épingler', remove: 'Retirer', you: 'toi', agent: 'agent', thread: 'Fil', thesis: "Thèse d'interaction",
      vthesis: 'Thèse visuelle', allowed: 'Motifs permis', copyTitle: "À copier pour l'agent", copy: 'Copier', copied: 'Copié', copyHelp: "Cette page ne joint pas l'agent seule. Colle ceci dans la conversation.",
      help: 'Touches', close: 'Fermer', theme: 'Thème', waiting: "en attente de l'agent", sealedLine: "Validé. L'agent repart de là.",
      changeMind: "Changer d'avis", holdLine: "Validé. L'agent le prend dans {n} s.", unreadLine: "Validé. L'agent ne l'a pas encore pris.",
      readLine: "Validé, l'agent l'a pris. Pour changer d'avis, dis-le-lui dans la conversation.",
      nextTitle: "L'agent continue", nextDefault: "Il a ton choix. La prochaine feuille arrivera ici toute seule : reste sur cette page.",
      nextQuiet: 'Rien de neuf depuis {n} min', nextQuietNote: "L'agent est peut-être en train de te parler dans la conversation.", since: 'depuis {n} min', sinceNow: "à l'instant",
      sheetArrived: 'Nouvelle feuille', newToast: 'Nouvelle feuille : « {x} »', sealedStatic: 'Validé. Colle la réponse dans la conversation.',
      larger: 'Agrandir', leave: 'Partir sans répondre', nothing: "Pas encore de feuille. L'agent en pose une quand il a de quoi montrer.",
      platform: 'Dessiné dans le navigateur : timing et courbe exacts, rendu approché de {p}.', reset: 'Rétablir',
      newSheet: 'nouvelle',
      takeTitle: 'Une nouvelle prise arrive', takeSent: 'Demande envoyée', takeRead: "L'agent l'a reçue", takeNext: 'La nouvelle prise arrive ici',
      takeAway: "L'agent n'écoute pas cette feuille pour l'instant. Il lira ta demande en revenant, ou dis-le-lui dans la conversation.",
      takeLong: "Ça prend plus longtemps que d'habitude. La prise arrivera ici dès qu'elle est prête ; tu peux continuer ailleurs.",
      takeCancel: 'Annuler la demande', takeLetGo: 'Revoir la prise actuelle', takeArrived: 'Nouvelle prise', takeToast: 'La nouvelle prise de « {x} » est là', see: 'Voir',
      cutWorking: 'nouvelle prise en cours', askWorking: "l'agent répond",
      viewOpen: 'Voir en plein écran', viewFit: "Ajuster à l'écran", viewIn: 'Zoomer', viewOut: 'Dézoomer', viewPrev: 'Précédent', viewNext: 'Suivant',
      viewPick: 'Choisir celle-ci', viewPicked: 'Choisie',
    },
  }
  let lang = 'en'
  function t(key, vars) {
    let s = (WORDS[lang] && WORDS[lang][key]) || WORDS.en[key] || key
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v)
    return s
  }

  // ----------------------------------------------------------------- state

  const R = window.Room = {
    h, svg, sanitize, sanitizeNodes, fillShadow, cssVar, cssClean, esc, clamp, round, t, kinds: {},
    sheets: [], status: {}, answers: {}, replies: {}, listening: {}, mode: 'live', project: '',
    current: null, drafts: {}, seen: {}, connected: false, closed: false, instance: null, working: {}, letGo: {}, arrived: null, next: null, unseenTitle: 0,
  }

  function draft(id) {
    return (R.drafts[id] ||= { pick: [], tuned: new Map(), notes: [], text: '', steer: '', retaking: false, other: '' })
  }
  function sheetById(id) { return R.sheets.find(s => s.id === id) }
  function askOf(s) {
    if (s.ask) return s.ask
    if (s.kind === 'report') return 'none'
    if (s.kind === 'choice' || s.kind === 'directions' || s.kind === 'variants') return 'pick'
    if (Array.isArray(s.options) && s.options.length > 1) return 'pick'
    return 'approve'
  }
  function statusOf(id) {
    const st = R.status[id] || 'open'
    return typeof st === 'string' ? st : 'open'
  }
  // A retake or a question the agent has not answered yet. Everything comes from the server's state,
  // so a reload or a second tab shows the same thing; a new round, a reply or a later answer ends it.
  function pendingOf(s) {
    if (!s || R.mode !== 'live') return null
    const list = (R.answers[s.id] || []).filter(a => !a.stale)
    const a = list[list.length - 1]
    if (!a || (a.action !== 'retake' && a.action !== 'ask')) return null
    if (a.round !== undefined && a.round !== (s.round || 1)) return null
    if (statusOf(s.id) !== (a.action === 'retake' ? 'retake' : 'asked')) return null
    if (R.letGo[`${s.id}:${a.seq}`]) return null
    const w = R.working[s.id]
    return { a, kind: a.action, read: !!a.consumed, readAt: typeof a.consumed === 'string' ? a.consumed : a.at, working: w && w.at >= a.at ? w : null }
  }
  // the viewer picks from full screen, by the same rules as a click on the card
  R.canPick = id => {
    const s = sheetById(R.current)
    return !!(s && id && askOf(s) === 'pick' && !isLocked(s.id) && !awaitingTake(s) && (s.options || []).some(o => o.id === id) && (s.kind === 'choice' || s.options.length > 1))
  }
  R.pickNow = id => { const s = sheetById(R.current); if (s && R.canPick(id)) makeCtx(s).pick(id, s.kind === 'choice' && !!s.multi) }
  R.pickedNow = () => (R.current ? draft(R.current).pick : [])
  function awaitingTake(s) { return (pendingOf(s) || {}).kind === 'retake' }
  // the server's clock, so "nobody reads" and "it runs long" hold when the browser is on another machine
  function serverNow() { return Date.now() + (R.skew || 0) }
  function lastAnswer(id) { const a = R.answers[id] || []; return a[a.length - 1] }
  function isLocked(id) { return statusOf(id) === 'sealed' }

  // ----------------------------------------------------------------- the context a sheet draws with

  function makeCtx(sheet) {
    const d = draft(sheet.id)
    return {
      sheet, draft: d, locked: () => isLocked(sheet.id), lang,
      fileURL(v) {
        if (typeof v !== 'string') return v
        if (v.startsWith('file:')) return `file/${encodeURIComponent(sheet.id)}/${v.slice(5)}`
        return v
      },
      // A value the user changed by hand: recorded with where it came from, so the agent
      // reads "rise duration 320 -> 280", never a silent new number.
      tune(path, label, from, to, option) {
        if (isLocked(sheet.id)) return
        if (String(from) === String(to)) d.tuned.delete(path)
        else d.tuned.set(path, { path, label, from, to, option })
        renderBar()
      },
      tunedValue(path) { const x = d.tuned.get(path); return x ? x.to : undefined },
      pick(id, multi) {
        if (isLocked(sheet.id) || awaitingTake(sheet)) return
        if (multi) d.pick = d.pick.includes(id) ? d.pick.filter(x => x !== id) : [...d.pick, id]
        else d.pick = [id]
        if (R.instance && R.instance.onPick) R.instance.onPick(d.pick)
        renderBar()
        renderCuts()
      },
      picked: () => d.pick.slice(),
      other: v => { if (v === undefined) return d.other || ''; d.other = v; renderBar(); renderCuts() },
      confirm: () => confirmAll(),
      refreshBar: () => renderBar(),
    }
  }

  // ----------------------------------------------------------------- the frame

  let els = {}
  function build() {
    const root = document.getElementById('room')
    root.innerHTML = ''
    els.presence = h('div', { class: 'presence' }, h('i'), h('span'))
    els.where = h('div', { class: 'where' })
    els.cutsList = h('nav', { class: 'cuts', 'aria-label': 'sheets' })
    els.main = h('main', { class: 'main', tabindex: '-1' })
    // a click anywhere on an option card picks it; its own controls keep their job
    els.main.addEventListener('click', e => {
      const card = e.target.closest('section.option[data-option]')
      if (!card || R.noting || e.target.closest('button, a, input, select, textarea, summary, label, .curve, .dope, .scrub')) return
      if (String(getSelection && getSelection()) !== '') return
      const s = sheetById(R.current)
      if (s && Array.isArray(s.options) && s.options.length > 1) makeCtx(s).pick(card.getAttribute('data-option'))
    })
    els.bar = h('div', { class: 'bar' })
    const top = h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('div', { class: 'pegs', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
        h('span', { class: 'kai', 'aria-hidden': 'true' }, '幻'), h('b', null, 'genjutsu'), h('span', null, 'room')),
      els.where, h('div', { class: 'spacer' }), els.presence,
      els.detailBtn = h('button', { class: 'pill', 'aria-pressed': String(R.detail), title: lang === 'fr' ? 'Courbes, timeline et valeurs (d)' : 'Curves, timeline and values (d)', onclick: () => toggleDetail() }, lang === 'fr' ? 'Détails techniques' : 'Technical details'),
      h('button', { class: 'iconbtn', title: t('theme'), 'aria-label': t('theme'), onclick: toggleTheme }, '◐'),
      h('button', { class: 'iconbtn', title: t('help'), 'aria-label': t('help'), onclick: showHelp }, '?'))
    root.append(h('div', { class: 'shell' }, top, h('div', { class: 'body' }, els.cutsList, els.main), els.bar))
  }

  function renderChrome() {
    els.where.textContent = [R.project, (sheetById(R.current) || {}).skill].filter(Boolean).join(' · ')
    const p = els.presence
    let cls = '', txt
    if (R.mode === 'static') txt = R.shot ? '' : t('staticMode')
    else if (R.closed) txt = t('closed')
    else if (!R.connected) txt = t('offline')
    else if (R.current && R.listening[R.current]) { cls = 'on'; txt = t('listening') }
    else txt = t('busy')
    p.className = `presence ${cls}`
    p.querySelector('span').textContent = txt
    renderCuts()
  }

  function renderCuts() {
    const list = els.cutsList
    list.innerHTML = ''
    list.append(h('h2', null, t('cuts')))
    R.sheets.forEach((s, i) => {
      const st = statusOf(s.id)
      const consumed = lastAnswer(s.id) && lastAnswer(s.id).consumed
      const pending = st !== 'sealed' && askOf(s) === 'pick' && draft(s.id).pick.length
      const wait = pendingOf(s)
      const label = wait ? t(wait.kind === 'retake' ? 'cutWorking' : 'askWorking') : st === 'sealed' ? (consumed ? `${t('sealed')} · ${t(R.mode === 'static' ? 'copied2' : 'received')}` : t('sealed'))
        : pending ? t('chosen', { x: draft(s.id).pick.map(p => p === '_other' ? (lang === 'fr' ? 'autre' : 'other') : String.fromCharCode(65 + Math.max(0, (s.options || []).findIndex(o => o.id === p)))).join(' + ') }) : t(st)
      list.append(h('button', {
        class: `cut${R.seen[s.id] ? '' : ' fresh'}`, 'aria-current': s.id === R.current ? 'true' : 'false',
        onclick: () => go(s.id),
      }, h('span', { class: 'n' }, String(i + 1).padStart(2, '0')), h('span', { class: 'ct', 'data-new': t('newSheet') }, s.title), h('span', { class: `s ${wait ? 'working' : pending ? 'chosen' : st}` }, `${s.kind} · ${label}`)))
    })
  }

  function go(id, opts) {
    if (!sheetById(id)) return
    if (R.current === id && !(opts && opts.force)) return
    if (R.instance && R.instance.destroy) R.instance.destroy()
    R.current = id
    R.seen[id] = true
    if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${encodeURIComponent(id)}`)
    renderSheet()
    renderChrome()
    renderBar()
    els.main.scrollTop = 0
  }

  function renderSheet() {
    const s = sheetById(R.current)
    if (R.viewClose) R.viewClose()
    els.main.innerHTML = ''
    noting(false)
    if (!s) { els.main.append(h('div', { class: 'sheet' }, h('p', { class: 'muted' }, t('nothing')))); R.instance = null; return }
    if (s.lang && WORDS[s.lang]) lang = s.lang
    if (els.detailBtn) {
      els.detailBtn.textContent = lang === 'fr' ? 'Détails techniques' : 'Technical details'
      els.detailBtn.title = lang === 'fr' ? 'Courbes, timeline et valeurs (d)' : 'Curves, timeline and values (d)'
    }
    const idx = R.sheets.indexOf(s) + 1
    const st = statusOf(s.id)
    const kind = R.kinds[s.kind]
    const thesisLabel = s.thesisLabel || (s.kind === 'motion' || s.kind === 'variants' ? t('thesis') : t('vthesis'))
    const head = h('div', { class: 'sheet-head' },
      h('div', null,
        h('div', { class: 'kicker' }, h('b', null, `C${String(idx).padStart(2, '0')}`), ` · ${s.kind}${s.round > 1 ? ` · ${t('round')} ${s.round}` : ''}`),
        h('h1', null, s.title)),
      h('div', { class: 'stateline' }, st !== 'sealed' && askOf(s) !== 'none' && h('span', null, t(st))),
      s.thesis && h('p', { class: 'thesis' }, h('span', { class: 'lbl' }, thesisLabel), s.thesis),
      s.allowed && h('p', { class: 'allowed' }, h('span', { class: 'lbl' }, t('allowed')), s.allowed),
      s.question && h('p', { class: 'question' }, s.question),
      s.platform && s.platform !== 'web' && h('p', { class: 'platform' }, t('platform', { p: s.platform === 'compose' ? 'Jetpack Compose' : 'SwiftUI' })),
      s.note && h('p', { class: 'sheet-note' }, s.note))
    const sheetEl = h('article', { class: 'sheet', 'data-sheet': s.id }, h('div', { class: 'noting-hint' }, t('noting')), head)
    if (st === 'sealed') sheetEl.append(h('div', { class: 'stamp', 'aria-label': t('sealed') }, '幻'))
    const ctx = makeCtx(s)
    // the words of a sealed free answer come back with it
    if (st === 'sealed' && !ctx.draft.other) { const a = (R.answers[s.id] || []).filter(a => a.action === 'seal' && !a.stale && (a.round === undefined || a.round === (s.round || 1))).pop(); if (a && a.other) ctx.draft.other = a.other }
    let body
    try {
      R.instance = kind ? kind(s, ctx) : null
      body = R.instance ? R.instance.el : h('p', { class: 'muted' }, `No renderer for "${s.kind}".`)
    } catch (e) {
      console.error(e)
      R.instance = null
      body = h('pre', { class: 'mono' }, `This sheet could not be drawn: ${e.message}`)
    }
    // the pick shows again after a redraw: the draft's, or the one that was sealed
    // only a seal of this round, on a sheet that is still sealed: an older round's pick is history
    const sealedWith = st === 'sealed' ? (R.answers[s.id] || []).filter(a => a.action === 'seal' && !a.stale && (a.round === undefined || a.round === (s.round || 1))).map(a => a.pick).filter(Boolean).pop() : undefined
    const picks = ctx.draft.pick.length ? ctx.draft.pick : sealedWith ? [].concat(sealedWith) : []
    if (R.instance && R.instance.onPick && picks.length) requestAnimationFrame(() => R.instance && R.instance.onPick(picks))
    body.classList.add('sheet-body')
    els.wait = h('div', { class: 'wait-slot' })
    head.before(els.wait)
    sheetEl.append(body, renderThread(s), h('div', { class: 'notes-layer' }))
    if (R.arrived === s.id) {
      // the take the user asked for: it comes in, and says so
      R.arrived = null
      sheetEl.classList.add('arrive')
      const k = sheetEl.querySelector('.kicker')
      const steer = ((R.answers[s.id] || []).filter(a => a.action === 'retake' && !a.stale).pop() || {}).steer
      const fresh = (s.round || 1) === 1
      if (k) k.append(h('span', { class: 'arrived' }, fresh ? t('sheetArrived') : t('takeArrived'), !fresh && steer ? ` · ${steer}` : ''))
    }
    els.main.append(sheetEl)
    els.sheet = sheetEl
    updateWait()
    wireNotes(sheetEl, ctx)
    drawPins()
  }

  // ----------------------------------------------------------------- waiting for a new take

  // The banner over a sheet whose new take is on its way. It says only what is true: sent, read
  // by the agent, what the agent says it is doing. When nobody reads, or it runs long, it says so
  // and gives the hand back; it never spins on nothing.
  function updateWait() {
    const s = sheetById(R.current)
    const slot = els.wait
    if (!s || !slot || !els.sheet) return
    const p = pendingOf(s)
    const take = p && p.kind === 'retake'
    els.sheet.classList.toggle('awaiting', !!take)
    if (!take) return updateNext(s, slot)
    const now = serverNow()
    const since = Date.parse(p.read ? (p.working && p.working.at > p.readAt ? p.working.at : p.readAt) : p.a.at)
    const away = !p.read && !R.listening[s.id] && now - Date.parse(p.a.at) > 8000
    const long = p.read && now - since > 150000
    const key = [p.a.seq, p.read, p.working && p.working.text, away, long, R.connected].join('|')
    if (slot.dataset.key === key) return
    slot.dataset.key = key
    const step = (done, on, text, detail) => h('li', { class: `${done ? 'done' : ''}${on ? ' on' : ''}` }, h('i'), h('span', null, text, detail && h('small', null, detail)))
    slot.innerHTML = ''
    slot.append(h('section', { class: 'wait', role: 'status', 'aria-live': 'polite' },
      h('div', { class: 'ring', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 46 46' }, svg('path', { d: 'M23 3c11 0 20 8 20 19 0 12-9 21-21 21C10 43 3 34 3 23 3 12 12 4 25 4' })), h('b', null, '幻')),
      h('div', { class: 'wtext' },
        h('h2', null, t('takeTitle'), p.a.steer && h('span', { class: 'steerword' }, p.a.steer)),
        p.a.text && h('p', { class: 'said' }, `« ${p.a.text} »`),
        h('ol', { class: 'steps' },
          step(true, false, t('takeSent')),
          step(p.read, !p.read, t('takeRead'), p.working && p.working.text),
          step(false, p.read, t('takeNext'))),
        (away || long || !R.connected) && h('p', { class: 'wnote' }, !R.connected ? t('offline') : away ? t('takeAway') : t('takeLong')),
        h('div', { class: 'wacts' },
          !p.read && h('button', { class: 'btn small', onclick: () => retract(s, p.a) }, t('takeCancel')),
          (long || away) && h('button', { class: 'btn small', onclick: () => { R.letGo[`${s.id}:${p.a.seq}`] = true; updateWait(); renderBar(); renderCuts() } }, t('takeLetGo'))))))
  }
  // Between a confirmed sheet and the next one: the page says the agent carries on, with what it
  // said it is doing, and the next sheet lands in place. Only once the agent has the choice; never
  // a loader on nothing: after ten quiet minutes it says so and stops turning.
  function nextOf(s) {
    if (!s || R.mode !== 'live' || R.closed || askOf(s) === 'none') return null
    if (statusOf(s.id) !== 'sealed') return null
    const seal = sealOf(s)
    if (!seal || !seal.consumed) return null
    const took = typeof seal.consumed === 'string' ? seal.consumed : seal.at
    // only the choice the agent took last, and only until it posts something after it
    const tookOf = a => (a && a.consumed ? (typeof a.consumed === 'string' ? a.consumed : a.at) : '')
    if (R.sheets.some(x => x !== s && tookOf(sealOf(x)) > took)) return null
    if (R.sheets.some(x => (x.postedAt || '') > took)) return null
    const said = R.next && R.next.at >= took ? R.next : null
    return { took, said, last: Math.max(Date.parse(took), said ? Date.parse(said.at) : 0) }
  }
  function updateNext(s, slot) {
    const n = nextOf(s)
    if (!n) { if (slot.firstChild) { slot.innerHTML = ''; slot.dataset.key = '' } return }
    const mins = Math.floor((serverNow() - n.last) / 60000)
    const quiet = mins >= 10
    const key = ['next', n.said && n.said.text, quiet ? mins : '', quiet ? '' : Math.min(mins, 10), R.connected].join('|')
    if (slot.dataset.key === key) return
    slot.dataset.key = key
    slot.innerHTML = ''
    slot.append(h('section', { class: `wait next${quiet ? ' quiet' : ''}`, role: 'status', 'aria-live': 'polite' },
      h('div', { class: 'ring', 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 46 46' }, svg('path', { d: 'M23 3c11 0 20 8 20 19 0 12-9 21-21 21C10 43 3 34 3 23 3 12 12 4 25 4' })), h('b', null, '幻')),
      h('div', { class: 'wtext' },
        h('h2', null, quiet ? t('nextQuiet', { n: mins }) : t('nextTitle')),
        h('p', { class: 'said' }, n.said ? n.said.text : t('nextDefault')),
        !quiet && h('p', { class: 'since' }, mins < 1 ? t('sinceNow') : t('since', { n: mins })),
        (quiet || !R.connected) && h('p', { class: 'wnote' }, !R.connected ? t('offline') : t('nextQuietNote')))))
  }
  async function retract(s, a) {
    try { await fetch('api/retract', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sheet: s.id, seq: a.seq }) }) } catch {}
    await refresh()
  }
  // The seal of this round on a confirmed sheet. The server holds it a few seconds before the
  // agent gets it: until the agent has read it, the user can change their mind.
  function sealOf(s) {
    return (R.answers[s.id] || []).filter(a => a.action === 'seal' && !a.stale && (a.round === undefined || a.round === (s.round || 1))).pop() || null
  }
  function canChangeMind(a) { return R.mode === 'static' || !a.consumed }
  function sealLine(s, a) {
    if (R.mode === 'static') return t('sealedStatic')
    if (!a) return t('sealedLine')
    if (a.consumed) return t('readLine')
    const left = a.hold ? Math.ceil((Date.parse(a.hold) - serverNow()) / 1000) : 0
    if (left > 0 && R.listening[s.id]) return t('holdLine', { n: left })
    return t('unreadLine')
  }
  async function changeMind(s, a) {
    const d = draft(s.id)
    // the choice comes back as the draft: change a card, or confirm it again
    d.pick = [].concat(a.pick === undefined ? [] : a.pick)
    if (a.other) d.other = a.other
    if (a.text && !d.text) d.text = a.text
    if (R.mode === 'static') {
      a.stale = true
      R.status[s.id] = 'open'
    } else {
      let r
      try { r = await fetch('api/retract', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sheet: s.id, seq: a.seq }) }) } catch {}
      // too late: the agent took it meanwhile, the bar now says so
      if (!r || !r.ok) { await refresh(); return }
      R.status[s.id] = 'open'
      a.stale = true
    }
    renderSheet(); renderCuts(); renderBar()
    await refresh()
  }
  // the clock behind "it runs long", "nobody reads" and the seconds left to change one's mind
  setInterval(() => {
    if (els.wait) updateWait()
    const line = els.bar && els.bar.querySelector('.sealline'), s = sheetById(R.current)
    if (line && s && R.mode === 'live') { const txt = sealLine(s, sealOf(s)); if (line.textContent !== txt) line.textContent = txt }
  }, 1000)

  function toast(text, action) {
    const old = document.querySelector('.toast-room')
    if (old) old.remove()
    const el = h('div', { class: 'toast-room', role: 'status' }, h('span', null, text),
      action && h('button', { class: 'btn small', onclick: () => { el.remove(); action() } }, t('see')),
      h('button', { class: 'iconbtn', 'aria-label': t('close'), onclick: () => el.remove() }, '×'))
    document.body.append(el)
    setTimeout(() => el.remove(), 9000)
  }

  // ----------------------------------------------------------------- the thread

  function renderThread(s) {
    const items = []
    for (const a of R.answers[s.id] || []) {
      let line = ''
      if (a.action === 'seal') line = `${t('sealed')}${a.pick && a.pick.length ? `: ${[].concat(a.pick).map(p => optName(s, p)).join(', ')}` : ''}${a.text ? `. ${a.text}` : ''}`
      else if (a.action === 'retake') line = `${t('sendRetake')}${a.steer ? ` (${a.steer})` : ''}${a.text ? `: ${a.text}` : ''}`
      else if (a.action === 'ask') line = a.text || ''
      else if (a.action === 'leave') line = t('leave')
      items.push({ at: a.at, who: 'you', text: a.stale ? `${line} (${lang === 'fr' ? 'tour précédent, non transmis' : 'previous round, not passed on'})` : line, pending: !a.consumed, stale: a.stale })
    }
    for (const r of R.replies[s.id] || []) items.push({ at: r.at, who: 'agent', text: r.text })
    if (!items.length) return h('div')
    items.sort((a, b) => String(a.at).localeCompare(String(b.at)))
    return h('section', { class: 'thread' }, h('h2', null, t('thread')),
      items.map(it => h('div', { class: `msgline ${it.who}` }, h('span', { class: 'who' }, t(it.who)),
        h('span', { class: `what${(it.pending || it.stale) && R.mode === 'live' ? ' pending' : ''}` }, it.text, it.pending && R.mode === 'live' ? ` (${t('waiting')})` : ''))))
  }
  function optName(s, id) {
    if (id === '_other') return lang === 'fr' ? 'autre chose' : 'something else'
    const o = (s.options || []).find(o => o.id === id)
    return o ? o.name || o.label || id : id
  }

  // ----------------------------------------------------------------- the action bar

  const STEERS = {
    motion: ['slower', 'faster', 'softer', 'snappier', 'less travel', 'more character'],
    variants: ['slower', 'faster', 'softer', 'snappier', 'less travel', 'more character'],
    identity: ['plainer', 'bolder', 'warmer', 'cooler', 'more contrast'],
    system: ['plainer', 'denser', 'airier', 'more contrast'],
    directions: ['plainer', 'safer', 'bolder', 'three more'],
    choice: [], compare: ['go further', 'go back'], report: [],
  }

  function renderBar() {
    const s = sheetById(R.current)
    const bar = els.bar
    bar.innerHTML = ''
    if (!s) return
    const d = draft(s.id)
    const ask = askOf(s)
    const st = statusOf(s.id)
    const waitingTake = awaitingTake(s)
    const locked = st === 'sealed' || waitingTake
    bar.className = `bar${locked ? ' done' : ''}`

    const field = h('textarea', { class: 'field', rows: '1', placeholder: d.retaking ? t('say') : t('say'), 'aria-label': t('say') })
    field.value = d.text
    field.addEventListener('input', () => { d.text = field.value; field.style.height = 'auto'; field.style.height = `${Math.min(120, field.scrollHeight + 3)}px`; askBtn.disabled = !d.text.trim() })
    field.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!sealBtn.disabled) confirmAll() }
      if (e.key === 'Escape') field.blur()
    })
    els.field = field

    const info = h('div', { class: 'info' })
    const n = d.notes.length, tn = d.tuned.size
    if (tn) info.append(h('span', { class: 'pencil' }, tn === 1 ? t('tuned1') : t('tuned', { n: tn })), h('button', { class: 'chip', onclick: resetTuned }, t('reset')))
    if (n) info.append(h('span', { class: 'pencil' }, n === 1 ? t('note1') : t('notes', { n })))
    const mind = st === 'sealed' ? sealOf(s) : null
    if (locked && !waitingTake) info.append(h('span', { class: 'sealline' }, sealLine(s, mind)))

    const msg = h('div', { class: 'msg' })
    if (d.retaking && (s.steers || STEERS[s.kind] || []).length) {
      msg.append(h('div', { class: 'steer' }, h('span', { class: 'lbl' }, t('steer')),
        (s.steers || STEERS[s.kind]).map(w => h('button', { class: 'chip', 'aria-pressed': d.steer === w ? 'true' : 'false', onclick: () => { d.steer = d.steer === w ? '' : w; renderBar() } }, w))))
    }
    if (info.childNodes.length) msg.append(info)
    msg.append(field)

    const noteBtn = h('button', { class: 'btn small', 'aria-pressed': R.noting ? 'true' : 'false', onclick: () => noting(!R.noting), title: 'n' }, t('note'), h('kbd', null, 'n'))
    const askBtn = h('button', { class: 'btn small', disabled: !d.text.trim(), onclick: () => send('ask') }, t('ask'))
    const acts = h('div', { class: 'acts' })
    let sealBtn = h('button', { class: 'btn seal', disabled: true })
    if (d.retaking) {
      acts.append(h('button', { class: 'btn small', onclick: () => { d.retaking = false; d.steer = ''; renderBar() } }, t('cancel')),
        h('button', { class: 'btn act', disabled: !d.steer && !d.text.trim(), onclick: () => send('retake') }, t('sendRetake')))
    } else {
      acts.append(noteBtn, askBtn)
      if (ask !== 'none' && !locked) {
        acts.append(h('button', { class: 'btn small', onclick: () => { d.retaking = true; renderBar(); field.focus() } }, t('retakeBtn')))
        const batch = toConfirm()
        const onlyThis = batch.length === 1 && batch[0] === s
        const label = !batch.length ? t('pickFirst') : onlyThis ? (ask === 'pick' ? t('sealPick', { x: d.pick.map(p => letterOf(s, p)).join(' + ') }) : t('seal'))
          : t('confirmAll', { n: batch.length })
        sealBtn = h('button', { class: 'btn seal', disabled: !batch.length, title: batch.length > 1 ? t('confirmList', { list: batch.map(x => x.title).join(' · ') }) : null, onclick: () => confirmAll() },
          h('span', { class: 'label' }, label))
        acts.append(sealBtn)
      } else if (mind && canChangeMind(mind)) {
        acts.append(h('button', { class: 'btn small', onclick: () => changeMind(s, mind) }, t('changeMind')))
      }
      if (ask !== 'none' && locked && !d.retaking && toConfirm().length) {
        // this sheet is done, others wait with a pick: confirm them from here too
        const batch = toConfirm()
        acts.append(h('button', { class: 'btn seal', title: t('confirmList', { list: batch.map(x => x.title).join(' · ') }), onclick: () => confirmAll() },
          h('span', { class: 'label' }, batch.length === 1 ? t('sealPick', { x: batch[0].title.length > 26 ? `${batch[0].title.slice(0, 25)}…` : batch[0].title }) : t('confirmAll', { n: batch.length }))))
      }
    }
    bar.append(msg, acts)
  }
  function letterOf(s, id) {
    if (id === '_other') return lang === 'fr' ? 'autre chose' : 'something else'
    const i = (s.options || []).findIndex(o => o.id === id)
    if (i < 0) return id
    const o = s.options[i]
    const name = o.name || o.label || id
    return `${String.fromCharCode(65 + i)} · ${name.length > 26 ? `${name.slice(0, 25)}…` : name}`
  }
  function resetTuned() {
    const s = sheetById(R.current)
    draft(s.id).tuned.clear()
    renderSheet()
    renderBar()
  }

  // ----------------------------------------------------------------- sending

  function buildAnswer(s, action) {
    const d = draft(s.id)
    const a = { sheet: s.id, action, round: s.round || 1 }
    if (action === 'seal' && d.pick.length) a.pick = s.kind === 'choice' && s.multi ? d.pick.slice() : d.pick[0]
    if (action === 'retake' && d.pick.length) a.pick = d.pick[0]
    if (a.pick !== undefined && [].concat(a.pick).includes('_other')) a.other = (d.other || '').trim()
    if (d.tuned.size && action !== 'ask') a.tuned = Array.from(d.tuned.values())
    if (d.notes.length && action !== 'ask') a.notes = d.notes.map(n => ({ option: n.option, on: n.on, x: round(n.x, 3), y: round(n.y, 3), text: n.text }))
    if (d.text.trim()) a.text = d.text.trim()
    if (action === 'retake' && d.steer) a.steer = d.steer
    if (R.instance && R.instance.answer) Object.assign(a, R.instance.answer(action) || {})
    return a
  }

  // What one click confirms: every open sheet with a pick, and the sheet in view when it asks for
  // an approval. Sheets the user has not decided on are left alone.
  function toConfirm() {
    return R.sheets.filter(x => {
      if (isLocked(x.id) || askOf(x) === 'none' || draft(x.id).retaking || awaitingTake(x)) return false
      const dd = draft(x.id)
      // the free answer counts once it holds words
      if (askOf(x) === 'pick') return dd.pick.length > 0 && (!dd.pick.includes('_other') || !!(dd.other || '').trim())
      return x.id === R.current
    })
  }
  async function confirmAll() {
    const list = toConfirm()
    if (!list.length) return
    const pairs = list.map(x => [x, buildAnswer(x, 'seal')])
    if (R.mode === 'static') return showCopy(pairs)
    for (const [x, a] of pairs) {
      let r
      try { r = await fetch('api/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) }) }
      catch (e) { return showCopy([[x, a]], String(e.message || e)) }
      if (r.status === 409) { await refresh(); return }
      if (!r.ok) return showCopy([[x, a]], await r.text())
      afterSend(x, 'seal', true)
    }
    if (list.some(x => x.id === R.current)) stampNow()
    renderCuts(); renderBar()
    await refresh()
  }

  async function send(action) {
    if (action === 'seal') return confirmAll()
    const s = sheetById(R.current)
    if (!s) return
    if (action === 'ask' && !draft(s.id).text.trim()) return
    const a = buildAnswer(s, action)
    if (R.mode === 'static') return showCopy([[s, a]])
    try {
      const r = await fetch('api/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) })
      // the agent redrew the sheet meanwhile: show the new round, the answer was not taken
      if (r.status === 409) { await refresh(); return }
      if (!r.ok) throw new Error(await r.text())
    } catch (e) {
      return showCopy([[s, a]], String(e.message || e))
    }
    afterSend(s, action)
    await refresh()
  }

  function afterSend(s, action, quiet) {
    const d = draft(s.id)
    d.text = ''
    if (action === 'retake') { d.retaking = false; d.steer = '' }
    if (action === 'seal') {
      R.status[s.id] = 'sealed'
      if (!quiet && s.id === R.current) stampNow()
    }
  }
  function stampNow() {
    renderSheet()
    const st = els.sheet.querySelector('.stamp')
    if (st) st.classList.add('press')
  }

  function answerText(s, a) {
    const lines = [`genjutsu room answer, sheet "${s.id}" (${s.kind})`, `action: ${a.action}`]
    if (a.pick) lines.push(`pick: ${[].concat(a.pick).map(p => `${p} (${optName(s, p)})`).join(', ')}`)
    if (a.other) lines.push(`something else: ${a.other}`)
    for (const x of a.tuned || []) lines.push(`tuned: ${x.label || x.path} ${x.from} -> ${x.to}`)
    for (const n of a.notes || []) lines.push(`note on ${n.on}${n.option ? ` (${n.option})` : ''}: ${n.text}`)
    if (a.steer) lines.push(`steer: ${a.steer}`)
    if (a.text) lines.push(`words: ${a.text}`)
    lines.push('', JSON.stringify(a))
    return lines.join('\n')
  }

  function showCopy(pairs, error) {
    const text = pairs.map(([s, a]) => answerText(s, a)).join('\n\n')
    const box = h('textarea', { class: 'field copy-box', readonly: true })
    box.value = text
    const btn = h('button', { class: 'btn act', onclick: async () => {
      try { await navigator.clipboard.writeText(text); btn.textContent = t('copied') } catch { box.select(); document.execCommand && document.execCommand('copy'); btn.textContent = t('copied') }
    } }, t('copy'))
    overlay(h('div', { class: 'panel' }, h('h2', null, t('copyTitle')), h('p', { class: 'muted' }, error ? `${error}. ${t('copyHelp')}` : t('copyHelp')), box, btn))
    box.focus(); box.select()
    for (const [s, a] of pairs) {
      if (a.action === 'seal') (R.answers[s.id] ||= []).push({ ...a, at: new Date().toISOString(), consumed: true })
      afterSend(s, a.action, true)
    }
    if (pairs.some(([s, a]) => a.action === 'seal' && s.id === R.current)) stampNow()
    renderChrome(); renderCuts(); renderBar()
  }

  // ----------------------------------------------------------------- overlays, help, theme

  function overlay(panel) {
    closeOverlay()
    const o = h('div', { class: 'overlay', onclick: e => { if (e.target === o) closeOverlay() } }, panel)
    panel.prepend(h('button', { class: 'iconbtn close', onclick: closeOverlay, 'aria-label': t('close') }, '×'))
    document.body.append(o)
    els.overlay = o
    return o
  }
  function closeOverlay() { if (els.overlay) { els.overlay.remove(); els.overlay = null } }
  R.overlay = overlay
  R.closeOverlay = closeOverlay

  function showHelp() {
    const extra = R.instance && R.instance.keys ? R.instance.keys : []
    const rows = [
      ...extra,
      ['1 - 8', lang === 'fr' ? 'choisir une option' : 'pick an option'],
      ['n', lang === 'fr' ? 'crayon bleu : épingler une note' : 'blue pencil: pin a note'],
      ['Ctrl / ⌘ + Enter', lang === 'fr' ? 'valider (toutes les feuilles choisies)' : 'confirm (every sheet with a pick)'],
      ['j  k', lang === 'fr' ? 'feuille suivante, précédente' : 'next, previous sheet'],
      ['d', lang === 'fr' ? 'détails techniques : courbes, timeline, valeurs' : 'technical details: curves, timeline, values'],
      ['t', lang === 'fr' ? 'thème clair ou sombre' : 'light or dark'],
      ['?', lang === 'fr' ? 'cette aide' : 'this help'],
      ['Esc', lang === 'fr' ? 'fermer, arrêter le crayon' : 'close, put the pencil down'],
    ]
    overlay(h('div', { class: 'panel' }, h('h2', null, t('help')),
      h('dl', { class: 'keys' }, rows.map(([k, v]) => [h('dt', null, k.split(/(\s+)/).map(p => (p.trim() ? h('kbd', null, p) : p))), h('dd', null, v)])),
      R.mode === 'live' && h('p', { class: 'muted', style: { marginTop: '16px', fontSize: '13px' } },
        h('button', { class: 'chip', onclick: () => { closeOverlay(); send('leave') } }, t('leave')))))
  }

  function toggleTheme() {
    const html = document.documentElement
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'
    html.setAttribute('data-theme', next)
    try { localStorage.setItem('genjutsu-room-theme', next) } catch {}
  }
  // Simple by default: the specimen, replay, slow motion, the choice. The curves, the timeline
  // and the values are one switch away, for whoever wants to tune by the number.
  function toggleDetail(force) {
    R.detail = force === undefined ? !R.detail : !!force
    document.documentElement.classList.toggle('simple', !R.detail)
    if (els.detailBtn) els.detailBtn.setAttribute('aria-pressed', String(R.detail))
    try { localStorage.setItem('genjutsu-room-detail', R.detail ? '1' : '0') } catch {}
    if (R.instance && R.instance.onDetail) R.instance.onDetail(R.detail)
  }
  R.toggleDetail = toggleDetail
  function initTheme() {
    let d = null
    try { d = localStorage.getItem('genjutsu-room-detail') } catch {}
    R.detail = d === '1'
    document.documentElement.classList.toggle('simple', !R.detail)
    let th = null
    try { th = localStorage.getItem('genjutsu-room-theme') } catch {}
    if (!th) th = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    document.documentElement.setAttribute('data-theme', th)
  }

  // ----------------------------------------------------------------- the blue pencil

  R.noting = false
  function noting(on) {
    // a sheet whose new take is on its way takes no note: it would belong to the take being replaced
    if (on && awaitingTake(sheetById(R.current))) return
    R.noting = !!on && !!els.sheet && !isLocked(R.current)
    if (els.sheet) els.sheet.classList.toggle('noting', R.noting)
    const b = els.bar && els.bar.querySelector('[aria-pressed][title="n"]')
    if (b) b.setAttribute('aria-pressed', R.noting ? 'true' : 'false')
  }
  function describe(el) {
    const tagged = el.closest('[data-note]')
    const optEl = el.closest('[data-option]')
    return {
      on: tagged ? tagged.getAttribute('data-note') : (el.tagName || 'sheet').toLowerCase(),
      option: optEl ? optEl.getAttribute('data-option') : undefined, anchor: tagged || el,
    }
  }
  function wireNotes(sheetEl, ctx) {
    const layer = sheetEl.querySelector('.notes-layer')
    layer.addEventListener('click', e => {
      if (!R.noting || e.target !== layer) return
      layer.style.pointerEvents = 'none'
      const under = document.elementFromPoint(e.clientX, e.clientY)
      layer.style.pointerEvents = ''
      if (!under || !sheetEl.contains(under)) return
      const { on, option, anchor } = describe(under)
      const r = anchor.getBoundingClientRect()
      const note = { on, option, x: clamp((e.clientX - r.left) / (r.width || 1), 0, 1), y: clamp((e.clientY - r.top) / (r.height || 1), 0, 1), text: '', anchor }
      editNote(note, true)
    })
  }
  function pinPos(note) {
    const sr = els.sheet.getBoundingClientRect()
    const anchor = note.anchor && note.anchor.isConnected ? note.anchor : els.sheet.querySelector(`[data-note="${CSS.escape(note.on)}"]`) || els.sheet
    const r = anchor.getBoundingClientRect()
    return { left: r.left - sr.left + note.x * r.width, top: r.top - sr.top + note.y * r.height }
  }
  function drawPins() {
    if (!els.sheet) return
    const layer = els.sheet.querySelector('.notes-layer')
    layer.querySelectorAll('.pin').forEach(p => p.remove())
    const d = draft(R.current)
    d.notes.forEach((n, i) => {
      const p = pinPos(n)
      layer.append(h('button', { class: 'pin', style: { left: `${p.left}px`, top: `${p.top}px` }, title: `${n.on}: ${n.text}`, onclick: e => { e.stopPropagation(); editNote(n, false) } }, String(i + 1)))
    })
  }
  function editNote(note, isNew) {
    const layer = els.sheet.querySelector('.notes-layer')
    layer.querySelectorAll('.pop').forEach(p => p.remove())
    const p = pinPos(note)
    const ta = h('textarea', { class: 'field', rows: '3', placeholder: t('notePh') })
    ta.value = note.text
    const d = draft(R.current)
    const save = () => {
      note.text = ta.value.trim()
      if (!note.text) { d.notes = d.notes.filter(n => n !== note) } else if (isNew && !d.notes.includes(note)) d.notes.push(note)
      pop.remove(); drawPins(); noting(false); renderBar()
    }
    const pop = h('div', { class: 'pop', style: { left: `${clamp(p.left - 20, 0, els.sheet.clientWidth - 290)}px`, top: `${p.top + 18}px` } },
      h('div', { class: 'on' }, note.on), ta,
      h('div', { class: 'row' },
        !isNew && h('button', { class: 'btn small', onclick: () => { d.notes = d.notes.filter(n => n !== note); pop.remove(); drawPins(); renderBar() } }, t('remove')),
        h('button', { class: 'btn small act', onclick: save }, t('save'))))
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save() } if (e.key === 'Escape') { e.stopPropagation(); pop.remove() } })
    pop.addEventListener('click', e => e.stopPropagation())
    layer.append(pop)
    ta.focus()
  }
  window.addEventListener('resize', () => drawPins())

  // ----------------------------------------------------------------- keyboard

  function onKey(e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName)
    if (e.key === 'Escape') { if (els.overlay) return closeOverlay(); if (R.noting) return noting(false) }
    if (typing || e.altKey) return
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); const b = els.bar.querySelector('.seal'); if (b && !b.disabled) confirmAll(); return }
    if (e.metaKey || e.ctrlKey) return
    if (els.overlay && e.key !== '?') return
    if (R.instance && R.instance.onKey && R.instance.onKey(e)) { e.preventDefault(); return }
    const s = sheetById(R.current)
    if (/^[1-8]$/.test(e.key) && s && Array.isArray(s.options) && !awaitingTake(s)) {
      const o = s.options[Number(e.key) - 1]
      if (o) { makeCtx(s).pick(o.id, s.kind === 'choice' && s.multi); e.preventDefault() }
      // the number after the last option goes to the free answer
      else if (s.kind === 'choice' && s.other !== false && Number(e.key) === s.options.length + 1) { const f = els.main.querySelector('.choiceopt.other input'); if (f && !f.disabled) { e.preventDefault(); f.focus() } }
      return
    }
    const i = R.sheets.findIndex(x => x.id === R.current)
    switch (e.key) {
      case '?': e.preventDefault(); return els.overlay ? closeOverlay() : showHelp()
      case 't': return toggleTheme()
      case 'd': return toggleDetail()
      case 'n': return noting(!R.noting)
      case 'j': if (R.sheets[i + 1]) go(R.sheets[i + 1].id); return
      case 'k': if (R.sheets[i - 1]) go(R.sheets[i - 1].id); return
    }
  }

  // ----------------------------------------------------------------- live updates

  function applyState(st) {
    const before = new Set(R.sheets.map(s => s.id))
    const sealedBefore = R.current ? statusOf(R.current) === 'sealed' : null
    const rounds = Object.fromEntries(R.sheets.map(s => [s.id, s.round]))
    R.sheets = st.sheets || []
    R.status = st.status || {}
    R.answers = st.answers || {}
    R.replies = st.replies || {}
    R.listening = st.listening || {}
    R.working = st.working || {}
    R.next = st.next || null
    if (st.now) R.skew = Date.parse(st.now) - Date.now()
    R.project = st.project || R.project
    // a new round: the old picks, values and notes belong to the old one
    for (const x of R.sheets) {
      if (rounds[x.id] === undefined || rounds[x.id] === x.round) continue
      R.drafts[x.id] = undefined
      if (x.id !== R.current) { R.seen[x.id] = false; toast(t('takeToast', { x: x.title }), () => { R.arrived = x.id; go(x.id) }) }
    }
    const added = R.sheets.filter(s => !before.has(s.id))
    const cur = sheetById(R.current)
    const curDone = !cur || ['sealed', 'retake', 'left'].includes(statusOf(cur.id))
    if (added.length && before.size) {
      const nx = added[added.length - 1]
      if (document.hidden) { R.unseenTitle += added.length; document.title = `(${R.unseenTitle}) ${R.baseTitle || document.title}` }
      // the sheet the user was waiting for comes in by itself; otherwise it is announced
      if (curDone) { R.arrived = nx.id; return go(nx.id, { force: true }) }
      toast(t('newToast', { x: nx.title }), () => { R.arrived = nx.id; go(nx.id) })
    }
    if (cur && rounds[cur.id] !== undefined && rounds[cur.id] !== cur.round) {
      // the agent redrew this sheet: start it again, the old draft no longer applies
      R.arrived = cur.id
      return go(cur.id, { force: true })
    }
    if (!R.current && R.sheets.length) return go(R.sheets[R.sheets.length - 1].id)
    // confirmed or reopened elsewhere (another tab, a change of mind): the sheet's lock and stamp follow
    if (cur && els.sheet && sealedBefore !== null && sealedBefore !== (statusOf(cur.id) === 'sealed')) {
      renderSheet(); updateWait(); renderCuts(); renderChrome(); renderBar()
      return
    }
    // a reply or an answer changed: redraw the thread only
    if (cur && els.sheet) {
      const old = els.sheet.querySelector('.thread') || els.sheet.querySelector('.notes-layer').previousElementSibling
      const fresh = renderThread(cur)
      if (old && old.classList.contains('thread')) old.replaceWith(fresh)
      else els.sheet.querySelector('.notes-layer').before(fresh)
    }
    updateWait()
    renderCuts()
    renderChrome()
    renderBar()
  }

  async function refresh() {
    if (R.mode !== 'live') return
    try {
      const r = await fetch('api/state', { cache: 'no-store' })
      if (r.ok) { R.connected = true; applyState(await r.json()) }
    } catch { R.connected = false; renderChrome() }
  }

  function connect() {
    let es
    try { es = new EventSource('api/events') } catch { return poll() }
    es.addEventListener('hello', () => { R.connected = true; refresh() })
    es.addEventListener('sheet', () => refresh())
    es.addEventListener('state', () => refresh())
    es.addEventListener('closed', () => { R.closed = true; R.listening = {}; renderChrome(); es.close(); comeBack() })
    es.onerror = () => { R.connected = false; renderChrome() }
  }
  function poll() { setInterval(refresh, 2000) }
  // A closed room may be started again (the agent restarts it): the page comes back to it by itself.
  function comeBack() {
    const t = setInterval(async () => {
      try {
        const r = await fetch('api/state', { cache: 'no-store' })
        if (!r.ok) return
        clearInterval(t)
        R.closed = false; R.connected = true
        applyState(await r.json())
        renderChrome()
        connect()
      } catch {}
    }, 2000)
  }

  // ----------------------------------------------------------------- start

  R.start = function start(boot) {
    initTheme()
    R.baseTitle = document.title
    document.addEventListener('visibilitychange', () => { if (!document.hidden && R.unseenTitle) { R.unseenTitle = 0; document.title = R.baseTitle } })
    R.mode = boot.mode || 'live'
    R.shot = !!boot.shot
    R.project = boot.project || ''
    const first = (boot.sheets || []).find(s => s.lang)
    lang = (first && WORDS[first.lang] && first.lang) || (navigator.language || 'en').slice(0, 2)
    if (!WORDS[lang]) lang = 'en'
    build()
    document.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', () => { const id = decodeURIComponent(location.hash.slice(1)); if (id) go(id) })
    if (R.mode === 'static') {
      R.connected = true
      // read the hash before applyState: drawing the newest sheet rewrites it
      const want = decodeURIComponent(location.hash.slice(1))
      applyState(boot)
      go(sheetById(want) ? want : (R.sheets[0] || {}).id, { force: true })
    } else {
      const want = decodeURIComponent(location.hash.slice(1))
      refresh().then(() => { if (want && sheetById(want)) go(want, { force: true }) })
      connect()
    }
  }
})()
