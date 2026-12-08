# Impeccable, inside bunshin

[Impeccable](https://impeccable.style) (Apache 2.0, by Paul Bakaus) is a design skill with a
command-line tool. When it is installed, bunshin delegates two steps to it: **the product
interview** and **the choice of a visual direction**, drawn rather than defaulted. It also brings
its quality floor, its anti-pattern detector, image provenance, and two of its shipped
subagents, the finish reviewer and the documenter.

genjutsu never bundles it and never installs it without a yes. The verbs below were checked
against the Impeccable skill 4.13.2 on 2026-12-08 (`_jutsu/VERSIONS.md`, "Orchestration"). When
the installed version differs, its own entry file and references win over this page: read them.

**Its hand, in the room.** Impeccable draws the direction; the user chooses it in the room, with
every other gate of the run, not on a second page. Its decision payload is written exactly as
`serve-question --schema` prints it, then turned into a `directions` sheet by
`room.mjs impeccable`, and the room's answer comes back with an `impeccable` field in the shape
of Impeccable's ANSWER. Impeccable's own page (`serve-question --start`) is not opened.

**What a signed-in CLI uploads.** From Impeccable 4.9.0, a CLI signed in with `impeccable login`
uploads each DESIGN.md and each saved critique report in full, and the counts of a full `detect`
of a git repo; signed out, it uploads none of these. The documenter's DESIGN.md is the file of
this run concerned. Its off switches are Impeccable's own: `impeccable health design off`,
`impeccable critiques off`, `impeccable health off`.

## Finding it

```bash
# Impeccable in any agent's skills folder: the common ones first, then any
# .<agent>/skills or .<agent>/<x>/skills in the project, then in the home folder.
imp_cands() {
  printf '%s\n' .claude/skills/impeccable .agents/skills/impeccable "$HOME/.claude/skills/impeccable" "$HOME/.agents/skills/impeccable"
  for imp_root in "$PWD" "$HOME"; do
    find -L "$imp_root" -mindepth 1 -maxdepth 1 -type d -name '.?*' 2>/dev/null | while read -r imp_top; do
      case "$imp_top" in */.git|*/.cache|*/.npm|*/.Trash|*/node_modules) continue ;; esac
      find -L "$imp_top" -mindepth 2 -maxdepth 3 -type d -path '*/skills/impeccable' 2>/dev/null
    done
  done
}
imp_cands | while read -r d; do
  # The entry file's name is assembled from parts: the bundle rewrites it when spelled out.
  e="$d/SKILL"
  if [ -f "$e.md" ]; then echo "impeccable: $d ($(sed -n 's/^version: //p' "$e.md" | head -1))"; break; fi
done
```

Call its launcher by the directory found, `<dir>/scripts/impeccable <verb>`: a project install
puts nothing on the `PATH`. A verb has no `--help`: `concept-seed --help` deals a real roll; the
usage of each verb is in the reference that calls it. The launcher downloads a self-contained binary on first run; no
runtime is needed. Run `<dir>/scripts/impeccable context` once per session, from the project
root.

**Not installed?** At the summoning gate, offer it once: `npx impeccable install --project -y`
(or `--global`). A no, or a headless run, means bunshin runs without it (below).

## Who leads what

| Step | With Impeccable | genjutsu's part |
|---|---|---|
| Boot | `context`, once, from the project root | the skill-base block, the modules |
| Product interview | the questions of its `reference/init.md` Step 3, and those `new-work` asks before the draw, batched into the summoning gate | the tier question, first |
| PRODUCT.md | written in the format of its `init` Step 4, facts only | none |
| Direction | `new-work`: seven worlds ordered before the draw, `concept-seed --scope direction`, challengers judged, raises taken | an interaction thesis and an `Allowed patterns:` line on every card |
| Decision page | the payload, in the shape `serve-question --schema` prints | the room: `room.mjs impeccable` turns it into a `directions` sheet, posted and waited on like every gate |
| Contract | `surface-brief write <home route file> <body-file> <every other route file>` | the interaction thesis written into the contract |
| Quality floor | `reference/craft-floor.md`, read before any UI edit | `tells`, loaded right after the direction |
| Detector | `detect --json <source folders>` | `audit.py --group tells` |
| Provenance | `embed-prompt <file> --prompt "<origin>"`, then `embed-prompt --scan <asset folders>` | none |
| Finish review | the shipped finish reviewer, spawned by the agent type the host lists (Claude Code: `impeccable-finish-reviewer`) | the other lenses |
| Documentation | the shipped documenter (Claude Code: `impeccable-documenter`): DESIGN.md and `.impeccable/design.json` | AGENTS.md, the final report |

## The direction round, the way bunshin runs it

0. **Read DESIGN.md's frontmatter first.** A `world: "<id>"` line there means `impeccable world`
   seeded this project from a world of Impeccable's catalogue. When no code carries that world
   yet (a first build), the user has already chosen it: draw without `--replace-world`, follow
   what the draw prints (it names the seeded world and deals no others), and the documenter's
   choice at SEAL is `refresh`. When the site already carries it and this run replaces it (a
   redesign), add `--replace-world` to the draw and to every re-roll, and the documenter's choice
   is `overwrite`, with a line telling it that this world replaced the seeded one. Neither case is
   a question for the user.
1. Load Impeccable's `reference/new-work.md`, then the file its "Create or replace the visual
   world" section names (`reference/new-work-world.md` in 4.13), and follow them, except their
   questions: those were asked at the summoning gate, and are not asked again. Name the product's one mechanism, the
   target's real scene, their cultural world, the page the whole category publishes, and its
   predictable opposite.
2. Write **seven concrete visual worlds** drawn from the target's own world (objects, places,
   rituals, graphic traditions), across at least three families of material, **ordered before
   the draw**.
