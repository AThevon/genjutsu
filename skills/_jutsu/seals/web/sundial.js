// Sundial: the blocks of a page stand in the light of an hour, and their shadows say which one.
//
// Changes: the light. Trigger: the visitor's own clock, or a control that moves through a day.
// Markup:  a `position: relative` container; the blocks that stand have `data-stand` (their height in px).
// At rest: still. The clock moves it once a minute, which is not seen as motion.
// Reduced motion: the light of the hour, set at once. The shadows carry no information on their own.
export const options = {
  hour: { value: 16, min: 6, max: 20, step: 0.25, unit: 'h' },
  reach: { value: 1, min: 0.3, max: 2, step: 0.1 },
  depth: { value: 0.13, min: 0.03, max: 0.35, step: 0.01 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function sundial(root, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:-1';
  path.setAttribute('fill', 'currentColor'); svg.append(path); root.style.isolation = 'isolate'; root.prepend(svg);
  let cur = o.hour, to = o.hour, raf = 0, last = 0, clock = 0;

  // convex hull of a block and of the same block moved to where its top throws it
  function hull(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => { const h = []; for (const p of list) { while (h.length > 1) { const [a, b] = h.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; h.pop(); } h.push(p); } h.pop(); return h; };
    return [...half(pts), ...half([...pts].reverse())];
  }
  function draw() {
    const day = (Math.min(20, Math.max(6, cur)) - 6) / 14, el = Math.sin(day * Math.PI), across = -Math.cos(day * Math.PI); // -1 in the morning, 1 in the evening
    const long = Math.min(4.5, 1 / Math.max(0.2, el)) * o.reach;
    let d = '';
    for (const b of root.querySelectorAll('[data-stand]')) {
      const h = Number(b.dataset.stand) || 20, dx = across * h * long, dy = (0.35 + 0.35 * el) * h * o.reach;
      const x = b.offsetLeft, y = b.offsetTop, w = b.offsetWidth, k = b.offsetHeight, r = Math.min(parseFloat(getComputedStyle(b).borderTopLeftRadius) || 0, w / 2, k / 2), pts = [];
      for (const [cx, cy, a0] of [[x + w - r, y + r, -90], [x + w - r, y + k - r, 0], [x + r, y + k - r, 90], [x + r, y + r, 180]])
        for (let i = 0; i <= 5; i++) { const a = ((a0 + i * 18) * Math.PI) / 180, px = cx + r * Math.cos(a), py = cy + r * Math.sin(a); pts.push([px, py], [px + dx, py + dy]); }
      d += `M${hull(pts).map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
    }
    path.setAttribute('d', d); // one path: two shadows that meet do not darken twice
    path.setAttribute('fill-rule', 'nonzero');
    path.setAttribute('opacity', (o.depth * (0.55 + 0.45 * el)).toFixed(3));
  }
  function tick(now) {
    cur += (to - cur) * (1 - Math.exp(-6 * Math.min((now - last) / 1000, 0.05))); last = now;
    if (Math.abs(to - cur) < 0.004) cur = to;
    draw(); raf = cur === to ? 0 : requestAnimationFrame(tick);
  }
  function hour(h) { to = Math.min(20, Math.max(6, h)); o.hour = to; if (still.matches) { cur = to; return draw(); } if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  const resize = new ResizeObserver(draw); resize.observe(root); for (const b of root.querySelectorAll('[data-stand]')) resize.observe(b);
  const now = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  draw();
  return {
    hour, now() { hour(now()); clearInterval(clock); clock = setInterval(() => hour(now()), 60000); },
    play() { clearInterval(clock); if (still.matches) return; const end = to; cancelAnimationFrame(raf); raf = 0; const t0 = performance.now(); requestAnimationFrame(function go(n) { const t = Math.min(1, (n - t0) / 3200), e = t * t * (3 - 2 * t); cur = 6 + (end - 6 || 14) * e; to = cur; draw(); if (t < 1) requestAnimationFrame(go); }); },
    set(n) { const { hour: h, ...rest } = n; Object.assign(o, rest); if (h !== undefined) hour(h); else draw(); },
    destroy() { cancelAnimationFrame(raf); clearInterval(clock); resize.disconnect(); svg.remove(); root.style.isolation = ''; },
  };
}
