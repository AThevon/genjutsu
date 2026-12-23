// Contour: a text makes room for an object, line by line, while the object moves through it.
//
// Changes: the setting of a paragraph. Trigger: dragging the object, or the arrow keys on it.
// Markup:  <div><p>text</p><button data-object aria-label></button></div>, `position: relative`.
//          One paragraph of plain text, about 40 to 200 words. The object is taken as a disc.
// At rest: the same words, selectable, in order. Nothing runs when the object is still.
// Reduced motion: the words go straight to their place, without the glide.
export const options = {
  margin: { value: 14, min: 0, max: 40, step: 1, unit: 'px' },
  glide: { value: 18, min: 4, max: 40, step: 1 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function contour(root, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const p = root.querySelector('p'), obj = root.querySelector('[data-object]'), text = p.textContent.trim().replace(/\s+/g, ' ');
  const words = text.split(' ').map((w) => { const s = document.createElement('span'); s.textContent = w; s.style.cssText = 'position:absolute;left:0;top:0;white-space:pre'; return { s, w: 0, x: 0, y: 0, tx: 0, ty: 0 }; });
  p.replaceChildren(...words.flatMap(({ s }, i) => (i ? [' ', s] : [s]))); // real spaces between them: copy and paste still works
  p.style.position = 'relative';
  obj.style.position = 'absolute'; obj.style.left = obj.style.top = '0'; obj.style.touchAction = 'none';
  let W = 0, lh = 24, space = 4, R = 40, pos = null, raf = 0, last = 0, grab = null, t0 = null;

  function measure(first) {
    const c = getComputedStyle(p); W = p.clientWidth; lh = parseFloat(c.lineHeight) || parseFloat(c.fontSize) * 1.5; R = obj.offsetWidth / 2;
    for (const w of words) w.w = w.s.getBoundingClientRect().width;
    const g = document.createElement('canvas').getContext('2d'); g.font = `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`; space = g.measureText(' ').width || lh * 0.17;
    pos ??= { x: W * (opts.x ?? 0.62), y: lh * (opts.line ?? 3) };
    pos.x = Math.min(W - R, Math.max(R, pos.x));
    // room for the words at the worst place of the object, so the page under it never moves
    let lines = 1, x = 0; for (const w of words) { if (x && x + w.w > W) { lines++; x = 0; } x += w.w + space; }
    const hole = ((2 * R + o.margin * 2) ** 2) / (W * lh);
    p.style.height = `${Math.ceil((lines + hole + (W < 480 ? 4 : 2)) * lh)}px`;
    lay(first);
  }
  function lay(now) {
    let i = 0;
    const rr = R + o.margin;
    for (let line = 0; i < words.length && line < 400; line++) {
      const y = line * lh, dy = Math.max(0, Math.max(y - pos.y, pos.y - (y + lh))); // how near this line comes to the centre
      const half = dy < rr ? Math.sqrt(rr * rr - dy * dy) : 0;
      const spans = half ? [[0, pos.x - half], [pos.x + half, W]] : [[0, W]];
      for (const [a, b] of spans) {
        if (b - a < Math.min(lh * 4.5, W * 0.3)) continue; // too narrow to read: leave it empty
        for (let x = a; i < words.length && (x + words[i].w <= b + 0.5 || (x === a && spans.length === 1)); i++) { words[i].tx = x; words[i].ty = y; x += words[i].w + space; }
      }
    }
    obj.style.transform = `translate(${(pos.x - R).toFixed(1)}px, ${(pos.y - R + p.offsetTop).toFixed(1)}px)`;
    if (now || still.matches) { for (const w of words) { w.x = w.tx; w.y = w.ty; put(w); } return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  const put = (w) => { w.s.style.transform = `translate(${w.x.toFixed(1)}px, ${w.y.toFixed(1)}px)`; };
  function tick(now) {
    const k = 1 - Math.exp(-o.glide * Math.min((now - last) / 1000, 0.05)); last = now;
    let moving = false;
    for (const w of words) {
      if (w.x === w.tx && w.y === w.ty) continue;
      if (w.y !== w.ty) { w.y = w.ty; w.x = w.tx; } // a word that changes line is set, not flown across the text
      w.x += (w.tx - w.x) * k; if (Math.abs(w.tx - w.x) < 0.2) w.x = w.tx; else moving = true;
      put(w);
    }
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  const to = (x, y) => { pos.x = Math.min(W - R, Math.max(R, x)); pos.y = Math.min(p.clientHeight - R, Math.max(R, y)); lay(); };
  const down = (e) => { if (e.button) return; grab = { x: e.clientX - pos.x, y: e.clientY - pos.y }; obj.setPointerCapture(e.pointerId); cancelAnimationFrame(t0); };
  const move = (e) => { if (grab) to(e.clientX - grab.x, e.clientY - grab.y); };
  const up = () => { grab = null; };
  const key = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); to(pos.x + d[0] * 16, pos.y + d[1] * lh); } };
  obj.addEventListener('pointerdown', down); obj.addEventListener('pointermove', move); obj.addEventListener('pointerup', up); obj.addEventListener('pointercancel', up); obj.addEventListener('keydown', key);
  let seenW = 0;
  const resize = new ResizeObserver(() => { if (root.clientWidth !== seenW) { seenW = root.clientWidth; measure(true); } }); resize.observe(root);
  document.fonts?.ready.then(() => measure(true));
  return {
    play() { // once around, so the room it makes is seen before it is touched
      if (still.matches) return;
      const from = performance.now(), c = { x: W / 2, y: p.clientHeight / 2 }, rx = Math.max(0, W / 2 - R), ry = Math.max(0, p.clientHeight / 2 - R);
      cancelAnimationFrame(t0);
      t0 = requestAnimationFrame(function go(now) { const t = Math.min(1, (now - from) / 3200), e = t * t * (3 - 2 * t), a = e * 6.2832; to(c.x + rx * 0.7 * Math.cos(a), c.y + ry * 0.75 * Math.sin(a)); if (t < 1 && !grab) t0 = requestAnimationFrame(go); });
    },
    set(n) { Object.assign(o, n); measure(); },
    destroy() {
      cancelAnimationFrame(raf); cancelAnimationFrame(t0); resize.disconnect(); p.textContent = text; p.style.height = p.style.position = ''; obj.style.transform = '';
      obj.removeEventListener('pointerdown', down); obj.removeEventListener('pointermove', move); obj.removeEventListener('pointerup', up); obj.removeEventListener('pointercancel', up); obj.removeEventListener('keydown', key);
    },
  };
}
