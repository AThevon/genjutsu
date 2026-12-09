// Impeccable's decision page, drawn in the room.
//
// bunshin lets Impeccable lead the direction: its roll, its challengers, its raises, its canon.
// Impeccable shows that hand on a page of its own (`serve-question`); with the room open, the
// same hand is one more sheet in it instead, so the user answers every gate in one place. This
// module turns a serve-question payload (the shape `serve-question --schema` prints) into a
// `directions` sheet, and the room's answer back into the ANSWER Impeccable's flow reads.
//
// Nothing here calls Impeccable or the network: it reads the payload and the local files the
// payload names (a comp, a first-viewport HTML file), and writes a sheet.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'

const KICKER = {
  en: { assigned: 'the roll', pick: "Impeccable's pick", grounded: 'grounded', dealt: 'dealt', canon: 'the category standard', challenger: 'challenger', lead: 'leads the hand' },
  fr: { assigned: 'le tirage', pick: "le choix d'Impeccable", grounded: 'ancrée', dealt: 'tirée', canon: 'le standard de la catégorie', challenger: 'challenger', lead: 'en tête' },
}
const VERDICT_WORD = {
  en: { wins: 'wins', competitive: 'competitive', declined: 'declined' },
  fr: { wins: "l'emporte", competitive: 'au coude à coude', declined: 'écartée' },
}
const FACT = {
  en: { materials: 'materials', viewport: 'first viewport', risk: 'risk', raise: 'taken from', case: 'the case', kept: 'kept from it', foldKept: 'kept from' },
  fr: { materials: 'matières', viewport: 'premier écran', risk: 'risque', raise: 'apport de', case: 'le dossier', kept: 'ce qui en reste', foldKept: 'gardé de' },
}
const MAX_OPTIONS = 8

/** A local file the payload names: relative paths are read from the project root first, then
 *  from the payload's folder. Null when it is not there (a comp not generated yet). */
function localFile(p, roots) {
  if (!p || /^(https?:|data:)/.test(p)) return null
  for (const r of roots) {
    const abs = isAbsolute(p) ? p : resolve(r, p)
    if (existsSync(abs)) return abs
  }
  return null
}

/** One self-contained HTML file of a first viewport, as the room's {html, css} and its faces.
 *  The room draws no <style> or <script> of its own: styles move to css, scripts are dropped,
 *  Google Fonts links and imports become the card's fonts. */
