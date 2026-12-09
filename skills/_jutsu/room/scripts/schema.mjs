import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// The page's own easing parser, so an easing the page would not know is refused here.
const Ease = (() => {
  try {
    const ctx = { window: {} }
    vm.runInNewContext(readFileSync(new URL('../app/ease.js', import.meta.url), 'utf8'), ctx)
    return ctx.window.Ease
  } catch { return null }
})()

// What a sheet must hold for the room to draw it. Errors are sentences an agent can act on,
// each with the path of the field. references/sheets.md documents the same format.

export const KINDS = ['motion', 'variants', 'identity', 'system', 'directions', 'choice', 'compare', 'report']
const TRIGGERS = ['enter', 'exit', 'hover', 'press', 'loop', 'scroll']
const PRESETS = ['card', 'cards', 'list', 'button', 'heading', 'image', 'panel', 'toast', 'nav']
const PLATFORMS = ['web', 'compose', 'swiftui']
const STATUSES = ['pass', 'fail', 'warn', 'unverified', 'info']

const isObj = v => v && typeof v === 'object' && !Array.isArray(v)
const isStr = v => typeof v === 'string' && v.trim().length > 0
const isNum = v => typeof v === 'number' && Number.isFinite(v)

export function validateSheet(s) {
  const e = []
  if (!isObj(s)) return ['the sheet must be a JSON object']
  if (!isStr(s.id) || !/^[A-Za-z0-9][\w.-]{0,63}$/.test(s.id)) e.push('id: letters, digits, "-", "_" or ".", 64 at most, e.g. "thesis" or "variants-2"')
  if (!KINDS.includes(s.kind)) { e.push(`kind: one of ${KINDS.join(', ')}`); return e }
  if (!isStr(s.title)) e.push('title: a short title is required')
  for (const k of ['thesis', 'allowed', 'question', 'note', 'skill', 'lang']) if (s[k] !== undefined && typeof s[k] !== 'string') e.push(`${k}: a string`)
  if (s.platform !== undefined && !PLATFORMS.includes(s.platform)) e.push(`platform: one of ${PLATFORMS.join(', ')}`)
  if (s.ask !== undefined && !['pick', 'approve', 'none'].includes(s.ask)) e.push('ask: "pick", "approve" or "none"')
  // the words a retake offers, in place of the kind's own (a re-roll's registers, say)
  if (s.steers !== undefined && !(Array.isArray(s.steers) && s.steers.length <= 6 && s.steers.every(w => isStr(w) && w.length <= 24))) e.push('steers: up to six short words, e.g. ["plain", "safer", "bolder"]')
  if (s.source !== undefined && !(isObj(s.source) && isStr(s.source.from))) e.push('source: {"from": "<the tool the sheet was drawn from>", ...}')
  const check = {
    motion: motionSheet, variants: motionSheet, identity: identitySheet, system: systemSheet,
    directions: directionsSheet, choice: choiceSheet, compare: compareSheet, report: reportSheet,
  }[s.kind]
  check(s, e)
  return e
}

function options(s, e, min, each) {
  if (!Array.isArray(s.options) || s.options.length < min) { e.push(`options: an array of at least ${min}`); return }
  if (s.options.length > 8) e.push('options: 8 at most; a choice between more is not a choice')
  const ids = new Set()
  s.options.forEach((o, i) => {
    const p = `options[${i}]`
    if (!isObj(o)) return e.push(`${p}: an object`)
    if (!isStr(o.id) || !/^[\w.-]{1,40}$/.test(o.id)) e.push(`${p}.id: a short id, e.g. "a"`)
    else if (ids.has(o.id)) e.push(`${p}.id: "${o.id}" is used twice`)
    ids.add(o.id)
    each(o, p, e)
  })
}

function stage(st, p, e) {
  if (st === undefined) return
  if (!isObj(st)) return e.push(`${p}: an object`)
  if (st.preset !== undefined && !PRESETS.includes(st.preset)) e.push(`${p}.preset: one of ${PRESETS.join(', ')}`)
  if (st.preset === undefined && !isStr(st.html)) e.push(`${p}: a preset or your own html`)
  for (const k of ['html', 'css', 'label', 'background']) if (st[k] !== undefined && typeof st[k] !== 'string') e.push(`${p}.${k}: a string`)
  if (st.height !== undefined && (!isNum(st.height) || st.height < 80 || st.height > 900)) e.push(`${p}.height: pixels, 80 to 900`)
}

