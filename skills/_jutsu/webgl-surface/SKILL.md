---
name: webgl-surface
description: "Internal genjutsu module - a shader over a real DOM image or element with raw WebGL2 and no dependency: sync with the page, damped input, rest state, fallback, budget. Loaded by cast, paint and bunshin when a web thesis needs a shader."
metadata:
  internal: true
---

# WebGL Surface

> A shader on something the page already shows, without a 3D library.
> This module is plumbing. It names no look: the thesis says what transforms and why.

---

## When to Use It

| The thesis needs | Use |
|---|---|
| An image or a video that deforms, melts, focuses, or turns into another | This module |
| A shape that morphs or merges with another | This module (a signed distance field), or an SVG path when the shapes are simple |
| A real 3D object, lights, a camera | `threejs-r3f` |
| Many drawn marks, no per-pixel effect | `canvas-generative` |
| A fade, a slide, a clip, a scale | CSS. A shader that CSS could replace is a cost with no result |

**The removal test.** Replace the shader with a 200ms fade. If the thesis still holds, ship the fade.

---

## The Rules

1. **The DOM element stays.** The `<img>` carries layout, alt text, selection and the resting
   state. The canvas is `aria-hidden` and never the only copy of the content.
2. **Hide the image only after the first drawn frame**, and show it again at rest, on
   `webglcontextlost`, and when the context cannot be created. No blank box, ever.
3. **At rest, draw nothing.** The last frame of the shader must equal the image (same box, radius,
   `object-fit`), so the canvas can be hidden with no visible jump. No idle loop.
4. **One `requestAnimationFrame` for the page**, asleep when nothing moves, when the surface is off
   screen (`IntersectionObserver`), and when the tab is hidden.
5. **Up to about four surfaces: one canvas inside each frame.** It scrolls with the page, so it
   cannot drift from the DOM, including on iOS. Browsers drop the oldest contexts past a limit, so
   beyond that use one shared canvas and draw each box in it.
6. **Cap the pixel ratio** at 1.75, and at 1.5 on a phone. Fragment cost grows with its square.
7. **Damp what follows a hand or a scroll**, by time and not by frame:
   `cur += (to - cur) * (1 - Math.exp(-rate * dt))`, with `rate` from 5 (heavy) to 12 (tight).
   `cur += (to - cur) * 0.1` runs twice as fast at 120Hz.
8. **Work in CSS pixels in the shader**, origin top left. A radius of 18 is then the same 18 as in
   the stylesheet.
9. **Reduced motion: no surface.** Show the image, or a short fade on a user's action.
10. **A picture from another origin needs CORS** (`crossorigin` and the header), otherwise
    `texImage2D` throws. Keep the image in that case.

---

## Hover

- Start on a real `pointermove`, not on `pointerenter`: an element that scrolls under a still
  cursor fires `pointerenter` and would jump to its hovered state.
- If the surface moves, test the pointer against its resting box, or hover flickers on and off.
- `@media (hover: hover)` only. On touch, the effect needs another trigger or none.

---

## Before You Call It Done

- [ ] Compare the last shader frame with the resting image: no shift, no colour change.
- [ ] Force a lost context (`WEBGL_lose_context`): the image is there.
- [ ] Start with WebGL off: the page is complete.
- [ ] Check light and dark grounds: a dark drop on a dark page is invisible.
- [ ] Say which devices were measured. A desktop GPU at 60fps says nothing about a phone.

## Reference

`references/surface.md`: the runtime (about 80 lines), a driver, and the building blocks a fragment
shader for a page usually needs. Load it before writing the first line of WebGL.
