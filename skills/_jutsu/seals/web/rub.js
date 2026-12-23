// Rub: a picture comes up under the hand, like a coin under paper and a pencil.
//
// Changes: a faint relief into a picture. Trigger: rubbing it. It finishes by itself past `enough`.
// Markup:  <figure><img alt></figure>, `position: relative`. Always give a button that calls finish():
//          someone on a keyboard, or in a hurry, must get the picture too.
// At rest: the plain <img>. Reduced motion or no canvas: the plain <img> from the start.
// Never on something the visitor needs: this is for a picture that rewards a moment.
export const options = {
  brush: { value: 34, min: 12, max: 90, step: 2, unit: 'px' },
  grain: { value: 0.55, min: 0, max: 1, step: 0.05 },
  enough: { value: 0.55, min: 0.2, max: 0.95, step: 0.05 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function rub(figure, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const img = figure.querySelector('img'), cover = document.createElement('canvas');
  cover.setAttribute('aria-hidden', 'true');
  cover.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y;cursor:crosshair;border-radius:inherit';
  let ctx = null, stamp = null, last = null, done = false, seen = new Set(), fade = null;
  const cols = 14, rows = 10;

  function makeStamp() { // a soft disc eaten by a grain, so a single pass leaves white in the paper
    const d = Math.round(o.brush * 2), c = Object.assign(document.createElement('canvas'), { width: d, height: d }), g = c.getContext('2d'), px = g.createImageData(d, d);
    for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
      const r = Math.hypot(x - d / 2, y - d / 2) / (d / 2), soft = Math.max(0, 1 - r) ** 0.8;
      px.data[(y * d + x) * 4 + 3] = 255 * soft * (Math.random() > o.grain * 0.92 ? 0.55 : 0.02);
    }
    g.putImageData(px, 0, 0); stamp = c;
  }
  function lay() {
    done = false; seen = new Set(); last = null; fade?.cancel(); fade = null;
    if (still.matches || !img.naturalWidth) return;
    const w = figure.clientWidth, h = figure.clientHeight;
    cover.width = w; cover.height = h; cover.style.opacity = ''; cover.style.pointerEvents = '';
    ctx = cover.getContext('2d');
    ctx.fillStyle = getComputedStyle(figure).getPropertyValue('--paper-cover').trim() || '#f7f8f7'; ctx.fillRect(0, 0, w, h);
    // the relief under the paper: the picture is there from the start, very faint
    ctx.globalAlpha = 0.13; ctx.filter = 'grayscale(1) contrast(1.4)';
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
    ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'destination-out';
    makeStamp(); if (!cover.isConnected) figure.append(cover);
  }
  function finish() {
    if (done) return;
    done = true; cover.style.pointerEvents = 'none';
    if (!cover.isConnected) return;
    fade = cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still.matches ? 0 : 500, easing: 'ease-out', fill: 'forwards' });
    fade.onfinish = () => cover.remove();
    figure.dispatchEvent(new CustomEvent('rub', { bubbles: true }));
  }
  function stroke(x, y) {
    if (done || !ctx) return;
    const from = last ?? { x, y }, n = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / (o.brush / 5)));
    for (let i = 1; i <= n; i++) {
      const px = from.x + ((x - from.x) * i) / n, py = from.y + ((y - from.y) * i) / n;
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.random() * 6.28); ctx.drawImage(stamp, -o.brush, -o.brush); ctx.restore();
      const reach = Math.ceil(o.brush / (cover.width / cols) / 2);
      const cx = Math.floor((px / cover.width) * cols), cy = Math.floor((py / cover.height) * rows);
      for (let a = -reach + 1; a < reach; a++) for (let b = -reach + 1; b < reach; b++) if (cx + a >= 0 && cx + a < cols && cy + b >= 0 && cy + b < rows) seen.add((cy + b) * cols + cx + a);
    }
    last = { x, y };
    if (seen.size / (cols * rows) >= o.enough) finish();
  }
  const move = (e) => { // the mouse rubs by passing, a finger by dragging sideways
    const r = cover.getBoundingClientRect();
    for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) stroke(p.clientX - r.left, p.clientY - r.top);
  };
  const leave = () => { last = null; };
  cover.addEventListener('pointermove', move); cover.addEventListener('pointerleave', leave); cover.addEventListener('pointerdown', leave);
  img.decode().then(lay, () => {});
  let width = figure.clientWidth;
  const resize = new ResizeObserver(() => { if (!done && Math.abs(figure.clientWidth - width) > 2) { width = figure.clientWidth; lay(); } });
  resize.observe(figure);
  return {
    finish, reset: lay,
    play() { // one zigzag, to show what the hand can do
      lay(); if (still.matches) return;
      const t0 = performance.now(), w = cover.width, h = cover.height;
      requestAnimationFrame(function go(now) { const t = (now - t0) / 1500; if (t > 1 || done) { last = null; return; } stroke(w * (0.12 + t * 0.76), h * (0.5 + 0.3 * Math.sin(t * 22))); requestAnimationFrame(go); });
    },
    set(n) { Object.assign(o, n); if (ctx) makeStamp(); },
    destroy() { resize.disconnect(); fade?.cancel(); cover.remove(); },
  };
}
