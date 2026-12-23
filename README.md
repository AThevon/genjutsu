<p align="center"><img src="./assets/logo.png" alt="genjutsu logo: the character 幻, illusion" width="160" /></p>

<h1 align="center">genjutsu</h1>

<p align="center"><em>The art of illusion.</em><br />
Agent skills that make an interface move, give a product its look, and build a whole website.<br />
For Claude Code, Codex, Cursor, Gemini CLI and every agent that runs skills.</p>

<p align="center"><a href="https://genjutsu.athevon.dev"><strong>Website</strong></a> · <a href="#an-example"><strong>Example</strong></a> · <a href="https://genjutsu.athevon.dev/docs"><strong>Documentation</strong></a> · <a href="https://genjutsu.athevon.dev/docs/install"><strong>Install</strong></a> · <a href="https://github.com/AThevon/genjutsu/discussions"><strong>Discussions</strong></a></p>

<p align="center">
  <a href="https://github.com/AThevon/genjutsu/releases/latest"><img src="https://img.shields.io/github/v/release/AThevon/genjutsu?style=flat-square&color=b11523&label=release" alt="Latest release" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-b11523?style=flat-square" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/agents-Claude%20Code%20%C2%B7%20Codex%20%C2%B7%20Cursor%20%C2%B7%20Gemini%20CLI%20%C2%B7%20more-b11523?style=flat-square" alt="Agents: Claude Code, Codex, Cursor, Gemini CLI and more" />
  <img src="https://img.shields.io/badge/tested%20on-Claude%20Code-b11523?style=flat-square" alt="Tested on Claude Code" />
  <a href="https://github.com/sponsors/AThevon"><img src="https://img.shields.io/badge/sponsor-b11523?style=flat-square&logo=githubsponsors&logoColor=white" alt="Sponsor on GitHub" /></a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/AThevon/genjutsu-examples/readme-2026-12-20/readme-media/hero-site.webp" alt="The opening of genjutsu.athevon.dev: the red brushed 幻 is written stroke by stroke, each stroke with its easing curve named under it, then a browser window, an Android phone and an iPhone appear around it and replay it, each with its own easing and its own spelling of the same motion" width="800" /><br />
  <sub>genjutsu.athevon.dev, rebuilt by <code>bunshin</code> in one night.</sub>
</p>

genjutsu gives your coding agent taste in motion and design.
Before it writes a line, it shows you how the interface should look and move, and waits for your yes.
Then it builds it in your stack, and checks its own work for the defaults every model reaches for.

## Install

```bash
npx skills add https://genjutsu.athevon.dev -g
```

Then describe what you want to your agent, or call the `genjutsu` skill by name.
That one command works for Claude Code, Codex, Cursor, Gemini CLI and the other agents it finds on your machine.
Use the URL: `npx skills add AThevon/genjutsu` installs the skills without their modules.

In Claude Code you can also install it as a plugin, which adds `/genjutsu:cast`, `/genjutsu:paint`, `/genjutsu:bunshin` and `/genjutsu:kai` (one line since 2.1.275):

```
/plugin install genjutsu --marketplace AThevon/genjutsu
```

Older Claude Code, Cursor's plugin, claude.ai, Cowork, project scope and updates: [the install guide](https://genjutsu.athevon.dev/docs/install).

## Three skills, three scales