export function easingErrors(ez) {
  if (typeof ez === 'string') {
    if (!ez.trim()) return ['an easing']
    if (Ease && Ease.parse(ez).unknown) return [`easing "${ez}" is not one the room knows: write the curve, as cubic-bezier(...), linear(...) or {"spring": {...}}`]
    return []
  }
  if (Array.isArray(ez)) return ez.length === 4 && ez.every(isNum) ? [] : ['easing: four numbers, as cubic-bezier takes them']
  if (isObj(ez) && isObj(ez.spring)) {
    const sp = ez.spring
    const forms = [
      ['stiffness', 'damping'], ['response', 'dampingFraction'], ['dampingRatio', 'stiffness'], ['duration', 'bounce'],
    ]
    if (!forms.some(f => f.every(k => isNum(sp[k])))) return ['spring: {stiffness, damping, mass?} (Motion, CSS-like), {response, dampingFraction} (SwiftUI), {dampingRatio, stiffness} (Compose) or {duration, bounce} (seconds; Motion, SwiftUI)']
    return []
  }
  return ['easing: a CSS easing, a GSAP ease name, or {"spring": {...}}']
}

function track(t, p, e) {
  if (!isObj(t)) return e.push(`${p}: an object`)
  if (!isStr(t.name)) e.push(`${p}.name: what moves, in a few words`)
  if (t.trigger !== undefined && !TRIGGERS.includes(t.trigger)) e.push(`${p}.trigger: one of ${TRIGGERS.join(', ')}`)
  const hasKf = Array.isArray(t.keyframes) && t.keyframes.length >= 2
  if (!hasKf && !(isObj(t.from) || isObj(t.to))) e.push(`${p}: "from" and "to" (CSS properties), or "keyframes" (two or more)`)
  if (t.keyframes !== undefined && !hasKf) e.push(`${p}.keyframes: an array of two or more objects`)
  const spring = isObj(t.easing) && t.easing.spring
  if (!spring && !(isNum(t.duration) && t.duration > 0 && t.duration <= 20000)) e.push(`${p}.duration: milliseconds, a number above 0 (a spring may omit it)`)
  for (const k of ['delay', 'stagger']) if (t[k] !== undefined && !(isNum(t[k]) && t[k] >= 0 && t[k] <= 20000)) e.push(`${p}.${k}: milliseconds, 0 or more`)
  if (t.staggerFrom !== undefined && !['start', 'end', 'center'].includes(t.staggerFrom)) e.push(`${p}.staggerFrom: start, end or center`)
  if (t.easing === undefined) e.push(`${p}.easing: required, the exact value the build will use`)
  else for (const x of easingErrors(t.easing)) e.push(`${p}.${x.startsWith('easing') ? x : `easing ${x}`}`)
  if (t.target !== undefined && typeof t.target !== 'string') e.push(`${p}.target: a CSS selector inside the stage`)
  if (t.reduced !== undefined && !(t.reduced === 'instant' || t.reduced === 'same' || isObj(t.reduced))) e.push(`${p}.reduced: "instant", "same", or {from, to, duration}`)
}

function tracks(list, p, e) {
  if (!Array.isArray(list) || !list.length) return e.push(`${p}: an array of at least one track`)
  if (list.length > 12) e.push(`${p}: 12 tracks at most`)
  list.forEach((t, i) => track(t, `${p}[${i}]`, e))
}

function motionSheet(s, e) {
  stage(s.stage, 'stage', e)
  if (s.options !== undefined || s.kind === 'variants') {
    options(s, e, 2, (o, p, e) => {
      if (!isStr(o.name)) e.push(`${p}.name: required`)
      stage(o.stage, `${p}.stage`, e)
      if (!s.stage && !o.stage) e.push(`${p}.stage: required when the sheet has no shared stage`)
      tracks(o.tracks, `${p}.tracks`, e)
    })
  } else {
    if (!s.stage) e.push('stage: required (a preset or your own html)')
    tracks(s.tracks, 'tracks', e)
  }
}