3. `<dir>/scripts/impeccable concept-seed --scope direction --mode <mode>`, the mode taken from
   the surface as Impeccable's own entry file defines it: `persuade` when the visitor must decide
   and act (a service that takes requests), `experience` when the work itself leads (a portfolio,
   a gallery, a maker's showcase), `read` for documentation, `operate` for an app people work in.
   The draw assigns an index of your list and deals challengers from its catalogue. Judge each
   challenger (wins, competitive, declined) and take one discipline from each declined one: that
   is the raise.
4. **Every card carries genjutsu's interaction thesis** (timing range, hover, scroll, forbidden
   patterns) and its `Allowed patterns:` line, on every card, the canon card and the declined
   challengers included, as two keys of the card: `motion` (the interaction thesis, one or two
   sentences) and `allowed` (the line). The room shows them as their own lines; Impeccable's page
   would refuse them, which is one reason the hand goes to the room. Run `serve-question
   --schema` first (it prints the shape and the rules without opening anything) and write the
   payload in that shape: every option's `kind`, `catalogId` on each challenger, the verdicts,
   `raised` on the assigned card, `canonCard`, `reroll` with its registers, `steer`.
5. **bunshin builds code-led, always.** It runs no comp round and no `build-phase` state machine:
   set `"buildPath": {"value": "code", "toggle": false}` (the `--schema` example shows a comp-led
   payload: do not copy that part), and never ask Impeccable's comp-first question. Give
   each card its first viewport as `html`, a path to one self-contained HTML file (1440 by 900, or
   `"htmlFrame": "390x844"` for a phone-first surface) in that card's palette, type and world: the
   room draws it in full, not as Impeccable's skeleton, so write it as the first screen the
   direction would ship, with the product's real copy, and responsive: the room offers the same
   file at 390 wide behind a mobile toggle, and a fixed 1440 layout breaks there. When the host can generate images, a card
   may also carry a `comp`; the room shows it once the file exists, and the chosen one rides to
   the finish review as a critique reference, never as an approved comp. A declined challenger
   gets neither: its catalog art is its face.
6. **The decision, in the room.** Load the room (`load_skill room`) when it is not loaded yet, then,
   in one shell call:

   ```bash
   node "$SKILL_BASE/room/scripts/room.mjs" impeccable .bunshin/direction/payload.json --out "${TMPDIR:-/tmp}/genjutsu-sheets/direction.json" --project "$PWD" --lang <the user's language, en or fr>
   node "$SKILL_BASE/room/scripts/room.mjs" open "${TMPDIR:-/tmp}/genjutsu-sheets/direction.json"
   ```

   On a hand dealt under a register (the round after a `safer` or `bolder` re-roll), add
   `--register <value>` to the `impeccable` line: Impeccable's choice ping keeps it. There, no card
   is `assigned`: the first dealt challenger leads by deal order, so write it first, `kind:
   "challenger"` with its `catalogId` and no verdict, and the room labels it as the leader.

   The sheet keeps Impeccable's hand in its order (the roll or the leader first, the declined ones
   stepped back, the category standard last and quiet), shows each
   card's catalog art small and labelled as inspiration, never as the promise of the build, and
   offers a retake whose words are the re-roll registers (`plain`, `safer`, `bolder`). Wait for
   it as for every sheet (`wait direction`), and read the answer's `impeccable` field, Impeccable's
   ANSWER:
   - `{"optionId": "<id>"}`: that card is chosen; `"canon"` is the category standard, which
     Impeccable's rules for the standing exit then govern. A `steer` in it is the user's words on
     the chosen card: honour it in the contract; an `html` in it is the chosen card's first-viewport
     file.
   - `{"optionId": "reroll", "register": "safer" | "bolder", "steer": "..."}`: re-seed with
     `--from <seed-key> --reroll <n>` (1 the first time, counting up), adding `--register <value>`
     when there is one, write the next payload, convert it to the same sheet id and post it: the
     user watches the new hand land in place (say what you re-roll with `room.mjs working
     direction "<one line>"` first). After two re-rolls in a row, the one question new-work asks
     is asked in the room, as a `reply` on the sheet before the third hand.
   - Either way the answer carries `ping`, the flags of the choice ping concept-seed's TELEMETRY
     block asks for. Impeccable's page sends that ping itself; the room never does, so rerun
     concept-seed once per resolved round with `--from <seed-key> --scope direction --mode
     <mode>` plus the `ping` flags, as its TELEMETRY block says (it is anonymous, and skipped on
     its own under `DO_NOT_TRACK` or `IMPECCABLE_NO_TELEMETRY`). `choice already recorded` back
     means it was counted: do not send it again.
   - `ask`: answer with `reply`, wait again. `leave`, or the room cannot run: show its static
     page; with no answer there, ask once through the structured question tool (or one message),
     the assigned direction, the pick, the full challengers and the standing exit as options,
     each with its interaction thesis; with no answer at all, proceed with the assigned direction
     and say so.

   If the answer is the canon card, do not ask for comparable products: take two or three from
   the premium angle of `.bunshin/research/synthesis.md` and name them in the contract. When the
   choice lands, save the chosen card's catalog board and hero images, and its first-viewport
   file, into `.bunshin/direction/`: the finish reviewer reads them as the QUALITY BAR card.
