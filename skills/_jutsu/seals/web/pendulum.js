// Pendulum: things hung on a rail keep swinging after the page has stopped.
//
// Changes: the poise of hanging objects. Trigger: the page's own scroll, and the hand that pushes one.
// Markup:  a rail with children marked `data-hang` (their thread's length in px), laid out by CSS where
//          they rest. The thread is drawn above each one.
// At rest: they hang straight, no loop. Reduced motion: they hang straight, always.
export const options = {
  sway: { value: 1, min: 0.2, max: 2.5, step: 0.1 },
  gravity: { value: 1, min: 0.3, max: 3, step: 0.1 },
  friction: { value: 1.1, min: 0.2, max: 4, step: 0.1 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function pendulum(rail, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const items = [...rail.querySelectorAll('[data-hang]')].map((el, i) => {
    const L = Number(el.dataset.hang) || 80, thread = document.createElement('i');
    thread.setAttribute('aria-hidden', 'true');
    thread.style.cssText = `position:absolute;left:50%;bottom:100%;width:1px;height:${L}px;background:currentColor;opacity:.45;pointer-events:none`;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.style.transformOrigin = `50% ${-L}px`; el.append(thread);
    return { el, thread, L, a: 0, v: 0, grab: null, bias: i % 2 ? -1 : 1, arm: 1 + ((i * 37) % 10) / 24 };
  });
  let raf = 0, last = 0, y = scrollY, seen = false, off = [];

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    let moving = false;
    for (const it of items) {
      const reach = it.L + it.el.offsetHeight / 2;
      if (!it.grab) for (let left = dt; left > 0; left -= 1 / 240) { // the real pendulum equation, in small steps
        const h = Math.min(left, 1 / 240); it.v += (-(o.gravity * 5200 / reach) * Math.sin(it.a) - o.friction * it.v) * h; it.a += it.v * h;
      }
      if (!it.grab && Math.abs(it.a) < 0.0012 && Math.abs(it.v) < 0.006) it.a = it.v = 0; else moving = true;
      it.el.style.transform = it.a ? `rotate(${it.a.toFixed(4)}rad)` : '';
    }
    raf = moving && seen ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!raf && seen && !still.matches) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const push = (k) => { if (still.matches) return; for (const it of items) if (!it.grab) it.v = Math.max(-3.4, Math.min(3.4, it.v + k * it.arm)); wake(); };
  const scroll = () => { const d = scrollY - y; y = scrollY; if (seen) push(Math.max(-1.2, Math.min(1.2, d * 0.006)) * o.sway); };
  const on = (t, e, f, x) => { t.addEventListener(e, f, x); off.push(() => t.removeEventListener(e, f, x)); };
  on(window, 'scroll', scroll, { passive: true });
  for (const it of items) {
    const angle = (e) => { const r = rail.getBoundingClientRect(), cx = r.left + it.el.offsetLeft + it.el.offsetWidth / 2, cy = r.top + it.el.offsetTop - it.L; return Math.atan2(-(e.clientX - cx), Math.max(20, e.clientY - cy)); };
    let moved = 0;
    on(it.el, 'pointerdown', (e) => { if (e.button || still.matches) return; it.grab = { off: it.a - angle(e), t: e.timeStamp }; moved = 0; wake(); });
    on(window, 'pointermove', (e) => { if (!it.grab) return; const a = Math.max(-1.1, Math.min(1.1, angle(e) + it.grab.off)), dt = Math.max(4, e.timeStamp - it.grab.t) / 1000; moved += Math.abs(a - it.a); it.v = Math.max(-9, Math.min(9, (a - it.a) / dt)); it.a = a; it.grab.t = e.timeStamp; wake(); });
    for (const ev of ['pointerup', 'pointercancel']) on(window, ev, () => { it.grab = null; });
    on(it.el, 'click', (e) => { if (moved > 0.06) { e.preventDefault(); e.stopPropagation(); } moved = 0; }, true); // a push is not a click
    on(it.el, 'dragstart', (e) => e.preventDefault());
    it.el.style.touchAction = 'pan-y';
  }
  const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; y = scrollY; if (seen) wake(); }); view.observe(rail);
  return {
    play: () => items.forEach((it, i) => setTimeout(() => { if (!still.matches) { it.v += 2.6 * o.sway; wake(); } }, i * 90)),
    set(n) { Object.assign(o, n); wake(); },
    destroy() { cancelAnimationFrame(raf); view.disconnect(); off.forEach((f) => f()); for (const it of items) { it.thread.remove(); it.el.style.transform = it.el.style.transformOrigin = ''; } },
  };
}
