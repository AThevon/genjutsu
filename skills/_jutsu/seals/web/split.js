// Split: a button divides into its choices, the way a drop divides.
//
// Changes: one control into several. Trigger: pressing it.
// Markup:  <div> with a first <button aria-expanded> and the choices (<button> or <a>) after it, each
//          already placed by CSS where it ends. The controls are real; the canvas only paints under them.
// At rest: the controls themselves, with their own background; the canvas is hidden, no loop. While
//          they divide, the root carries data-painted: the CSS drops their background under it.
//          Without WebGL2: they keep their background and slide apart.
// Reduced motion: the choices appear at once.
export const options = {
  stiffness: { value: 170, min: 60, max: 400, step: 10 },
  damping: { value: 22, min: 10, max: 40, step: 1 },
  bridge: { value: 26, min: 0, max: 60, step: 1, unit: 'px' },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');
const MAX = 7;

export default function split(root, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const [main, ...rest] = [...root.children].filter((e) => e.matches('button, a')).slice(0, MAX);
  const all = [main, ...rest];
  const parts = rest.map(() => ({ p: 0, v: 0 }));
  const canvas = document.createElement('canvas'), pad = 40;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:absolute;left:${-pad}px;top:${-pad}px;max-width:none;pointer-events:none;z-index:-1`;
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  let open = main.getAttribute('aria-expanded') === 'true', raf = 0, last = 0, rects = [], loc = {}, dpr = 1, ok = !!gl;
  for (const k of parts) k.p = open ? 1 : 0;

  function build() {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
    }
    gl.linkProgram(prog); gl.useProgram(prog);
    for (const n of ['uH', 'uDpr', 'uN', 'uBox', 'uR', 'uK', 'uCol']) loc[n] = gl.getUniformLocation(prog, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  }
  function measure() {
    rects = all.map((e) => ({ x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight, r: Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, e.offsetHeight / 2) }));
    if (!ok) return;
    dpr = Math.min(devicePixelRatio || 1, 2);
    const w = root.offsetWidth + pad * 2, h = root.offsetHeight + pad * 2;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  }
  const at = (i) => { // a part's box between the button and its own place
    const a = rects[0], b = rects[i + 1], p = parts[i].p, g = Math.min(1, Math.max(0, p)), s = 0.72 + 0.28 * g;
    const cx = a.x + a.w / 2 + (b.x + b.w / 2 - a.x - a.w / 2) * p, cy = a.y + a.h / 2 + (b.y + b.h / 2 - a.y - a.h / 2) * p;
    const w = (Math.min(a.w, b.w) + (b.w - Math.min(a.w, b.w)) * g) * s, h = (a.h + (b.h - a.h) * g) * s;
    return { cx, cy, w, h };
  };
  function paint() {
    const box = [], rad = [];
    const push = (cx, cy, w, h, r) => { box.push(cx + pad, cy + pad, w / 2, h / 2); rad.push(Math.min(r, w / 2, h / 2)); };
    push(rects[0].x + rects[0].w / 2, rects[0].y + rects[0].h / 2, rects[0].w, rects[0].h, rects[0].r);
    rest.forEach((el, i) => {
      const q = at(i), b = rects[i + 1], k = parts[i];
      push(q.cx, q.cy, q.w, q.h, b.r);
      el.style.transform = k.p === 1 ? '' : `translate(${(q.cx - b.x - b.w / 2).toFixed(2)}px, ${(q.cy - b.y - b.h / 2).toFixed(2)}px)`;
      el.style.opacity = k.p === 1 ? '' : Math.min(1, Math.max(0, (k.p - 0.55) / 0.35)).toFixed(3);
    });
    if (!ok || gl.isContextLost()) return;
    // the neck between two drops thins to nothing when they are home, so nothing stays glued
    const far = Math.min(1, ...parts.map((k) => k.p));
    const c = getComputedStyle(root).getPropertyValue('--split') || getComputedStyle(main).getPropertyValue('--split');
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(loc.uH, canvas.height); gl.uniform1f(loc.uDpr, dpr); gl.uniform1i(loc.uN, all.length);
    gl.uniform4fv(loc.uBox, new Float32Array(MAX * 4).map((_, i) => box[i] ?? 0));
    gl.uniform1fv(loc.uR, new Float32Array(MAX).map((_, i) => rad[i] ?? 0));
    gl.uniform1f(loc.uK, Math.max(0.01, o.bridge * Math.min(1, (1 - far) * 3))); gl.uniform3fv(loc.uCol, colour(c));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  let probe = null;
  function colour(c) { // any CSS colour, read back as numbers
    probe ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    probe.fillStyle = '#202126'; probe.fillStyle = c.trim() || '#202126'; probe.fillRect(0, 0, 1, 1);
    return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255);
  }
  const show = (on) => { if (!ok) return; root.toggleAttribute('data-painted', on); canvas.style.visibility = on ? '' : 'hidden'; };
  function settle() { show(false); for (const el of rest) { el.style.visibility = open ? '' : 'hidden'; el.inert = !open; } }
  function tick(now) {
    let dt = Math.min((now - last) / 1000, 0.05); last = now;
    const to = open ? 1 : 0;
    let moving = false;
    for (; dt > 0; dt -= 1 / 240) { // small fixed steps: the same spring at 60 and 120 Hz
      const h = Math.min(dt, 1 / 240);
      for (const k of parts) { k.v += (o.stiffness * (to - k.p) - o.damping * k.v) * h; k.p += k.v * h; }
    }
    for (const k of parts) if (Math.abs(to - k.p) < 0.002 && Math.abs(k.v) < 0.02) { k.p = to; k.v = 0; } else moving = true;
    paint();
    if (moving) raf = requestAnimationFrame(tick); else { raf = 0; settle(); }
  }
  function run(to) {
    if (to === open) return;
    open = to; main.setAttribute('aria-expanded', String(open)); measure();
    if (open) for (const el of rest) { el.style.visibility = ''; el.inert = false; }
    if (still.matches) { for (const k of parts) { k.p = open ? 1 : 0; k.v = 0; } paint(); return settle(); }
    show(true); paint();
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  const click = () => run(!open);
  const key = (e) => { if (e.key === 'Escape' && open) { run(false); main.focus(); } };
  const lost = (e) => { e.preventDefault(); show(false); };
  const back = () => { build(); measure(); paint(); show(!!raf); };
  const resize = new ResizeObserver(() => { measure(); paint(); });
  if (ok) {
    build(); root.style.isolation = 'isolate'; root.prepend(canvas);
    canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back);
  }
  main.addEventListener('click', click); root.addEventListener('keydown', key);
  measure(); settle(); paint(); resize.observe(root);
  return {
    open: () => run(true), close: () => run(false), toggle: click,
    play() { if (open) { run(false); setTimeout(() => run(true), 650); } else run(true); },
    set(n) { Object.assign(o, n); },
    destroy() {
      cancelAnimationFrame(raf); resize.disconnect(); main.removeEventListener('click', click); root.removeEventListener('keydown', key);
      for (const el of rest) { el.style.cssText = ''; el.inert = false; }
      root.removeAttribute('data-painted'); canvas.remove(); gl?.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

const FRAG = `#version 300 es
precision highp float;
uniform float uH, uDpr, uK, uR[${MAX}]; uniform int uN; uniform vec4 uBox[${MAX}]; uniform vec3 uCol;
out vec4 o;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uH - gl_FragCoord.y) / uDpr;
  float d = 1e4;
  for (int i = 0; i < uN; i++) {
    float b = box(p - uBox[i].xy, uBox[i].zw, uR[i]), h = clamp(0.5 + 0.5 * (b - d) / uK, 0.0, 1.0);
    d = mix(b, d, h) - uK * h * (1.0 - h);
  }
  float a = clamp(0.5 - d * uDpr, 0.0, 1.0);
  o = vec4(uCol * a, a);
}`;
