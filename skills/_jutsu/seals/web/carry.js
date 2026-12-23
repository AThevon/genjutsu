// Carry: a number turns over like a meter, and each wheel drives the next one.
//
// Changes: a number into another. Trigger: the value changing, for a reason the visitor caused or can see.
// Markup:  <span>1284</span>. Pass a formatter for separators, decimals and units.
// At rest: the wheels stand on the exact value, and the text a screen reader gets is the plain number.
// Reduced motion: the number changes at once. Not for counting up from zero when a page loads.
export const options = {
  duration: { value: 900, min: 200, max: 3000, step: 50, unit: 'ms' },
  bite: { value: 0.18, min: 0.05, max: 1, step: 0.01 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function carry(el, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const format = opts.format ?? ((v) => String(v));
  const first = el.textContent, live = document.createElement('span'), view = document.createElement('span');
  let value = opts.value ?? Number(first.replace(/[^\d-]/g, '')), cur = value, wheels = [], shape = '', raf = 0;
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  view.setAttribute('aria-hidden', 'true');
  view.style.cssText = 'display:inline-flex;font-variant-numeric:tabular-nums lining-nums;line-height:1.1';
  el.replaceChildren(live, view);

  function build(v) { // one wheel per digit; signs, separators and units stay still
    const text = format(v), next = text.replace(/\d/g, '0');
    if (next === shape) return;
    shape = next; wheels = []; view.replaceChildren();
    for (const ch of text) {
      const cell = document.createElement('span');
      if (/\d/.test(ch)) {
        cell.style.cssText = 'display:inline-block;height:1.1em;overflow:hidden;overflow:clip';
        const strip = document.createElement('span');
        strip.style.cssText = 'display:block;will-change:transform';
        for (const d of '01234567890') strip.append(Object.assign(document.createElement('span'), { textContent: d, style: 'display:block;height:1.1em' }));
        cell.append(strip); wheels.unshift(strip); // units first
      } else { cell.textContent = ch; cell.style.whiteSpace = 'pre'; }
      view.append(cell);
    }
  }
  function pose(v) {
    v = Math.abs(v);
    let push = v % 1; // how far the wheel below has gone through its last step
    wheels.forEach((w, k) => {
      const whole = Math.floor(v / 10 ** k), d = whole % 10;
      const turn = k === 0 ? push : (Math.floor(v / 10 ** (k - 1)) % 10 === 9 ? push : 0);
      const t = k === 0 ? turn : Math.max(0, (turn - (1 - o.bite)) / o.bite); // it bites only at the end of the 9
      w.style.transform = `translateY(${(-(d + t) * (100 / 11)).toFixed(3)}%)`; push = t;
    });
  }
  function to(v) {
    v = Math.round(v); value = v; live.textContent = format(v);
    cancelAnimationFrame(raf);
    if (still.matches) { cur = v; build(v); return pose(v); }
    const from = cur, t0 = performance.now();
    raf = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, now - t0) / o.duration);
      cur = from + (v - from) * (1 - Math.pow(1 - t, 4));
      if (t === 1) cur = v;
      build(Math.floor(Math.max(Math.abs(cur), Math.abs(v)))); pose(cur);
      raf = t < 1 ? requestAnimationFrame(tick) : 0;
    });
  }
  live.textContent = format(value); build(value); pose(value);
  return {
    to, get value() { return value; }, play: () => to(value + 1),
    set(n) { Object.assign(o, n); },
    destroy() { cancelAnimationFrame(raf); el.textContent = format(value); },
  };
}
