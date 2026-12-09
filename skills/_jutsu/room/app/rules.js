/* The room's rules that need no page: what a sheet asks for, which sheet a fresh page opens on,
   and how a stage's CSS reaches the shadow root it is drawn in. Loaded by the page before
   core.js, and by room.mjs --self-test, which runs them without a browser. */
(function () {
  'use strict'

  function askOf(s) {
    if (s.ask) return s.ask
    if (s.kind === 'report') return 'none'
    if (s.kind === 'choice' || s.kind === 'directions' || s.kind === 'variants') return 'pick'
    if (Array.isArray(s.options) && s.options.length > 1) return 'pick'
    return 'approve'
  }

  // A page opened with no sheet in its address starts where the user has something to do: the
  // first sheet still waiting for an answer, in the order the agent posted them; else the first.
  // Opening on the newest one skipped the identity when the motion was posted right after it.
  const DONE = ['sealed', 'retake', 'left']
  function openingSheet(sheets, status) {
    const list = sheets || []
    const st = id => { const v = (status || {})[id]; return typeof v === 'string' ? v : 'open' }
    const waiting = list.find(s => askOf(s) !== 'none' && !DONE.includes(st(s.id)))
    return (waiting || list[0] || {}).id
  }

  // A stage is drawn in a shadow root: there is no html, no body and no :root in it, so a rule
  // written for them, as a mockup's page would be, applied to nothing, and the stage lost its
  // background and its face in silence. Such a selector is rewritten to the shadow host, which
  // the stage fills: what it paints and what it passes down (background, color, the face, custom
  // properties) apply; the host's box stays the room's (room.css). "body > x" keeps its meaning
  // through the wrapper the stage's markup sits in.
  function hostSelector(sel, wrap) {
    const m = /^(\s*)(?:html(?![\w-])\s*>?\s*)?(html|body|:root)(?![\w-])([^\s>+~]*)([\s\S]*)$/i.exec(sel)
    if (!m) return sel
    const comp = m[3], cut = comp.indexOf('::')
    const inner = cut < 0 ? comp : comp.slice(0, cut), pseudo = cut < 0 ? '' : comp.slice(cut)
    let rest = m[4]
    if (wrap && /^\s*>/.test(rest) && !pseudo) rest = ` > .${wrap}${rest}`
    return `${m[1]}:host${inner ? `(${inner})` : ''}${pseudo}${rest}`
  }
  function hostCSS(css, wrap) {
    return String(css || '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[{};])([^{};@]*)\{/g, (_, lead, sel) => `${lead}${sel.split(',').map(x => hostSelector(x, wrap)).join(',')}{`)
  }

  const api = { askOf, openingSheet, hostCSS }
  if (typeof window !== 'undefined') window.RoomRules = api
})()