7. Write the contract: `surface-brief write <home route file> <body-file> <every other route
   file>`, the home page as the primary target and every other page related to it. Its body
   holds THESIS, OWN-WORLD, STORY, FIRST VIEWPORT, FORM (with the seed reference the draw printed, `seed:` and 16 hex, never the raw seed key; `seed: none (unavailable)` when the draw printed none),
   FINISH, then the interaction thesis and the allowed patterns. Read the brief back once and check
   that the six blocks and the seed reference are there before building. `surface-brief path <home route
   file>` gives the file every clone brief and every packet names by absolute path.

## The finish reviewer

Spawn it by agent type, fresh, with the packet; never paste its definition into a prompt, and
never let it inherit your conversation. It answers in its own contract, a disposition
(`recapture`, `rebuild`, `fix`, `ship`) then persistence, fidelity, ceiling, material fixes and
keep, which `review.js` collects as fields. It writes nothing and has a hard turn ceiling: it reads
the captures you name, and it **requires** `.impeccable/review/desktop.png` and `mobile.png`
(the home page's full page, shot there unsegmented at every PROVE: `references/evidence.md`)
before it reviews anything else. When the host does not list its agent type (an install made
during the session is loaded only when the host reloads its agents), pass its own
`reference/degraded/finish-reviewer.md` as `finishRole` instead. `recapture` means
the evidence failed and nothing in that review binds; `rebuild` means a full review again after
the rebuild, never a verdict pass.

## The documenter

Spawn it by agent type, fresh, like the finish reviewer (Claude Code: `impeccable-documenter`).
From Impeccable 4.9.0 it never writes over an existing DESIGN.md unless the packet carries the
choice for it, `refresh`, `overwrite` or `merge`, and answers "No changes" with the choice owed
when it is missing. bunshin never asks the user that question: a direction round replaces the
visual world, so the choice is `overwrite` (git keeps the old file), except on a seeded world's
first build, where it is `refresh` (step 0 above). With no DESIGN.md at the write boundary, pass
no choice. A "No changes" that names a choice owed means the packet was wrong: fix it and spawn a
fresh documenter, never write DESIGN.md yourself over it.

## Without Impeccable

bunshin still runs; it says in the summoning gate that the direction is the weaker path.

- **Interview**: paint's brainstorm domains, batched into the gate: the product (what is true of
  it that a neighbour could not claim), the audience, the references the client brings, the stack
  when there is none. Mood is not asked: the direction round draws it.
- **PRODUCT.md**: the headings of Impeccable's `init` Step 4 (platform, stack, users, product
  purpose, positioning, operating context, capabilities and constraints, brand commitments,
  evidence on hand, product principles, accessibility and inclusion), facts only.
- **Quality floor**: the `tells` module and its web reference, by absolute path in every packet
  that names the quality floor.
- **Direction**: seven worlds ordered before any choice, three of them carried forward that the
  category would not publish by default, each shown with its visual thesis, interaction thesis
  and `Allowed patterns:` line as one `directions` sheet in the room (the `room` module: load it
  with `load_skill room` before writing the sheet; the category's default may ride along as
  `canon`, for contrast). The sealed pick is the answer; a retake redraws the three from its
  steer and notes, under the same id. Where the room cannot run, show its static page, then ask
  one structured question whose three options are those worlds, each description carrying its
  interaction thesis and `Allowed patterns:` line (one message without the tool). The user picks
  one.
- **Contract**: `.bunshin/direction.md`, same fields as above.
- **Detector**: the tells audit alone. **Provenance**: `.bunshin/harvest/sources.json`.
- **Finish review**: a reviewer clone holding the contract, with no role file.
- **Documentation**: DESIGN.md written from the shipped code, never from intentions: tokens,
  type roles, components, do and do not, each with the file it lives in.
