/* Easing, as the build will run it. Every easing a sheet names becomes a function of
   progress (to plot it) and a CSS timing function (to play it): a cubic-bezier stays one,
   anything else (a GSAP ease, a spring) is sampled into CSS linear(), so the page plays the
   curve the build will use, not a lookalike. */
(function () {
  'use strict'

  // Solves a CSS cubic-bezier for y at progress x: Newton, then bisection.
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
    const sx = t => ((ax * t + bx) * t + cx) * t
    const sy = t => ((ay * t + by) * t + cy) * t
    const dx = t => (3 * ax * t + 2 * bx) * t + cx
    return x => {
      if (x <= 0) return 0
      if (x >= 1) return 1
      let t = x
      for (let i = 0; i < 8; i++) {
        const e = sx(t) - x
        if (Math.abs(e) < 1e-6) return sy(t)
        const d = dx(t)
        if (Math.abs(d) < 1e-6) break
        t -= e / d
      }
      let lo = 0, hi = 1
      t = x
      for (let i = 0; i < 40; i++) {
        const v = sx(t)
        if (Math.abs(v - x) < 1e-6) break
        if (v < x) lo = t; else hi = t
        t = (lo + hi) / 2
      }
      return sy(t)
    }
  }

  const NAMED = {
    // CSS
    linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1],
    // Motion's named easings
    easein: [0.42, 0, 1, 1], easeout: [0, 0, 0.58, 1], easeinout: [0.42, 0, 0.58, 1],
    // SwiftUI's named curves (Animation.easeIn and friends use the CSS values)
    '.easein': [0.42, 0, 1, 1], '.easeout': [0, 0, 0.58, 1], '.easeinout': [0.42, 0, 0.58, 1], '.linear': [0, 0, 1, 1],
    // Jetpack Compose
    fastoutslowineasing: [0.4, 0, 0.2, 1], linearoutslowineasing: [0, 0, 0.2, 1], fastoutlinearineasing: [0.4, 0, 1, 1], lineareasing: [0, 0, 1, 1],
    // Material 3 motion tokens
    emphasizeddecelerate: [0.05, 0.7, 0.1, 1], emphasizedaccelerate: [0.3, 0, 0.8, 0.15], standard: [0.2, 0, 0, 1],
    standarddecelerate: [0, 0, 0, 1], standardaccelerate: [0.3, 0, 1, 1],
  }

  // GSAP's eases, written out from their definitions.
  const outOf = f => t => 1 - f(1 - t)
  const inOutOf = f => t => (t < 0.5 ? f(t * 2) / 2 : 1 - f((1 - t) * 2) / 2)
  function gsapBase(name, a, b) {
    switch (name) {
      case 'none': case 'linear': return t => t
      case 'power0': return t => t
      case 'power1': case 'quad': return t => t * t
      case 'power2': case 'cubic': return t => t * t * t
      case 'power3': case 'quart': return t => t * t * t * t
      case 'power4': case 'quint': case 'strong': return t => t * t * t * t * t
      case 'sine': return t => 1 - Math.cos((t * Math.PI) / 2)
      case 'expo': return t => (t === 0 ? 0 : Math.pow(2, 10 * (t - 1)))
      case 'circ': return t => 1 - Math.sqrt(Math.max(0, 1 - t * t))
      case 'back': { const s = a === undefined ? 1.70158 : a; return t => t * t * ((s + 1) * t - s) }
      case 'elastic': {
        const amp = Math.max(1, a === undefined ? 1 : a), period = b === undefined ? 0.3 : b
        const p1 = (2 * Math.PI) / period, p3 = (period / (2 * Math.PI)) * (Math.asin(1 / amp) || 0)
        // GSAP defines the out ease and derives the in ease from it
        const out = t => (t === 0 || t === 1 ? t : amp * Math.pow(2, -10 * t) * Math.sin((t - p3) * p1) + 1)
        return t => 1 - out(1 - t)
      }
      case 'bounce': {
        const out = t => {
          const n = 7.5625, d = 2.75
          if (t < 1 / d) return n * t * t
          if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
          if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
          return n * (t -= 2.625 / d) * t + 0.984375
        }
        return t => 1 - out(1 - t)
      }
    }
    return null
  }
  // "power2.out", "back.out(1.7)", "elastic.inOut(1, 0.4)", "expo", "Power2.easeOut"
  function gsap(str) {
    const m = /^([a-z0-9]+)(?:\.(in|out|inout|easein|easeout|easeinout))?\s*(?:\(([^)]*)\))?$/i.exec(str.trim())
    if (!m) return null
    const name = m[1].toLowerCase()
    const dir = (m[2] || 'out').toLowerCase().replace('ease', '')
    const args = (m[3] || '').split(',').map(s => parseFloat(s)).filter(n => !Number.isNaN(n))
    const base = gsapBase(name, args[0], args[1])
    if (!base) return null
    if (name === 'none' || name === 'linear' || name === 'power0') return base
    return dir === 'in' ? base : dir === 'inout' ? inOutOf(base) : outOf(base)
  }
  // Motion's function easings
  function motionNamed(str) {
    const k = str.toLowerCase()
    const back = gsapBase('back', 1.70158)
    const circ = gsapBase('circ')
    const table = {
      circin: circ, circout: outOf(circ), circinout: inOutOf(circ),
      backin: back, backout: outOf(back), backinout: inOutOf(back),
      anticipate: t => ((t *= 2) < 1 ? 0.5 * back(t) : 0.5 * (2 - Math.pow(2, -10 * (t - 1)))),
    }
    return table[k] || null
  }

  // A damped spring from rest at 0 to rest at 1, solved in closed form.
  // x(0) = 0, x'(0) = v (in units of the distance per second), x(inf) = 1.
  function springFn(k, c, m, v) {
    v = v || 0
    const w0 = Math.sqrt(k / m), z = c / (2 * Math.sqrt(k * m))
    if (z < 1) {
      const wd = w0 * Math.sqrt(1 - z * z)
      return s => 1 - Math.exp(-z * w0 * s) * (Math.cos(wd * s) + ((z * w0 - v) / wd) * Math.sin(wd * s))
    }
    if (Math.abs(z - 1) < 1e-9) return s => 1 - Math.exp(-w0 * s) * (1 + (w0 - v) * s)
    const wd = w0 * Math.sqrt(z * z - 1)
    const r1 = -z * w0 + wd, r2 = -z * w0 - wd
    // y = x - 1 = A e^(r1 s) + B e^(r2 s), with A + B = -1 and r1 A + r2 B = v
    const A = (v + r2) / (r1 - r2), B = -1 - A
    return s => 1 + A * Math.exp(r1 * s) + B * Math.exp(r2 * s)
  }
  // Normalises the four ways a sheet may write a spring to stiffness, damping, mass.
  function springParams(sp) {
    const m = sp.mass > 0 ? sp.mass : 1
    if (sp.stiffness > 0 && sp.damping >= 0 && sp.dampingRatio === undefined) return { k: sp.stiffness, c: sp.damping, m, from: 'stiffness / damping' }
    if (sp.response > 0 && sp.dampingFraction >= 0) {
      const k = Math.pow((2 * Math.PI) / sp.response, 2) * m
      return { k, c: (4 * Math.PI * sp.dampingFraction * m) / sp.response, m, from: 'SwiftUI response / dampingFraction' }
    }
    if (sp.dampingRatio >= 0 && sp.stiffness > 0) return { k: sp.stiffness, c: 2 * sp.dampingRatio * Math.sqrt(sp.stiffness * m), m, from: 'Compose dampingRatio / stiffness' }
    if (sp.duration > 0 && sp.bounce !== undefined) {
      // As SwiftUI's Spring(duration:bounce:): response = duration, dampingFraction = 1 - bounce
      // for a bounce of 0 or more, 1 / (1 + bounce) below it.
      const b = Math.max(-0.99, Math.min(0.99, sp.bounce))
      const frac = b >= 0 ? 1 - b : 1 / (1 + b)
      const k = Math.pow((2 * Math.PI) / sp.duration, 2) * m
      return { k, c: (4 * Math.PI * frac * m) / sp.duration, m, from: 'duration / bounce, read as SwiftUI does' }
    }
    return null
  }
  // When the spring is at rest: within 0.1% of the target and slow, for good.
  function settleSeconds(f) {
    const dt = 1 / 240
    let last = 10
    for (let s = 10; s > 0; s -= dt) {
      const near = Math.abs(f(s) - 1) < 0.001 && Math.abs(f(s + dt) - f(s)) / dt < 0.01
      if (!near) break
      last = s
    }
    return Math.min(10, Math.max(0.05, last))
  }

  function linearCSS(f, n) {
    n = n || 64
    const pts = []
    for (let i = 0; i <= n; i++) {
      const x = i / n
      pts.push(`${+f(x).toFixed(4)} ${+(x * 100).toFixed(2)}%`)
    }
    return `linear(${pts.join(', ')})`
  }

  // spec: a string, an array of four numbers, or {spring: {...}}. duration in ms or undefined.
  function parse(spec, durationMs) {
    if (Array.isArray(spec) && spec.length === 4 && spec.every(n => typeof n === 'number')) {
      const [a, b, c, d] = spec
      return { kind: 'bezier', p: [a, b, c, d], f: bezier(a, b, c, d), css: `cubic-bezier(${a}, ${b}, ${c}, ${d})`, label: `[${spec.join(', ')}]`, editable: true }
    }
    if (spec && typeof spec === 'object' && spec.spring) {
      const sp = springParams(spec.spring)
      if (!sp) return fallback(String(JSON.stringify(spec)))
      const fs = springFn(sp.k, sp.c, sp.m, spec.spring.velocity)
      const settle = settleSeconds(fs)
      const ms = durationMs || Math.round(settle * 1000)
      const total = ms / 1000
      const f = x => fs(x * total)
      let peak = 0
      for (let i = 0; i <= 200; i++) peak = Math.max(peak, f(i / 200))
      return {
        kind: 'spring', f, css: linearCSS(f, 96), spring: sp, settleMs: Math.round(settle * 1000), duration: ms,
        overshoot: Math.max(0, peak - 1), label: springLabel(spec.spring), editable: true,
        zeta: sp.c / (2 * Math.sqrt(sp.k * sp.m)),
      }
    }
    if (typeof spec !== 'string') return fallback(String(spec))
    // SwiftUI's named springs, as Apple defines them (duration 0.5 s)
    const swiftSpring = { smooth: 0, '.smooth': 0, snappy: 0.15, '.snappy': 0.15, bouncy: 0.3, '.bouncy': 0.3 }[spec.trim()]
    if (swiftSpring !== undefined) return Object.assign(parse({ spring: { duration: 0.5, bounce: swiftSpring } }, durationMs), { label: spec.trim() })
    const s = spec.trim()
    const key = s.toLowerCase().replace(/\s+/g, '')
    let m = /^cubic-bezier\(([^)]+)\)$/i.exec(s)
    if (m) {
      const p = m[1].split(',').map(Number)
      if (p.length === 4 && p.every(n => !Number.isNaN(n))) return { kind: 'bezier', p, f: bezier(...p), css: `cubic-bezier(${p.join(', ')})`, label: s, editable: true }
    }
    m = /^steps\((\d+)(?:,\s*(jump-start|jump-end|jump-none|jump-both|start|end))?\)$/i.exec(s)
    if (m) {
      const n = Number(m[1]), pos = (m[2] || 'end').toLowerCase()
      const f = x => {
        if (pos === 'start' || pos === 'jump-start') return Math.min(1, Math.ceil(x * n) / n)
        if (pos === 'jump-none') return Math.min(1, Math.floor(x * n) / (n - 1 || 1))
        if (pos === 'jump-both') return Math.min(1, Math.ceil(x * n) / (n + 1))
        return x >= 1 ? 1 : Math.floor(x * n) / n
      }
      return { kind: 'steps', f, css: s, label: s }
    }
    if (/^linear\(.+\)$/i.test(s)) return { kind: 'linear-fn', f: linearFnParse(s), css: s, label: s }
    const named = NAMED[key] || NAMED[key.replace(/^\./, '')]
    if (named) return { kind: 'bezier', p: named, f: bezier(...named), css: `cubic-bezier(${named.join(', ')})`, label: s, named: true, editable: true }
    const g = gsap(s) || motionNamed(s.replace(/[^a-z]/gi, ''))
    if (g) {
      let peak = 0, low = 0
      for (let i = 0; i <= 200; i++) { const v = g(i / 200); peak = Math.max(peak, v); low = Math.min(low, v) }
      return { kind: 'fn', f: g, css: linearCSS(g, 96), label: s, overshoot: Math.max(0, peak - 1), undershoot: Math.min(0, low) }
    }
    return fallback(s)
  }
  function fallback(s) {
    return { kind: 'unknown', f: t => t, css: 'linear', label: s, unknown: true }
  }
  function linearFnParse(s) {
    const body = s.slice(s.indexOf('(') + 1, s.lastIndexOf(')'))
    const stops = body.split(',').map(part => {
      const bits = part.trim().split(/\s+/)
      return { v: parseFloat(bits[0]), at: bits[1] ? parseFloat(bits[1]) / 100 : null }
    })
    stops.forEach((st, i) => { if (st.at === null) st.at = i === 0 ? 0 : i === stops.length - 1 ? 1 : null })
    for (let i = 1; i < stops.length - 1; i++) if (stops[i].at === null) {
      let j = i; while (stops[j].at === null) j++
      const a = stops[i - 1].at, b = stops[j].at
      for (let q = i; q < j; q++) stops[q].at = a + ((b - a) * (q - i + 1)) / (j - i + 1)
    }
    return x => {
      for (let i = 1; i < stops.length; i++) if (x <= stops[i].at) {
        const a = stops[i - 1], b = stops[i]
        const span = b.at - a.at || 1
        return a.v + ((b.v - a.v) * (x - a.at)) / span
      }
      return stops[stops.length - 1].v
    }
  }
  function springLabel(sp) {
    const parts = Object.entries(sp).filter(([, v]) => typeof v === 'number').map(([k, v]) => `${k} ${+v.toFixed(3)}`)
    return `spring(${parts.join(', ')})`
  }
  function fmtBezier(p) { return `cubic-bezier(${p.map(n => +(+n).toFixed(3)).join(', ')})` }

  window.Ease = { parse, bezier, linearCSS, springParams, springFn, settleSeconds, fmtBezier }
})()
