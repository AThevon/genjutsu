---
name: seals
description: "Internal genjutsu module - twelve tested web mechanisms (a picture out of a drop, a stub that tears, a text that makes room, a button that divides...), one dependency-free file each. Loaded by cast, paint and bunshin when the request names a seal, or when the thesis already needs one of these mechanisms."
metadata:
  internal: true
---

# Seals

> A seal is a way to move, never a look, and never the source of an idea.

Each seal is one JavaScript file in `web/`, run in Chrome with real pointer events, in light and
dark, at desktop and phone sizes, and with reduced motion. Also run in
WebKit's Linux build, the engine of Safari. Not measured on a physical phone, nor in Safari itself. They can be played at https://genjutsu.athevon.dev/seals.

---

## When to Use One

1. **The user names it** ("use the droplet seal"). Take the values given; keep the file's defaults
   for the rest.
2. **The thesis is already written, and its mechanism is here.** Then start from the tested file
   instead of writing it again.

**Never the other way round.** Do not read this list to find an idea: every page would end up with
the same twelve. If the thesis could keep its sentence with another mechanism, the seal is not
needed. One seal on a page, two at the very most.

| Seal | What changes | Trigger | Built with | Not for |
|---|---|---|---|---|
| `droplet` | A picture condenses from a drop of ink | Enter, scroll, click | WebGL2 | Grids, screenshots with small text |
| `slit` | A picture gives way to the next, line after line | Next, previous | WebGL2 | Fast browsing |
| `split` | A button divides into its choices | Press | WebGL2 under real buttons | Long labels |
| `rub` | A faint relief becomes a picture | Rubbing | Canvas 2D | Anything the visitor needs |
| `contour` | A paragraph makes room for an object | Drag, arrow keys | DOM | Long reading, links inside |
| `pressure` | Letters thicken under the hand | Pointer, press | CSS text stroke | Body text, very bold faces |
| `fold` | A panel unfolds along its creases | Its button | CSS 3D | A menu used all day |
| `tear` | A stub comes off, tooth by tooth | Drag, press | CSS clip-path | What can be undone |
| `carry` | A number turns over like a meter | The value changes | CSS transform | Counting up on load |
| `pluck` | A rule bends and rings | The pointer crosses it | SVG | Touch only pages |
| `pendulum` | Hung things swing | Scroll, push | CSS transform | Text read while scrolling |
| `sundial` | Shadows follow an hour | Clock, control | SVG | Dense or dark pages |

---

## How to Use One

Load the file (in the call that holds the skill base block), and copy it into the project, renamed the project's way:

```bash
load_ref seals web/droplet.js
```

- The head of the file gives the markup it expects, its resting state and its fallback. Read it.
- `export const options` holds every value that can be tuned, with its bounds. Set them for this
  product: the defaults are a start, not a decision.
- The default export takes the element and returns `play()`, `set(values)`, `destroy()` and what is
  its own (`progress`, `next`, `toggle`, `to`, `finish`, `hour`...). In React, Vue or Svelte: mount
  it once in an effect on a ref, and return `destroy` from the cleanup. `contour`, `pressure` and
  `carry` rewrite the content of their element: let the framework render that text once and then
  leave it alone.
- Port it to TypeScript or to the project's style when the project asks for it, and drop what this
  use does not need. Keep the resting state, the fallback, the keyboard path and `destroy`.
- The colours, the pictures and the words are the product's. The demo's are not to be copied.

**On Android and Apple** there is no tested version. Write the mechanism with `compose-graphics` or
`swiftui-graphics`, and tell the user that this port is new and what you could check of it.
