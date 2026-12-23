---
name: kai
description: "Release the genjutsu: open an existing web page in a real browser, scroll it, hover it, tab through it, and report what its motion really does - stalls, hovers that flicker, text that never appears, movement kept for people who asked for less. Fixes it when the code is here, then shows before and after. Use when a site feels janky, heavy or lifeless, or before shipping one. Takes a URL or a local HTML file."
allowed-tools: Bash, Read, Edit, Write, Grep, Glob
---

# Kai - Release

> An illusion is judged by the one who looks at it. Kai looks.

`cast` makes a page move. `kai` checks what a page that moves does to its visitor, from the
outside, with a real browser. Most of what it finds cannot be read in the code.

---

## Voice

Plain and short. Every finding is said as what the visitor lives, then the number, then the cause.
No score, no grade: a page is not a percentage.

---

## Iron Rules

1. **Measured or not said.** A finding comes from the report, or from something you then saw or
   measured yourself. Never add one from habit or from reading the code alone.
2. **Look before you fix.** A finding is a fact, not a verdict. Text that waits for a click, a loop
   that draws something slow: check, and drop what the page does on purpose. Say what you dropped.
3. **A page that is not the user's is only looked at.** One visit, no login, no form, no click.
4. **Do not add motion.** Kai repairs what is there. A page that lacks life is a job for `cast`:
   say so in one line.
5. **Say what was not measured.** Safari, a real phone, the graphics card. Never write "works on
   mobile" from this report.

---

## The Pipeline

### 1. Find the page

A URL or an HTML file is enough. When the user gives only a project, ask for the address where it
runs, or use the built files. Never start a dev server without asking.

### 2. Run it

`kai.mjs` is in `scripts/`, beside this file. Claude Code fills in the path; on any other host,
replace it with the directory you read this file from.

```bash
KAI_DIR="${CLAUDE_SKILL_DIR}"
OUT="${TMPDIR:-/tmp}/kai-before"
node "$KAI_DIR/scripts/kai.mjs" "https://example.com" --out "$OUT"
```

It takes one to three minutes: run it with a timeout of 300 seconds, or in the background. It needs Node 22 and an installed Chrome or Chromium, and installs nothing.
Write reports outside the project. If it cannot run (no browser, no network, a host without a
shell), say so and stop: reading the code is not a replacement for this check.

Then look at `first-screen.png` and `phone.png`: a cookie wall, a login or a blank page means the
rest of the report is about that, not about the site.

### 3. Read it

| Finding | What it usually is | What to check before you say it |
|---|---|---|
| `never-shown`, `reduced-lost`, `script-only` | A reveal whose trigger does not fire, or a hidden state written in the CSS with no way out | Is it a tab, a menu, a step the visitor opens? Then drop it |
| `hover-shakes` | The element moves away from the pointer that hovers it | Nothing: it is always a fault. Move a child, or keep the hit area still |
| `scroll-stalls`, `phone-stalls` | Work started by the scroll: a canvas built, a layout read in a loop, an image decoded | The place it names, in the code. A processor slowed four times is not a phone: say "on a slow machine". When the report says the browser has no graphics card, the times of a canvas are overstated: name the place, not the number |
| `scroll-heavy` | Work done on every frame, seen or not | What runs off screen |
| `idle-loop` | An animation loop with nothing to draw | Stop it when it settles, off screen, and in a hidden tab |
| `layout-motion` | `width`, `height`, `top` animated | A one-off on a small element costs nothing: drop it |
| `jumps` | Something without a reserved size | The element it names |
| `reduced-moves`, `reduced-ignored` | The media query is missing, or script motion does not read it | A change of colour or a fade is allowed; travel, zoom and parallax are not |
| `focus-hidden` | `outline: none` with nothing in its place | Nothing: it is always a fault |
| `one-entrance`, `endless`, `hover-mute` | Habit | An opinion: give it as one, last |

### 4. Say it

Start with the sentence the user needs: what a visitor lives on this page. Then the findings worth
acting on, the worst first, one or two lines each: what happens, where, the number, the cause when
you have it. Then what was dropped and why, and what was not measured. Seven at most.

### 5. Fix it, when the code is here

Only when the project in the working directory is the page that was measured. Say which findings you
will fix and wait for the yes, unless the user already asked for the fix. Fix causes, one at a time,
in the project's own way of writing. Keep every intended motion: removing the animation is not
repairing it.

Then measure the new version the same way (a build or a local page, never the deployed one, which
has not changed) and compare:

```bash
node "$KAI_DIR/scripts/kai.mjs" "http://localhost:4321" --out "${TMPDIR:-/tmp}/kai-after"
node "$KAI_DIR/scripts/kai.mjs" compare "${TMPDIR:-/tmp}/kai-before/report.json" "${TMPDIR:-/tmp}/kai-after/report.json" --out "${TMPDIR:-/tmp}/kai-after"
```

Give the result as it is, new findings included. `before-after.png` is a picture the user can
share; give its path. Never post it anywhere yourself.
