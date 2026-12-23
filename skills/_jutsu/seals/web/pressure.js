// Pressure: a word thickens where the hand presses on it, letter by letter.
//
// Changes: the weight of letters. Trigger: the pointer moving near them, or a press on touch.
// Markup:  one line of large text. It needs no variable font: the stroke of the glyph grows, so the
//          advance of a letter never changes and the line never reflows.
// At rest: the text as it was. Reduced motion: nothing happens. The text stays selectable and read whole.
export const options = {
  weight: { value: 0.034, min: 0.01, max: 0.08, step: 0.005, unit: 'em' },
  reach: { value: 1.6, min: 0.5, max: 4, step: 0.1, unit: 'em' },
  give: { value: 9, min: 3, max: 20, step: 1 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function pressure(el, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const text = el.textContent, letters = [];
  const read = document.createElement('span'), drawn = document.createElement('span');
  read.textContent = text;
  read.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  drawn.setAttribute('aria-hidden', 'true');
  for (const word of text.split(/(\s+)/)) {
    if (!word.trim()) { drawn.append(word); continue; }
    const w = document.createElement('span');
    w.style.cssText = 'display:inline-block;white-space:nowrap'; // a line breaks between words only
    for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word)) {
      const s = document.createElement('span');
      s.textContent = segment;
      s.style.cssText = 'display:inline-block;paint-order:stroke fill;stroke-linejoin:round';
      w.append(s); letters.push({ s, cur: 0, to: 0, x: 0, y: 0 });
    }
    drawn.append(w);
  }
  el.replaceChildren(read, drawn);

  let raf = 0, last = 0, em = 16;
  function measure() {
    em = parseFloat(getComputedStyle(el).fontSize);
    const base = el.getBoundingClientRect();
    for (const l of letters) { const r = l.s.getBoundingClientRect(); l.x = r.left - base.left + r.width / 2; l.y = r.top - base.top + r.height / 2; }
  }
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    let moving = false;
    for (const l of letters) {
      l.cur += (l.to - l.cur) * (1 - Math.exp(-o.give * dt));
      if (Math.abs(l.to - l.cur) < 0.002) l.cur = l.to; else moving = true;
      l.s.style.webkitTextStroke = l.cur ? `${(l.cur * o.weight * 2).toFixed(4)}em currentColor` : '';
      l.s.style.transform = l.cur ? `translateY(${(l.cur * 0.035).toFixed(4)}em)` : '';
    }
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  function press(x, y) { // in the element's own coordinates
    for (const l of letters) { const d = Math.hypot(l.x - x, (l.y - y) * 0.7) / (o.reach * em); l.to = Math.exp(-d * d * 2); if (l.to < 0.01) l.to = 0; }
    wake();
  }
  const move = (e) => { if (still.matches) return; const r = el.getBoundingClientRect(); press(e.clientX - r.left, e.clientY - r.top); };
  const leave = () => { for (const l of letters) l.to = 0; wake(); };
  const resize = new ResizeObserver(measure);
  resize.observe(el); document.fonts?.ready.then(measure); measure();
  el.addEventListener('pointermove', move); el.addEventListener('pointerdown', move);
  el.addEventListener('pointerleave', leave); el.addEventListener('pointercancel', leave);
  return {
    // one press travelling through the word, for a first showing
    play() {
      if (still.matches) return;
      const w = el.clientWidth, h = el.clientHeight / 2, t0 = performance.now();
      const run = (now) => { const t = (now - t0) / 1400; if (t > 1) return leave(); press(w * (t * 1.2 - 0.1), h); requestAnimationFrame(run); };
      requestAnimationFrame(run);
    },
    set(n) { Object.assign(o, n); },
    destroy() {
      cancelAnimationFrame(raf); resize.disconnect();
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', move);
      el.removeEventListener('pointerleave', leave); el.removeEventListener('pointercancel', leave);
      el.textContent = text;
    },
  };
}
