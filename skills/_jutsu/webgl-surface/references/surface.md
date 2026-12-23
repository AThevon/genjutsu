# Surface Reference

The runtime below was run in headless Chrome on 2026-12-23, desktop and phone viewports, with a
lost context and with WebGL off. It was not measured on a physical phone.

## The runtime

`img` sits in a parent with `position: relative` and the same box. `bleed` is the room, in CSS
pixels, an effect needs outside that box. Decode the image before calling it.

```js
// One shader over one DOM image. Raw WebGL2, no dependency.
// The <img> stays in the page: it carries the layout, the alt text and the resting state.
// The canvas exists only while something moves, and scrolls with the page because it sits inside it.
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

function surface(img, frag, { bleed = 0, maxDpr = 1.75 } = {}) {
  const frame = img.parentElement; // position: relative, same box as the image
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = `position:absolute;left:${-bleed}px;top:${-bleed}px;max-width:none;pointer-events:none;visibility:hidden`;
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null; // the image is already there: that is the fallback

  let prog, loc, tex, dead = false, w = 0, h = 0, dpr = 1;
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
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    upload(img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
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
```

A WebGL2 texture of any size can carry mipmaps. A restored context calls `build` again: draw the
next frame from the current state.

## The driver

One loop for every surface, asleep when all are settled.

```js
const items = []; // { s: surface(...), cur, target: () => number, seen }
let raf = 0, last = 0;
const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };

function tick(now) {
  raf = 0;
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  let busy = false;
  for (const it of items) {
    if (!it.seen) continue;
    const to = it.target();
    it.cur += (to - it.cur) * (1 - Math.exp(-7 * dt));
    if (Math.abs(to - it.cur) < 0.001) it.cur = to;
    if (it.cur >= 1) it.s.rest();
    else { it.s.draw({ uProg: it.cur, uTime: now / 1000 }); busy = true; }
  }
  if (busy) wake();
}
// IntersectionObserver sets `seen` and wakes; scroll (passive) wakes; ResizeObserver calls s.size().
```

A settled surface whose shader still moves with `uTime` keeps the loop alive on purpose. That is a
perpetual motion: the thesis has to ask for it.

## Building blocks

The start of every fragment shader here: CSS pixels, origin top left, the box in `uBox`.

```glsl
#version 300 es
precision highp float;
uniform vec2 uView, uTexSize; uniform vec4 uBox; uniform float uDpr;
uniform sampler2D uTex;
out vec4 o;

vec2 page() { return vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr; }

// object-fit: cover, so the last frame equals the <img>
vec2 cover(vec2 uv) {
  float R = uBox.z / uBox.w, T = uTexSize.x / uTexSize.y;
  return (uv - 0.5) * (R > T ? vec2(1.0, T / R) : vec2(R / T, 1.0)) + 0.5;
}
```

**Shapes as distances.** Negative inside, positive outside, in pixels. Two shapes merge with `smin`,
one is cut from the other with `max(a, -b)`, and the edge is antialiased by the distance itself.

```glsl
float roundBox(vec2 p, vec2 b, float r) { // b = half size
  r = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float smin(float a, float b, float k) { // k = width of the liquid bridge, px
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
// float a = clamp(0.5 - d * uDpr, 0.0, 1.0);  o = vec4(col * a, a);  premultiplied
```

**A morph is a mix of two distances**, plus noise that is zero at both ends:
`d = mix(dA, dB, e) + noise(p) * amount * 4.0 * e * (1.0 - e)`. Noise left on at `e = 1` is what
makes the last frame jump when the image takes over.

**Displacement** offsets the coordinate, never the colour: `uv += flow * strength * (1.0 - e)`.
Clamp to the edge, and scale the picture up a little while it moves so no border shows.

**Depth from a flat picture** needs a depth map (white = near). Offset by
`tilt * (depth - focus) * strength`, keep `strength` under about 0.04, and read an estimated map
blurred (`textureLod(uDepth, uv, 2.5)`), otherwise the subject tears at its outline.

**Velocity** is a damped value too. Feed the smoothed scroll speed, clamp it, and let it return to
zero: a raw wheel delta makes the plane shake.