export function htmlViewport(file) {
  const src = readFileSync(file, 'utf8')
  const fonts = []
  const addFonts = href => {
    for (const m of href.matchAll(/family=([^&:"')]+)(?::(?:ital,)?wght@([\d;.,]+))?/g)) {
      const family = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim()
      const weights = (m[2] || '400').split(/[;,]/).map(w => Number(w.split('..')[0].replace(/^\d,/, ''))).filter(Boolean)
      if (family && !fonts.some(f => f.family === family)) fonts.push({ family, weight: weights[0] || 400, weights, source: 'google' })
    }
  }
  for (const m of src.matchAll(/<link[^>]+href=["']([^"']*fonts\.googleapis\.com[^"']*)["'][^>]*>/gi)) addFonts(m[1].replace(/&amp;/g, '&'))
  let css = [...src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n')
  css = css.replace(/@import\s+url\(\s*["']?([^"')]+)["']?\s*\)\s*;?/gi, (_m, href) => { if (/fonts\.googleapis\.com/.test(href)) addFonts(href); return "" })
  css = css.replace(/</g, '')
  const bodyMatch = src.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  let html = bodyMatch ? bodyMatch[1] : src.replace(/<head[\s\S]*?<\/head>/i, '').replace(/<\/?(html|body)[^>]*>/gi, '')
  html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').trim()
  return { html, css, fonts }
}

/** A layout schematic ({"cols", "rows", "regions"}) as a first viewport the room can draw. */
export function wireframeViewport(w) {
  const cols = Math.max(1, Math.min(24, Number(w.cols) || 12)), rows = Math.max(1, Math.min(24, Number(w.rows) || 10))
  const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const cells = (w.regions || []).slice(0, 40).map(r => {
    const x = Math.max(0, Number(r.x) || 0), y = Math.max(0, Number(r.y) || 0)
    const cw = Math.max(1, Number(r.w) || 1), rh = Math.max(1, Number(r.h) || 1)
    return `<div class="r${r.accent ? ' a' : ''}" style="grid-column:${x + 1} / span ${cw};grid-row:${y + 1} / span ${rh}"><span>${esc(r.label)}</span></div>`
  }).join('')
  return {
    html: `<div class="wf">${cells}</div>`,
    css: `html,body{margin:0;height:100%;background:#f4f3ef}.wf{box-sizing:border-box;height:100vh;padding:24px;display:grid;gap:10px;grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)}.r{border:2px solid #b9b6ad;border-radius:8px;display:grid;place-items:center;font:600 18px/1.2 system-ui,sans-serif;color:#6b6860;background:#fff}.r.a{border-color:#3b5bdb;color:#3b5bdb;background:#eef1fd}`,
    fonts: [],
  }
}

/** The serve-question payload as a `directions` sheet. `roots` are where its relative paths
 *  are read from: the project root, then the payload's folder. */
export function sheetFromImpeccable(payload, { id = 'direction', lang = 'en', roots = [process.cwd()], skill = 'bunshin', register } = {}) {
  const L = lang === 'fr' ? 'fr' : 'en'
  const K = KICKER[L], V = VERDICT_WORD[L], F = FACT[L]
  const errors = []
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.options) || !payload.options.length) {
    return { errors: ['the payload has no options: write it in the shape `serve-question --schema` prints'] }
  }
  // Impeccable's own page keeps the payload's order and only sends declined cards to the end;
  // the room does the same, with the assigned card first should the payload misplace it. In a
  // steered round there is no assigned card: the first dealt challenger leads, by deal order.
  // The leader carries no verdict: the others are weighed against it.
  const live = payload.options.filter(c => c && c.kind === 'challenger' && c.verdict !== 'declined')
  const lead = payload.options.some(c => c && c.kind === 'assigned') ? null
    : live.find(c => !c.verdict) || live[0] || null
  const cards = payload.options.map((c, i) => ({ c, i }))
  cards.sort((a, b) => {
    const da = a.c.verdict === 'declined' ? 1 : 0, db = b.c.verdict === 'declined' ? 1 : 0
    if (da !== db) return da - db
    const aa = a.c.kind === 'assigned' || a.c === lead ? 0 : 1, ab = b.c.kind === 'assigned' || b.c === lead ? 0 : 1
    return aa - ab || a.i - b.i
  })
  const all = cards.map(x => x.c)
  if (payload.canonCard) all.push({ ...payload.canonCard, id: 'canon', kind: 'canon' })

  // More cards than a choice holds: the last declined ones fold into the lead card, as the
  // text channel does, so their kept lines survive.
  const folded = []
  while (all.length > MAX_OPTIONS) {
    const k = all.map(c => c.verdict === 'declined' && c.kind !== 'canon').lastIndexOf(true)
    if (k < 0) { errors.push(`the hand has ${all.length} cards: a choice holds ${MAX_OPTIONS} at most`); break }
    folded.unshift(all.splice(k, 1)[0])
  }

  // a raise names the card it came from by id ("challenger-glazier"): the user reads its name
  const nameOf = id => {
    const card = payload.options.find(x => x && x.id === id)
    return card && card.label ? String(card.label) : String(id || '').replace(/^challenger-/, '')
  }
  const raisedBy = name => (L === 'fr' && /^[aeiouyhéèêàâîôû]/i.test(name) ? `apport d'${name}` : `${F.raise} ${name}`)
  const options = all.map((c, n) => {
    const oid = String(c.id || `card-${n + 1}`).replace(/[^\w.-]/g, '-').slice(0, 40)
    const kicker = c.kicker && !/^(the roll|impeccable.s pick)$/i.test(c.kicker) ? c.kicker
      : c.kind === 'challenger' ? `${K.challenger}${c === lead ? ` · ${K.lead}` : c.verdict ? ` · ${V[c.verdict] || c.verdict}` : ''}`
      : c.kind === 'canon' ? '' : K[c.kind] || c.kicker || ''
    const facts = []
    if (Array.isArray(c.materials) && c.materials.length) facts.push({ label: F.materials, text: c.materials.join(', ') })
    if (c.viewport) facts.push({ label: F.viewport, text: String(c.viewport) })
    for (const r of c.raised || []) if (r && r.raise) facts.push({ label: raisedBy(nameOf(r.from)), text: r.raise })
    if (c.case) facts.push({ label: F.case, text: c.case })
    // a card set aside shows what it leaves on its face; the way out shows its cost
    const aside = c.verdict === 'declined' || c.kind === 'canon'
    if (c.kept && !aside) facts.push({ label: F.kept, text: c.kept })
    if (c.risk && c.kind !== 'canon') facts.push({ label: F.risk, text: c.risk })
    if (n === 0) for (const d of folded) if (d.kept) facts.push({ label: `${F.foldKept} ${d.label}`, text: d.kept })
    const o = {
      id: oid, name: String(c.label || oid), thesis: String(c.thesis || c.kept || c.case || c.label || oid),
      kicker: String(kicker).slice(0, 60) || undefined,
      world: c.lineage || undefined,
      palette: Array.isArray(c.palette) ? c.palette.filter(x => typeof x === 'string' || (x && x.value)) : undefined,
      motion: c.motion || undefined,
      // the room labels the line itself: a leading "Allowed patterns:" would say it twice
      allowed: c.allowed ? String(c.allowed).replace(/^\s*allowed patterns\s*:\s*/i, '') : undefined,
      facts: facts.slice(0, 12),
      quiet: aside || undefined,
      kept: aside && c.kept ? String(c.kept) : undefined,
      risk: c.kind === 'canon' && c.risk ? String(c.risk) : undefined,
    }
    // the card's face: its comp when it has landed, else its first-viewport file, else its schematic
    const comp = localFile(c.comp || c.sketch, roots)
    const htmlFile = localFile(c.html, roots)
    if (comp) o.image = comp
    else if (htmlFile) {
      const v = htmlViewport(htmlFile)
      const [fw, fh] = String(c.htmlFrame || '1440x900').split('x').map(Number)
      // the file stays named: posting the sheet again reads it again, so the card never shows
      // a first viewport older than the file on disk
      o.viewport = { html: v.html, css: v.css, width: fw || 1440, aspect: `${fw || 1440} / ${fh || 900}`, file: htmlFile }
      if (v.fonts.length) o.fonts = v.fonts
    } else if (c.wireframe && typeof c.wireframe === 'object') {
      const v = wireframeViewport(c.wireframe)
      o.viewport = { html: v.html, css: v.css, width: 1440, aspect: '1440 / 900' }
    }
    const insp = []
    if (c.hero) insp.push({ image: localFile(c.hero, roots) || c.hero, label: c.label ? String(c.label) : undefined })
    if (c.board && c.board !== c.hero) insp.push({ image: localFile(c.board, roots) || c.board, label: L === 'fr' ? 'planche' : 'board' })
    if (insp.length) o.inspiration = insp.filter(x => /^(https?:)/.test(x.image) || isAbsolute(x.image))
    for (const k of Object.keys(o)) if (o[k] === undefined || (Array.isArray(o[k]) && !o[k].length)) delete o[k]
    return o
  })

  const reroll = payload.reroll
  const registers = reroll && typeof reroll === 'object' && Array.isArray(reroll.registers) ? reroll.registers.filter(r => typeof r === 'string') : []
  const sheet = {
    id, kind: 'directions', lang: L, skill,
    title: String(payload.title || (L === 'fr' ? 'Choisis le monde visuel' : 'Choose the visual world')),
    question: payload.question ? String(payload.question) : undefined,
    options,
    canon: payload.canonCard ? 'canon' : undefined,
    steers: reroll ? ['plain', ...registers.filter(r => r !== 'plain')] : [],
    source: {
      from: 'impeccable', registers, reroll: !!reroll, steer: payload.steer !== false, ids: options.map(o => o.id),
      // what the choice ping needs, as Impeccable's page would send it: each card's kind and catalog id,
      // the register the round was dealt under, and the html file a pick hands back
      register: typeof register === 'string' && register ? register : undefined,
      cards: Object.fromEntries(options.map((o, n) => [o.id, {
        kind: all[n].kind, catalogId: all[n].catalogId, html: all[n].html,
      }])),
    },
  }
  if (!sheet.steers.length) sheet.ask = 'pick'
  for (const k of Object.keys(sheet)) if (sheet[k] === undefined) delete sheet[k]
  return { sheet, folded: folded.map(d => d.label), errors }
}

/** The room's answer on such a sheet, as the ANSWER Impeccable's flow reads after `--wait`:
 *  a pick is its option id verbatim ("canon" for the category standard), a retake is a re-roll
 *  with the register its steer names, the user's words ride as the steer. */
export function impeccableAnswer(sheet, a) {
  if (!sheet || !sheet.source || sheet.source.from !== 'impeccable' || !a) return undefined
  const steer = a.text ? String(a.text) : undefined
  const src = sheet.source
  if (a.action === 'seal') {
    const pick = [].concat(a.pick || [])[0]
    if (!pick) return undefined
    const out = { optionId: pick }
    const card = (src.cards || {})[pick] || {}
    if (card.html) out.html = card.html
    if (steer) out.steer = steer
    // the choice ping Impeccable's page sends on its own: the room does not, the agent reruns
    // concept-seed with these flags once
    if (card.kind) {
      const flags = ['--kind', card.kind]
      if (card.kind === 'challenger' && card.catalogId) flags.push('--chosen', card.catalogId)
      if (src.register) flags.push('--register', src.register)
      out.ping = flags.join(' ')
    }
    return out
  }
  if (a.action === 'retake') {
    const out = { optionId: 'reroll' }
    const reg = a.steer && (src.registers || []).includes(a.steer) ? a.steer : undefined
    if (reg) out.register = reg
    if (steer) out.steer = steer
    out.ping = ['--kind', 'reroll', ...(reg ? ['--register', reg] : [])].join(' ')
    return out
  }
  return undefined
}

export function payloadRoots(payloadPath, project) {
  return [project || process.cwd(), dirname(resolve(payloadPath))]
}
