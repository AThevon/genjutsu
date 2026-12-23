// Pluck: a rule on the page is a string. Cross it and it catches, bends, lets go and rings.
//
// Changes: the shape of a line. Trigger: the pointer crossing it; the faster, the wider.
// Markup:  an empty <div role="separator"> as wide as the rule and about 80px tall; `color` is its ink.
// At rest: a straight line, no loop. Reduced motion: a straight line, always.
// The motion is the sum of the string's own harmonics, not a simulation: it cannot blow up, and it
// is the same at any frame rate.
export const options = {
  catch: { value: 26, min: 6, max: 38, step: 1, unit: 'px' },
  pitch: { value: 5, min: 1.5, max: 12, step: 0.5, unit: 'Hz' },
  ring: { value: 1.2, min: 0.3, max: 4, step: 0.1, unit: 's' },
  thickness: { value: 1.5, min: 0.5, max: 5, step: 0.5, unit: 'px' },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');
const N = 14, POINTS = 72;

export default function pluck(el, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'display:block;width:100%;height:100%;overflow:visible;pointer-events:none';
  path.setAttribute('fill', 'none'); path.setAttribute('stroke', 'currentColor'); path.setAttribute('stroke-linecap', 'round');
  svg.append(path); el.append(svg);
  let W = 1, mid = 40, held = null, modes = null, t0 = 0, raf = 0, prev = null;

  const line = (y) => { let d = ''; for (let i = 0; i <= POINTS; i++) { const u = i / POINTS; d += `${i ? 'L' : 'M'}${(u * W).toFixed(1)} ${(mid + y(u)).toFixed(2)}`; } path.setAttribute('d', d); };
  function rest() { modes = null; path.setAttribute('d', `M0 ${mid}L${W} ${mid}`); }
  function size() { W = el.clientWidth; mid = el.clientHeight / 2; path.setAttribute('stroke-width', o.thickness); if (!modes && !held) rest(); }
  function letGo(x, h) { // a string pulled to a point: its harmonics are known exactly
    const u = Math.min(0.97, Math.max(0.03, x / W));
    modes = Array.from({ length: N }, (_, i) => { const n = i + 1; return ((2 * h) / (n * n * Math.PI ** 2 * u * (1 - u))) * Math.sin(n * Math.PI * u); });
    held = null; t0 = performance.now(); if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    if (!modes) return;
    const t = Math.max(0, now - t0) / 1000;
    if (t > o.ring * 5) return rest();
    const a = modes.map((m, i) => m * Math.cos(2 * Math.PI * o.pitch * (i + 1) * t) * Math.exp((-t / o.ring) * (1 + i * 0.7)));
    line((u) => { let y = 0; for (let i = 0; i < N; i++) y += a[i] * Math.sin((i + 1) * Math.PI * u); return y; });
    raf = requestAnimationFrame(tick);
  }
  const move = (e) => {
    if (still.matches) return;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top - mid;
    if (prev && !held && prev.y !== 0 && Math.sign(prev.y) !== Math.sign(y)) held = { from: Math.sign(prev.y) }; // crossed: caught
    prev = { x, y };
    if (!held) return;
    if (Math.sign(y) === held.from || Math.abs(y) > o.catch) return letGo(x, Math.max(-o.catch, Math.min(o.catch, y)));
    modes = null; const u0 = Math.min(0.97, Math.max(0.03, x / W));
    line((u) => (u < u0 ? (u / u0) * y : ((1 - u) / (1 - u0)) * y));
  };
  const leave = () => { if (held && prev) letGo(prev.x, Math.max(-o.catch, Math.min(o.catch, prev.y))); prev = null; };
  const resize = new ResizeObserver(size); resize.observe(el); size();
  el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave);
  return {
    play() { if (!still.matches) letGo(W * (0.2 + 0.6 * Math.random()), o.catch); },
    set(n) { Object.assign(o, n); size(); },
    destroy() { cancelAnimationFrame(raf); resize.disconnect(); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); svg.remove(); },
  };
}
