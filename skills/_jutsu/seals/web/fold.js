// Fold: a panel opens along its creases, like a sheet that was folded to fit.
//
// Changes: a closed panel into an open one, and back. Trigger: its button.
// Markup:  a panel whose place is already reserved (an overlay, a popover, a card in its own cell).
//          It does not push the content under it: animating a height is what makes a page stutter.
// At rest: the real panel, open, or `hidden`. The folded strips are copies, gone when it stops.
// Reduced motion: it opens and closes at once.
export const options = {
  duration: { value: 720, min: 250, max: 1600, step: 10, unit: 'ms' },
  folds: { value: 4, min: 2, max: 7, step: 1 },
  shade: { value: 0.35, min: 0, max: 0.8, step: 0.05 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function fold(panel, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  let open = !panel.hidden, raf = 0, cur = open ? 1 : 0, stage = null, strips = [];

  function build() {
    panel.hidden = false;
    const w = panel.offsetWidth, h = panel.offsetHeight, n = o.folds, bg = getComputedStyle(panel);
    stage = document.createElement('div');
    stage.setAttribute('aria-hidden', 'true'); stage.inert = true;
    stage.style.cssText = `position:absolute;left:${panel.offsetLeft}px;top:${panel.offsetTop}px;width:${w}px;height:${h}px;perspective:${Math.max(w, h) * 2.4}px;perspective-origin:50% 0;pointer-events:none;z-index:${bg.zIndex === 'auto' ? 1 : bg.zIndex}`;
    strips = [];
    let parent = stage, y = 0;
    for (let i = 0; i < n; i++) {
      const y1 = Math.round((h * (i + 1)) / n), sh = y1 - y;
      const hinge = document.createElement('div'), clip = document.createElement('div'), copy = panel.cloneNode(true), dark = document.createElement('div');
      hinge.style.cssText = `position:absolute;left:0;top:${i ? strips[i - 1].h : 0}px;width:${w}px;height:${sh}px;transform-origin:50% 0;transform-style:preserve-3d`;
      clip.style.cssText = 'position:absolute;inset:0;overflow:hidden;backface-visibility:visible';
      copy.removeAttribute('id'); for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
      copy.style.cssText += `;position:absolute;inset:auto;left:0;top:${-y}px;width:${w}px;height:${h}px;margin:0;box-shadow:none;visibility:visible`;
      dark.style.cssText = 'position:absolute;inset:0;background:#000;opacity:0';
      if (i === 0) clip.style.borderRadius = `${bg.borderTopLeftRadius} ${bg.borderTopRightRadius} 0 0`;
      if (i === n - 1) clip.style.borderRadius = `0 0 ${bg.borderBottomRightRadius} ${bg.borderBottomLeftRadius}`;
      clip.append(copy, dark); hinge.append(clip); parent.append(hinge);
      strips.push({ hinge, dark, h: sh }); parent = hinge; y = y1;
    }
    panel.style.visibility = 'hidden';
    panel.after(stage);
  }
  function pose(p) {
    // every crease opens a little after the one above it
    let world = 0;
    strips.forEach((s, i) => {
      const late = (i / strips.length) * 0.35, t = Math.min(1, Math.max(0, (p - late) / 0.65));
      const angle = (1 - t) * 89 * (i % 2 ? 1 : -1), turn = angle - world; // each strip against the wall, not against its parent
      s.hinge.style.transform = `rotateX(${turn.toFixed(2)}deg)`; world = angle;
      s.dark.style.opacity = ((1 - Math.cos((angle * Math.PI) / 180)) * o.shade * (i % 2 ? 1 : 0.55)).toFixed(3);
    });
  }
  function done() { stage?.remove(); stage = null; panel.style.visibility = ''; panel.hidden = !open; }
  function run(to) {
    if (to === open && !raf) return;
    open = to;
    if (still.matches) { cur = to ? 1 : 0; return done(); }
    if (!stage) build();
    cancelAnimationFrame(raf);
    const from = cur, t0 = performance.now(), len = o.duration * Math.abs((to ? 1 : 0) - from) * (to ? 1 : 0.7);
    (function tick(now) { // a new order takes over from where the paper is
      const t = len ? Math.min(1, Math.max(0, now - t0) / len) : 1;
      cur = from + ((to ? 1 : 0) - from) * (to ? 1 - Math.pow(1 - t, 3) : t * t * (3 - 2 * t));
      pose(cur);
      if (t < 1) raf = requestAnimationFrame(tick); else { raf = 0; done(); }
    })(t0);
  }
  return {
    open: () => run(true), close: () => run(false), toggle: () => run(!open),
    play() { if (!open) return run(true); cancelAnimationFrame(raf); raf = 0; done(); cur = 0; open = false; run(true); },
    get isOpen() { return open; },
    set(n) { Object.assign(o, n); },
    destroy() { cancelAnimationFrame(raf); raf = 0; done(); },
  };
}
