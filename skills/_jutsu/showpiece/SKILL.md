---
name: showpiece
description: "Internal genjutsu module - how a page people remember is made: real material, one idea held from the first screen to the last, scenes instead of sections, and looking rounds over the whole scroll. Loaded by paint and bunshin for a web page that sells by being looked at."
metadata:
  internal: true
---

# Showpiece

> A model that builds a page alone gives a good first version and stops there.
> The distance to a page people remember is one idea, real material, and the rounds after the
> first version.

---

## When to use it

A web page that sells by being looked at: a landing page, a brand, a portfolio, a shop, a maker,
an event, a product launch. In paint, full scope only, from scratch or in redesign mode.

Not for an app screen, a dashboard, a form, documentation, or an article: there, a scene stands
between people and their task. Not in preserve mode, and not when the brief asks for a plain page.

On a site, the home page is the showpiece. The inner pages take its world, its type and its
material, and stay quick to read.

---

## 1. Material first

The idea comes out of the material, so look at it before writing a thesis.

- **List what the project holds**: photographs, videos, product shots, drawings, captions, a
  logo. Open every image at a size where you can judge it. Make a contact sheet when there are many.
- **Video beats stills** when the owner has both: a gesture, a material that flows, the thing
  being made. Pull frames from it.
- **Ask for it when it is missing**, in one line: a folder of photographs and videos, in any
  order, sorted or not. It changes the result more than any other answer. Use only what the
  owner has the right to use.
- **Nothing at all**: the idea is carried by type, drawing and colour, made for this subject.
  Never stock, never a generated picture passed off as theirs, never a product drawn in divs.
- **The palette is read off the material.** So is the voice, when there are captions.

## 2. One idea

One sentence: **the thing this page does, taken from how the subject is made, used or
behaves.** Everything on the page is that sentence happening.

| Subject | The idea | Not an idea |
|---|---|---|
| A surfboard shaper | Liquid resin runs down the page and sets into each board | "Ocean colours and waves" |
| A classic car workshop | It is night; one neon tube, held by the visitor, reveals the cars | "Dark, premium, cinematic" |
| A fine-line tattooist | One unbroken line of ink draws everything from the name to the contact | "Elegant and minimal" |

These show the form, not the content: never reuse one. Test yours:

- **It is an event, not a mood.** It has a verb. A palette with an adjective is not an idea.
- **It belongs here.** Give it to the closest competitor: if it still fits, go back to the material.
- **It holds to the end.** Write what it does in the first scene, in the middle, in the last. If
  the middle is "then the sections fade in", it is an intro, not an idea.
- **It is one.** A second effect that does not serve it is cut, however good.
- **It stands still.** With no motion at all, the first screen already shows it.

Write it under the visual thesis as one labelled line: `The idea:` the sentence, then first
scene, middle, last scene.

## 3. Scenes, not sections

- **The subject is the star**: large, sharp, whole at least once. Cut it out when it deserves it,
  on its own real edge. Three great pictures beat twelve in a grid.
- **Each scene has its own composition.** Write the list before building: what is large, where it
  stands, what enters, what the eye reads first. Two scenes that share a layout: change one.
- **The transition belongs to the idea.** It is the resin, the light, the line; not a fade.
- **Few words.** A title, then one to three short sentences. Lists of services, practical details
  and answers go after the scenes or on another page. Nothing is invented to fill a gap.
- **Something to touch** that belongs to the idea, with a finger as well as a pointer, and
  reachable from the keyboard when it carries content.
- **Movement starts with the first scroll**, is damped, and always follows the visitor's hand: the
  page scrolls natively and nothing holds it back. Someone who stops anywhere sees a finished picture.
- **The end is a scene too**: the action to take, in the same world, not a footer on a flat ground.

Under reduced motion the same scenes stand still, complete, in the same order. Without
JavaScript every text and image is there.

Budget: 60 frames a second. Animate `transform` and `opacity`, one `requestAnimationFrame` for the
page, canvases asleep off screen, only the video in view playing.

## 4. The looking rounds

**The first version is never the one you deliver.** Once the whole page stands, look at all of
it, then fix, then look again: one round always, three at most.

**Look.** Captures at equal steps over the whole scroll, with their contact sheet. `shoot.mjs`
takes them from the files on disk, with no server (Node 22, and Chrome or Chromium):

```bash
# (skill-base block re-emitted above this line; <tmp> is a folder outside the project)
cat > <tmp>/desktop.json <<'JSON'
[{ "path": "/", "w": 1440, "h": 900, "prep": false, "sweep": 25, "out": "<tmp>/desktop.png" }]
JSON
cat > <tmp>/phone.json <<'JSON'
[{ "path": "/", "w": 402, "h": 714, "prep": false, "sweep": 20, "out": "<tmp>/phone.png" }]
JSON
node "$SKILL_BASE/orchestration/scripts/shoot.mjs" --root <folder of the built page> --shots <tmp>/desktop.json
node "$SKILL_BASE/orchestration/scripts/shoot.mjs" --root <folder of the built page> --shots <tmp>/phone.json
```

Give each call two minutes, one after the other. Read both contact sheets, then open at full size the first screen, every stop marked `flat`, and
anything you doubt. `webgl: "none"` in the result means a shader was captured as its fallback:
say so. With another browser tool, take the same captures. With none, say the page was never
seen, in the report's first lines, and hand the looking over.

**Write the list.** First what is right and must not move. Then the faults, numbered, each with
its stop, its size and its place on the screen: "phone, stop 7: the title touches the tip of the
board". Look for:

1. an empty, black or white screen between two scenes;
2. text under or against an object, or over a busy part of a picture;
3. two scenes with the same layout, or a stretch that turned into a catalogue;
4. remains of the old background around a cutout; feet or wheels that float;
5. a subject cut on the phone that is never seen whole;
6. a computed material that looks like plastic; a photograph left as a plain rectangle;
7. small text, and text too long for its scene;
8. an ending weaker than the beginning.

**Judge it once as a stranger**: from the contact sheet alone, can you say the idea, and whose
page it is? If the page is correct and ordinary, the fault is the composition, not the details:
rebuild the scene, or the page, and keep the idea.

**Fix the causes, then look again** at both sizes. Stop when a round finds nothing you would be
ashamed to show, or after the third; what is left goes into the report. Before the last round,
add one sweep at 393x660 and one at 440x796: a fix tuned to one phone height can miss the others.

---

## Red flags

| Thought | Reality |
|---|---|
| "The build passes and the first screen is beautiful" | You have seen one screen out of twenty-five. |
| "Each section gets its own effect, it will feel rich" | That is a demo reel. One idea, several scenes. |
| "I know what it looks like, I wrote the code" | Every fault in the list above passed a code review first. |
| "There are no photos, I will draw the product" | You will draw its category. Ask, or carry it with type. |
| "It is good enough, polishing is for later" | The rounds are where the page is made. |