function colour(v) { return typeof v === 'string' && /^(#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\(|oklch\(|oklab\(|lab\(|lch\(|color\()/.test(v.trim()) }

function palette(list, p, e) {
  if (!Array.isArray(list) || !list.length) return e.push(`${p}: an array of colours`)
  list.forEach((c, i) => {
    if (!isObj(c)) return e.push(`${p}[${i}]: {"name", "value", "role"}`)
    if (!colour(c.value)) e.push(`${p}[${i}].value: a CSS colour (hex, rgb(), hsl(), oklch())`)
    if (!isStr(c.name)) e.push(`${p}[${i}].name: required`)
  })
}

function face(f, p, e) {
  if (!isObj(f)) return e.push(`${p}: {"family", "weight", "source"}`)
  if (!isStr(f.family)) e.push(`${p}.family: the face's name`)
  if (f.source !== undefined && !['google', 'local', 'system', 'file'].includes(f.source)) e.push(`${p}.source: google, local, system or file`)
}

function html(v, p, e) {
  if (v === undefined) return
  if (!isObj(v) || !(isStr(v.html) || isStr(v.image))) return e.push(`${p}: {"html", "css"} or {"image"}`)
  // the page it is drawn as: its width, the whole page's height, the frame's shape
  if (v.width !== undefined && !(Number.isFinite(v.width) && v.width >= 240 && v.width <= 3840)) e.push(`${p}.width: pixels, 240 to 3840`)
  if (v.height !== undefined && !(Number.isFinite(v.height) && v.height >= 200 && v.height <= 8000)) e.push(`${p}.height: the whole page in pixels, 200 to 8000`)
  if (v.file !== undefined && !isStr(v.file)) e.push(`${p}.file: the html file the first viewport is read from again on every post`)
  if (v.aspect !== undefined && !(isStr(v.aspect) && /^\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/.test(v.aspect))) e.push(`${p}.aspect: like "16 / 9"`)
}

function identitySheet(s, e) {
  const list = s.options || [s]
  if (s.options !== undefined) options(s, e, 1, () => {})
  list.forEach((o, i) => {
    const p = s.options ? `options[${i}]` : ''
    const at = k => (p ? `${p}.${k}` : k)
    if (s.options && !isStr(o.name)) e.push(`${at('name')}: required`)
    palette(o.palette, at('palette'), e)
    if (o.type !== undefined) {
      if (!isObj(o.type)) e.push(`${at('type')}: {"display", "body", "scale"}`)
      else {
        for (const k of ['display', 'body', 'mono']) if (o.type[k] !== undefined) face(o.type[k], at(`type.${k}`), e)
        if (o.type.scale !== undefined && !(Array.isArray(o.type.scale) && o.type.scale.every(x => isObj(x) && isNum(x.size)))) e.push(`${at('type.scale')}: [{"name", "size" (px)}]`)
      }
    }
    html(o.sample, at('sample'), e)
  })
}

function systemSheet(s, e) {
  if (!isObj(s.tokens) && !Array.isArray(s.components)) e.push('tokens or components: a system shows at least one')
  if (s.tokens !== undefined) {
    if (!isObj(s.tokens)) e.push('tokens: an object of groups')
    else {
      if (s.tokens.color !== undefined) palette(s.tokens.color, 'tokens.color', e)
      for (const k of ['space', 'radius', 'shadow', 'type', 'motion']) if (s.tokens[k] !== undefined && !Array.isArray(s.tokens[k])) e.push(`tokens.${k}: an array`)
      ;(s.tokens.motion || []).forEach((m, i) => {
        if (!isObj(m)) return e.push(`tokens.motion[${i}]: {"name", "duration", "easing"}`)
        if (m.easing !== undefined) for (const x of easingErrors(m.easing)) e.push(`tokens.motion[${i}].${x}`)
      })
    }
  }
  if (s.themes !== undefined && !(isObj(s.themes) && Object.values(s.themes).every(isObj))) e.push('themes: {"light": {"--var": "value"}, "dark": {...}}')
  else if (s.themes) for (const [tn, vars] of Object.entries(s.themes)) for (const [k, v] of Object.entries(vars)) {
    if (!/^(--)?[A-Za-z0-9_-]{1,64}$/.test(k)) e.push(`themes.${tn}: "${k}" is not a custom property name, e.g. "--bg"`)
    if (typeof v !== 'string' && !isNum(v)) e.push(`themes.${tn}.${k}: a CSS value`)
    else if (/[<>{};]/.test(String(v))) e.push(`themes.${tn}.${k}: a value only, without < > { } or ;`)
  }
  if (s.components !== undefined) {
    if (!Array.isArray(s.components)) e.push('components: an array')
    else s.components.forEach((c, i) => {
      if (!isObj(c) || !isStr(c.name) || !isStr(c.html)) e.push(`components[${i}]: {"name", "html", "css", "states"}`)
      else if (c.states !== undefined && !(Array.isArray(c.states) && c.states.every(x => isStr(x) && /^[A-Za-z][\w-]{0,30}$/.test(x)))) e.push(`components[${i}].states: names such as default, hover, focus, active, disabled`)
    })
  }
}

function directionsSheet(s, e) {
  options(s, e, 2, (o, p, e) => {
    if (!isStr(o.name)) e.push(`${p}.name: required`)
    if (!isStr(o.thesis)) e.push(`${p}.thesis: the visual thesis in one sentence`)
    if (o.palette !== undefined && !(Array.isArray(o.palette) && o.palette.every(c => colour(isObj(c) ? c.value : c)))) e.push(`${p}.palette: colours, or {"name", "value"}`)
    html(o.viewport, `${p}.viewport`, e)
    if (o.kicker !== undefined && !(isStr(o.kicker) && o.kicker.length <= 60)) e.push(`${p}.kicker: one short line above the name, 60 characters at most`)
    if (o.quiet !== undefined && typeof o.quiet !== 'boolean') e.push(`${p}.quiet: true draws the card stepped back, compact`)
    if (o.inspiration !== undefined && !(Array.isArray(o.inspiration) && o.inspiration.length <= 3 && o.inspiration.every(x => isObj(x) && isStr(x.image) && (x.label === undefined || isStr(x.label))))) e.push(`${p}.inspiration: up to three {"image", "label"}, shown small and labelled, never as the build`)
    for (const k of ['kept', 'risk', 'world', 'motion', 'allowed', 'type', 'story', 'details']) if (o[k] !== undefined && typeof o[k] !== 'string') e.push(`${p}.${k}: a string`)
    if (o.facts !== undefined && !(Array.isArray(o.facts) && o.facts.length <= 12 && o.facts.every(x => isObj(x) && isStr(x.label) && isStr(x.text)))) e.push(`${p}.facts: up to twelve {"label", "text"}`)
  })
  if (s.canon !== undefined && !(s.options || []).some(o => o.id === s.canon)) e.push('canon: the id of one option')
}

function choiceSheet(s, e) {
  if (!isStr(s.question)) e.push('question: required')
  options(s, e, 2, (o, p, e) => {
    if (!isStr(o.label)) e.push(`${p}.label: required`)
    html(o.visual, `${p}.visual`, e)
  })
  if (s.multi !== undefined && typeof s.multi !== 'boolean') e.push('multi: true or false')
  if (s.other !== undefined && typeof s.other !== 'boolean') e.push('other: true or false (the free answer the page adds last; false to leave it out)')
  if (Array.isArray(s.options) && s.options.some(o => isObj(o) && o.id === '_other')) e.push('options: the id "_other" is the free answer\'s own')
}

function shot(v, p, e) {
  if (!isObj(v) || !(isStr(v.image) || isStr(v.html) || isStr(v.video))) e.push(`${p}: {"image"} (a file path), {"video"} or {"html", "css"}`)
}

function compareSheet(s, e) {
  if (!Array.isArray(s.pairs) || !s.pairs.length) return e.push('pairs: [{"label", "before", "after"}]')
  s.pairs.forEach((pr, i) => {
    if (!isObj(pr)) return e.push(`pairs[${i}]: an object`)
    shot(pr.before, `pairs[${i}].before`, e)
    shot(pr.after, `pairs[${i}].after`, e)
  })
}

function reportSheet(s, e) {
  if (!Array.isArray(s.sections) || !s.sections.length) return e.push('sections: [{"title", "items"}]')
  s.sections.forEach((sec, i) => {
    if (!isObj(sec) || !isStr(sec.title) || !Array.isArray(sec.items)) return e.push(`sections[${i}]: {"title", "items": [...]}`)
    sec.items.forEach((it, j) => {
      if (typeof it === 'string') return
      if (!isObj(it) || !isStr(it.label)) e.push(`sections[${i}].items[${j}]: a string, or {"label", "status", "detail", "file", "line"}`)
      else if (it.status !== undefined && !STATUSES.includes(it.status)) e.push(`sections[${i}].items[${j}].status: one of ${STATUSES.join(', ')}`)
    })
  })
}
