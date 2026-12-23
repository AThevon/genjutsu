// Droplet: a picture condenses out of one drop of ink.
//
// Changes: a picture, from a drop to its own box. Trigger: entering the screen, scroll, or a click.
// Markup:  <figure><img src alt></figure>, the figure as big as the image, `position: relative`.
// At rest: the plain <img>. Without WebGL2, with a lost context or reduced motion: the plain <img>.
export const options = {
  duration: { value: 1800, min: 600, max: 4000, step: 100, unit: 'ms' },
  wave: { value: 0.6, min: 0, max: 1, step: 0.05 },
  seed: { value: 0.22, min: 0.08, max: 0.6, step: 0.02 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default function droplet(figure, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const img = figure.querySelector('img');
  let s = null, raf = 0, from = 0, at = 1, dead = false;
  const ready = img.decode().then(() => {
    if (dead || still.matches) return;
    try { s = surface(img, DROPLET, { bleed: 40 }); } catch { s = null; } // a cross-origin picture: keep it plain
    if (s) resize.observe(figure);
  }, () => {});
  const resize = new ResizeObserver(() => { if (s) { s.size(); progress(at); } }); // sizing a canvas clears it
  const rgb = (el) => getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255);

  // 0 is the drop, 1 the picture. Drive it from a scroll position, or let play() do it.
  function progress(p, now = performance.now()) {
    if (!s) return;
    at = p;
    if (p >= 1) return s.rest();
    const radius = parseFloat(getComputedStyle(img).borderTopLeftRadius) || 0;
    // the ink is the page's own text colour, so the drop reads on a light and on a dark ground
    s.draw({ uProg: Math.max(0, p), uTime: now / 1000, uWave: o.wave, uSeed: o.seed, uRadius: radius, uInk: rgb(figure) });
  }
  function tick(now) {
    const t = Math.min(1, (now - from) / o.duration);
    progress(ease(t), now);
    raf = t < 1 ? requestAnimationFrame(tick) : 0;
  }
  return {
    progress,
    async play() {
      await ready;
      if (!s || dead) return;
      cancelAnimationFrame(raf); from = performance.now(); raf = requestAnimationFrame(tick);
    },
    set(next) { Object.assign(o, next); },
    destroy() { dead = true; cancelAnimationFrame(raf); resize.disconnect(); s?.destroy(); },
  };
}

// One shader over one DOM image. Raw WebGL2, no dependency.
// The <img> stays in the page: it carries the layout, the alt text and the resting state.
// The canvas exists only while something moves, and scrolls with the page because it sits inside it.
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

function surface(img, frag, { bleed = 0, maxDpr = 1.75, textures = [img] } = {}) {
  const frame = img.parentElement; // position: relative, same box as the image
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:absolute;left:${-bleed}px;top:${-bleed}px;max-width:none;pointer-events:none;visibility:hidden`;
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null; // the image is already there: that is the fallback

  let prog, loc, dead = false, w = 0, h = 0, dpr = 1;
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  // WebKit can refuse a picture it has decoded but not painted yet: copy it through a 2D canvas then.
  function upload(source) {
    const put = (x) => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, x); return gl.isContextLost() || gl.getError() === gl.NO_ERROR; };
    if (put(source)) return;
    const c = Object.assign(document.createElement('canvas'), { width: source.naturalWidth, height: source.naturalHeight });
    c.getContext('2d').drawImage(source, 0, 0);
    if (!put(c)) throw new Error('the picture could not be uploaded'); // the caller keeps the plain picture
  }
  function build() {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog); gl.useProgram(prog);
    loc = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(prog, i); loc[u.name] = gl.getUniformLocation(prog, u.name); }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    textures.forEach((source, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      upload(source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (loc[`uTex${unit || ''}`]) gl.uniform1i(loc[`uTex${unit || ''}`], unit);
    });
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, maxDpr);
    w = frame.clientWidth; h = frame.clientHeight;
    canvas.width = Math.round((w + bleed * 2) * dpr); canvas.height = Math.round((h + bleed * 2) * dpr);
    canvas.style.width = `${w + bleed * 2}px`; canvas.style.height = `${h + bleed * 2}px`;
  }
  // Give the page back to the image: at rest, on a lost context, on destroy.
  function rest() { canvas.style.visibility = 'hidden'; img.style.opacity = ''; }
  function draw(values) {
    if (dead || gl.isContextLost()) return rest();
    gl.viewport(0, 0, canvas.width, canvas.height);
    const all = { uView: [w + bleed * 2, h + bleed * 2], uBox: [bleed, bleed, w, h], uDpr: dpr, uTexSize: [img.naturalWidth, img.naturalHeight], ...values };
    for (const k in all) {
      if (!loc[k]) continue;
      const v = all[k];
      if (typeof v === 'number') gl.uniform1f(loc[k], v); else gl[`uniform${v.length}fv`](loc[k], v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.style.visibility = 'visible'; img.style.opacity = '0'; // only once a frame exists
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); rest(); });
  canvas.addEventListener('webglcontextrestored', build);
  build(); size(); frame.append(canvas);
  return { draw, rest, size, destroy() { dead = true; rest(); canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}

const DROPLET = `#version 300 es
precision highp float;
uniform vec2 uView, uTexSize; uniform vec4 uBox; uniform float uDpr;
uniform sampler2D uTex;
uniform float uProg;    // 0 = the drop, 1 = the image at rest
uniform float uTime, uWave, uSeed, uRadius;
uniform vec3 uInk;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 grad(vec2 i) { float a = hash(i) * 6.2831853; return vec2(cos(a), sin(a)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dot(grad(i), f), dot(grad(i + vec2(1, 0)), f - vec2(1, 0)), u.x),
             mix(dot(grad(i + vec2(0, 1)), f - vec2(0, 1)), dot(grad(i + 1.0), f - 1.0), u.x), u.y);
}
float box(vec2 p, vec2 b, float r) { r = min(r, min(b.x, b.y)); vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr; // css px, origin top left
  vec2 half_ = uBox.zw * 0.5, q = p - uBox.xy - half_;
  float e = uProg, left = 1.0 - e;
  float drop = min(half_.x, half_.y) * uSeed;
  vec2 b = mix(vec2(drop), half_, vec2(e, e * e * (3.0 - 2.0 * e)));
  float r = mix(max(drop, min(b.x, b.y) * 0.9), uRadius, e * e);
  // the outline breathes like a drop, and is exactly the image's box at rest
  float d = box(q, b, r) + noise(q * 0.0075 + uTime * 0.35) * 70.0 * uWave * smoothstep(0.0, 0.25, left) * mix(0.35, 1.0, smoothstep(0.0, 0.35, e));
  float a = clamp(0.5 - d * uDpr, 0.0, 1.0);
  if (a <= 0.0) { o = vec4(0.0); return; }
  vec2 uv = (q / uBox.zw) * mix(0.8, 1.0, e) + 0.5;
  uv += vec2(noise(uv * 3.0 + uTime * 0.3), noise(uv * 3.0 + 7.3 - uTime * 0.3)) * 0.09 * left * uWave;
  float R = uBox.z / uBox.w, T = uTexSize.x / uTexSize.y;                // object-fit: cover
  vec2 t = (uv - 0.5) * (R > T ? vec2(1.0, T / R) : vec2(R / T, 1.0)) + 0.5;
  vec3 col = texture(uTex, t).rgb;
  // the picture rises from the middle of the ink outward, the rim stays ink to the end
  float far = length(q / half_) / 1.4142;
  float front = e * 1.6 - 0.35 + noise(uv * 4.0 + uTime * 0.3) * 0.34 * smoothstep(0.0, 0.2, left);
  col = mix(uInk, col, 1.0 - smoothstep(front - 0.045, front, far));
  o = vec4(col * a, a);
}`;
