// Slit: one picture gives way to the next, each line of it a little later than the line above.
//
// Changes: a picture into another. Trigger: the next / previous control of a series.
// Markup:  <figure><img><img hidden>...</figure>, same box, `position: relative`. Same-origin pictures.
// At rest: the current <img>. Without WebGL2 or with reduced motion: the pictures swap at once.
export const options = {
  duration: { value: 1100, min: 400, max: 2600, step: 100, unit: 'ms' },
  spread: { value: 0.55, min: 0, max: 0.9, step: 0.05 },
  stretch: { value: 0.35, min: 0, max: 1, step: 0.05 },
};

const still = matchMedia('(prefers-reduced-motion: reduce)');

export default function slit(figure, opts = {}) {
  const o = Object.fromEntries(Object.entries(options).map(([k, v]) => [k, opts[k] ?? v.value]));
  const imgs = [...figure.querySelectorAll('img')];
  let at = Math.max(0, imgs.findIndex((i) => !i.hidden)), raf = 0, s = null, busy = false;

  const show = (i) => { imgs.forEach((el, k) => { el.hidden = k !== i; el.style.opacity = ''; }); at = i; };
  function end(i) { cancelAnimationFrame(raf); show(i); s?.destroy(); s = null; busy = false; }

  async function go(i, dir = 1) {
    i = (i + imgs.length) % imgs.length;
    if (i === at || busy) return;
    if (still.matches) return show(i);
    busy = true;
    const from = at;
    try {
      await Promise.all([imgs[from].decode(), imgs[i].decode()]);
      s = surface(imgs[from], SLIT, { textures: [imgs[from], imgs[i]] });
    } catch { s = null; }
    if (!s) return end(i);
    const radius = parseFloat(getComputedStyle(imgs[from]).borderTopLeftRadius) || 0, t0 = performance.now();
    const next = [imgs[i].naturalWidth, imgs[i].naturalHeight];
    (function tick(now) {
      const t = Math.min(1, Math.max(0, now - t0) / o.duration);
      if (t === 1 || !s) return end(i);
      s.draw({ uT: t, uDir: dir, uSpread: o.spread, uStretch: o.stretch, uRadius: radius, uNext: next });
      raf = requestAnimationFrame(tick);
    })(t0);
  }
  return {
    next: () => go(at + 1, 1), previous: () => go(at - 1, -1), play: () => go(at + 1, 1),
    get index() { return at; },
    set(n) { Object.assign(o, n); },
    destroy() { if (busy) end(at); },
  };
}

const SLIT = `#version 300 es
precision highp float;
uniform vec2 uView, uTexSize, uNext; uniform vec4 uBox; uniform float uDpr, uT, uDir, uSpread, uStretch, uRadius;
uniform sampler2D uTex, uTex1;
out vec4 o;
vec2 cover(vec2 uv, vec2 size) {
  float R = uBox.z / uBox.w, T = size.x / size.y;
  return (uv - 0.5) * (R > T ? vec2(1.0, T / R) : vec2(R / T, 1.0)) + 0.5;
}
float ease(float t) { return t < 0.5 ? 8.0 * t * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 4.0) / 2.0; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr, uv = (p - uBox.xy) / uBox.zw;
  float late = uv.y * uSpread;                                       // each line starts a little later
  float t = clamp((uT - late) / (1.0 - uSpread), 0.0, 1.0), e = ease(t);
  float fast = 4.0 * t * (1.0 - t) * uStretch;                       // a moving line smears along its way
  float x = uDir > 0.0 ? uv.x : 1.0 - uv.x, edge = 1.0 - e;
  float px = 1.0 / uBox.z, k = smoothstep(edge - px, edge + px, x);
  float a = x + e * (1.0 - fast * 0.5), b = (x - edge) * mix(1.0, 0.6, fast) ;
  a = min(a, 1.0); b = max(b, 0.0);
  vec2 ua = vec2(uDir > 0.0 ? a : 1.0 - a, uv.y), ub = vec2(uDir > 0.0 ? b : 1.0 - b, uv.y);
  vec3 col = mix(texture(uTex, cover(ua, uTexSize)).rgb, texture(uTex1, cover(ub, uNext)).rgb, k);
  vec2 h = uBox.zw * 0.5, q = abs(p - uBox.xy - h) - h + uRadius;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
  float al = clamp(0.5 - d * uDpr, 0.0, 1.0);
  o = vec4(col * al, al);
}`;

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
