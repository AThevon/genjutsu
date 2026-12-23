// Tear: a stub comes off along its perforation, tooth by tooth, as far as the hand pulls.
//
// Changes: one object into two. Trigger: dragging the stub, or its button from the keyboard.
// Markup:  <div><div data-body></div><button data-stub></button></div>, side by side, the same height.
// At rest: whole, or torn. `onTear` runs once, when the last tooth gives.
// Reduced motion: a press tears it at once, no swing.
export const options = {
  teeth: { value: 14, min: 6, max: 30, step: 1 },
  force: { value: 150, min: 60, max: 320, step: 10, unit: 'px' },
  swing: { value: 16, min: 4, max: 34, step: 1, unit: 'deg' },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function tear(root, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const body = root.querySelector('[data-body]'), stub = root.querySelector('[data-stub]');
  let torn = 0, pull = 0, start = null, gone = false, raf = 0, free = null, moved = false;
  stub.style.touchAction = 'pan-y'; stub.style.userSelect = 'none'; stub.style.cursor = 'grab';

  function edges() { // the same row of half holes on both sides of the line
    const h = body.offsetHeight, n = Math.round(o.teeth), r = Math.min(3.2, h / n / 3), step = h / n;
    const side = (x, s) => { let p = ''; for (let i = 0; i < n; i++) { const y = step * (i + 0.5); p += `L${x} ${y - r}A${r} ${r} 0 0 ${s > 0 ? 1 : 0} ${x} ${y + r}`; } return p; };
    const w = body.offsetWidth, sw = stub.offsetWidth;
    body.style.clipPath = `path("M0 0L${w} 0${side(w, -1)}L${w} ${h}L0 ${h}Z")`;
    stub.style.clipPath = `path("M${sw} 0L0 0${side(0, 1)}L0 ${h}L${sw} ${h}Z")`;
  }
  function pose() {
    if (free) { stub.style.transform = `translate(${free.x.toFixed(1)}px, ${free.y.toFixed(1)}px) rotate(${free.a.toFixed(2)}deg)`; return; }
    // what still holds is the hinge: the stub turns around the last tooth that is not torn
    const h = body.offsetHeight, a = torn * o.swing;
    stub.style.transformOrigin = `0 ${(torn * h).toFixed(1)}px`;
    stub.style.transform = a ? `rotate(${a.toFixed(2)}deg)` : '';
  }
  function release(vx = 60, vy = -40) {
    if (gone) return;
    gone = true; torn = 1; stub.disabled = true; stub.style.cursor = 'default';
    root.setAttribute('data-torn', '');
    root.dispatchEvent(new CustomEvent('tear', { bubbles: true })); opts.onTear?.();
    if (still.matches) { stub.style.opacity = '0'; return; }
    const h = body.offsetHeight;
    free = { x: 0, y: 0, a: o.swing, vx: Math.max(40, Math.min(900, vx)), vy: Math.max(-700, Math.min(300, vy)), t: 0 };
    stub.style.transformOrigin = `0 ${h}px`;
    let last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function fall(now) {
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      free.t += dt; free.vy += 1500 * dt; free.x += free.vx * dt; free.y += free.vy * dt; free.a += (20 + free.vx * 0.12) * dt;
      stub.style.opacity = Math.max(0, 1 - Math.max(0, free.t - 0.25) / 0.4).toFixed(3);
      pose();
      if (free.t < 0.66) raf = requestAnimationFrame(fall); else { raf = 0; stub.style.visibility = 'hidden'; }
    });
  }
  let vx = 0, vy = 0, px = 0, py = 0, pt = 0;
  const down = (e) => { if (gone || e.button) return; start = { x: e.clientX, y: e.clientY, from: torn }; moved = false; px = e.clientX; py = e.clientY; pt = e.timeStamp; stub.setPointerCapture(e.pointerId); stub.style.cursor = 'grabbing'; };
  const move = (e) => {
    if (!start || gone) return;
    const dt = Math.max(1, e.timeStamp - pt) / 1000; vx = (e.clientX - px) / dt; vy = (e.clientY - py) / dt; px = e.clientX; py = e.clientY; pt = e.timeStamp;
    const dx = Math.max(0, e.clientX - start.x), dy = Math.max(0, e.clientY - start.y); pull = Math.hypot(dx, dy * 0.6);
    if (pull > 4) moved = true;
    // paper never mends: torn only grows, and it goes one tooth at a time
    const teeth = Math.floor(Math.min(1, start.from + pull / o.force) * o.teeth) / o.teeth;
    if (teeth > torn) { torn = teeth; pose(); }
    if (torn >= 1) release(vx, vy);
  };
  const up = () => { start = null; if (!gone) stub.style.cursor = 'grab'; };
  function whole() { // from the keyboard or a plain click: the same tear, on its own
    if (gone || moved) { moved = false; return; }
    if (still.matches) return release();
    const from = torn, t0 = performance.now();
    raf = requestAnimationFrame(function go(now) {
      const t = Math.min(1, (now - t0) / 420), v = from + (1 - from) * t * t;
      torn = Math.floor(v * o.teeth) / o.teeth; pose();
      if (t < 1) raf = requestAnimationFrame(go); else release(180, -120);
    });
  }
  function reset() {
    cancelAnimationFrame(raf); raf = 0; torn = 0; gone = false; free = null; start = null; moved = false;
    stub.disabled = false; stub.style.opacity = stub.style.visibility = ''; stub.style.cursor = 'grab'; root.removeAttribute('data-torn'); pose();
  }
  const resize = new ResizeObserver(edges);
  resize.observe(root); edges();
  stub.addEventListener('pointerdown', down); stub.addEventListener('pointermove', move);
  stub.addEventListener('pointerup', up); stub.addEventListener('pointercancel', up); stub.addEventListener('click', whole);
  return {
    reset, play() { reset(); whole(); },
    set(n) { Object.assign(o, n); edges(); },
    destroy() {
      reset(); resize.disconnect(); body.style.clipPath = ''; stub.style.cssText = '';
      stub.removeEventListener('pointerdown', down); stub.removeEventListener('pointermove', move);
      stub.removeEventListener('pointerup', up); stub.removeEventListener('pointercancel', up); stub.removeEventListener('click', whole);
    },
  };
}