| | For | You get |
|---|---|---|
| [**`cast`**](https://genjutsu.athevon.dev/docs/cast) | one interface that should move | an interaction thesis you approve, then the motion written in the stack you already use |
| [**`paint`**](https://genjutsu.athevon.dev/docs/paint) | a product's whole look | a visual identity, a design system in your repo, the page, and an audit |
| [**`bunshin`**](https://genjutsu.athevon.dev/docs/bunshin) | a whole website | a team of agents under one art director: research, one builder per page, reviews and fix rounds, then a report of what was verified |

And one that builds nothing: **`kai`** opens an existing page in a real browser, scrolls it, hovers it, tabs through it, and tells you what its motion does to a visitor. Give it a URL. When the code is here it fixes what it found, and shows before and after.

Not sure which one? Describe the result you want and genjutsu picks.
It covers Web (React, Vue, Svelte, Astro, plain CSS, Three.js, Canvas), Android (Jetpack Compose) and Apple (SwiftUI); `bunshin` is web only for now, and needs an agent that can run subagents.

## An example

Same brief, same model, two ways. Given the chef's words and photos, Claude Code alone made a warm off-white page in Fraunces, with three of the tells genjutsu catalogues. With genjutsu, it made this. [Both side by side on the site](https://genjutsu.athevon.dev/#proof).

<!-- genjutsu:examples:start -->
### `bunshin` · Chef Ovatio: a private chef's seven-page site (Astro)

<a href="https://github.com/AThevon/genjutsu-examples/blob/readme-2026-12-20/chef-ovatio/receipt.md"><img src="https://raw.githubusercontent.com/AThevon/genjutsu-examples/readme-2026-12-20/readme-media/chef-ovatio/clip.webp" alt="Scrolling the Chef Ovatio home: the yellow sky turns orange as the plate sinks into the cobalt sea, the header shrinks to a bar, then &#x27;La même cuisine, deux façons de la partager&#x27;, the Recevoir and Conseiller doors, and the &#x27;Ce qui arrive à table&#x27; section with its first plates." width="720" /></a>

A real private chef's site, seven pages in French and English, made from his public Instagram profile and two answers; scrolling the home, the plate sets like a sun behind a cobalt horizon.

<sub>the run `bunshin` was extracted from, made with genjutsu 4.0.0's `paint`, with Impeccable, before `bunshin` shipped · `claude-opus-5-5` · about 10.5M subagent tokens (main session not measured) · 1 human edit · 2026-09-29. The edit, made since: door titles that could not be read across their photos now stand on them. The last fix round was not reviewed. Filmed from the live site, whose contact details are still blank.</sub><br />
[Receipt](https://github.com/AThevon/genjutsu-examples/blob/readme-2026-12-20/chef-ovatio/receipt.md) · [Live demo](https://chef-ovatio.demos.genjutsu.athevon.dev)

One of nine recorded examples. The other eight, including the three that came out plain or thin and [the one SwiftUI case, six runs of one prompt](https://github.com/AThevon/genjutsu-examples/blob/readme-2026-12-20/etale-ios/receipt.md), are in [genjutsu-examples](https://github.com/AThevon/genjutsu-examples/tree/readme-2026-12-20); the site has its own gallery at [genjutsu.athevon.dev/examples](https://genjutsu.athevon.dev/examples).
<!-- genjutsu:examples:end -->

## The seals

Twelve motions to [play with on the site](https://genjutsu.athevon.dev/seals): a picture that condenses from a drop of ink, a ticket that tears tooth by tooth, a text that makes room for the stone you drag through it.
Tune one, copy its prompt, give it to your agent.
Each is one file of plain JavaScript, with no library. It brings the way to move; the look stays yours.

genjutsu does not pick from that list on its own. For a page or more, `cast` writes several ideas drawn from your product, strikes the one every agent would have given, and lets the shell draw among the best three. That is why two runs on the same brief do not give the same page.

## The room

Every proposal lands in the room, a page genjutsu opens in your browser: the motion actually played, variants side by side, colours with their contrast measured.
Replay it, slow it down, pin a note, pick a take, and confirm with one click.
No easing jargon needed; the numbers are there for whoever wants them.

<p align="center"><img src="./assets/room.png" alt="The room: three takes of an inbox entrance played side by side, the picked one outlined in red, ready to confirm" width="880" /></p>

genjutsu also keeps a catalogue of the defaults a model reaches for when nobody asked (a numbered eyebrow, three equal cards, an invented `ESTD. 2018`), and one command lists them in any project with their `file:line`: [the tells](https://genjutsu.athevon.dev/docs/tells).

## Privacy

genjutsu is instructions and a few local scripts: no server, no account, no telemetry.
It sends nothing itself, installs nothing on its own, and its room listens on 127.0.0.1 behind a token.

<details>
<summary>What runs on your machine, and what can leave it</summary>

- **On your machine.** The skills ask your agent to read and edit your project and to run local commands: your own build and dev server, `python3` for the audit (`design-audit/scripts/audit.py`) and the design dataset search (`ui-ux-pro-max/scripts/search.py`, which reads CSV files shipped with the plugin), `node` for the room (`room/scripts/room.mjs`) in `bunshin`, for the screenshots (`orchestration/scripts/shoot.mjs`, which drives your installed Chrome or Chromium headless against your build folder) and, in `kai`, for the check (`kai/scripts/kai.mjs`, which opens the address you give in that same browser, headless, and never clicks or types a word). None of these scripts installs anything; when a change needs a library (GSAP, Motion, Three.js), your agent adds it with your package manager, as one more edit to review.
- **The room** listens on 127.0.0.1 only, on a port the system picks, behind a token in its URL, and opens in your browser. Set `GENJUTSU_ROOM_HOST` to bind another address, for example over SSH.
- **What leaves your machine.** Nothing is sent by genjutsu itself. The room page loads the Google Fonts a proposal names from fonts.googleapis.com, and shows images from the addresses a sheet gives. `cast`, `paint` and `bunshin` let your agent search the web for current library documentation, and `bunshin` reads the pages and profiles you point it at. `bunshin` offers once to install [Impeccable](https://impeccable.style) with `npx impeccable install`, and only runs it if you say yes.
- **Feedback.** A finished run prints a link to a prefilled GitHub discussion. It is never opened or posted for you, and it carries nothing from your project.

</details>

## What is tested

genjutsu is developed and run on Claude Code with Claude models; other agents are supported and not yet tested by the maintainer.
One SwiftUI case and no Android run are recorded.
The evals compare runs with and without genjutsu on a few briefs, three runs each: small numbers, graded by us or by a model, not an independent benchmark. [The last result and its method](./evals/README.md#the-last-published-result).

## Feedback

Every finished run ends with a link: [how did it come out?](https://github.com/AThevon/genjutsu/discussions/new?category=run-reports) A run that came out wrong helps as much as one that came out well.
Questions and ideas go to [Discussions](https://github.com/AThevon/genjutsu/discussions); to contribute, start with [CONTRIBUTING.md](./CONTRIBUTING.md).

## Credits and license

genjutsu vendors the design dataset of [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (MIT), hands `bunshin`'s direction to [Impeccable](https://impeccable.style) when it is installed, and took the idea of naming a model's defaults from [taste-skill](https://github.com/Leonxlnx/taste-skill). The rest is in [CREDITS.md](./CREDITS.md).

[MIT](LICENSE), free. If it saved you a few rounds of generic output, you can [sponsor it](https://github.com/sponsors/AThevon).

<p align="center">
  Built by <a href="https://athevon.dev"><strong>Adrien Thevon</strong></a>, software engineer in Toulouse. Also mine: <a href="https://github.com/AThevon/TokenEater">TokenEater</a>, a native macOS monitor for Claude usage limits, and <a href="https://wibble.pet">wibble</a>, a small 3D creature that lives on your Mac desktop.<br />
  <sub>Formerly <code>creative-excellence</code> (v2.x): the migration steps are in <a href="./CHANGELOG.md#v300---2026-04-26">CHANGELOG.md, v3.0.0</a>. Not related to Higgsfield Genjutsu, the video tool.</sub>
</p>
