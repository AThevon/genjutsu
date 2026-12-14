# How genjutsu is measured

This page explains, for a reader outside the project, how the numbers in
[the evals README](./README.md#the-last-published-result) are produced, what they can tell you and
what they cannot. The commands themselves are in the README; this page is about the reasoning.

## The question

genjutsu is a set of skills for coding agents. Its claim is narrow: with it loaded, the agent
writes fewer of the defaults a model reaches for when nobody asked (the tells), without removing
what the brief did ask for, and it routes a request to the right pipeline. The suite measures that
claim and nothing wider.

## An ablation, with and without

Every case runs the same brief twice per run: once with the plugin loaded, once with no plugin at
all (`claude plugin eval`, ablation `with-without`). Same model, same prompt, same scaffold, same
tools, same limits. The number that matters is the delta between the two arms, not the score of
either.

A score alone would say little. Today's models already avoid many tells on their own (an invented
`ESTD. 2018` or a fake build status is rare), so a high score with genjutsu could simply be the
model's baseline. Only the comparison says what the plugin changed. The prompt of each case says
"if that skill is not available in this session, build the page directly", so the arm without the
plugin does the same job instead of stopping.

## The cases

Six cases, three runs per arm in a full suite (36 agent runs):

- Two landing pages (`studio-landing`, `saas-landing`): the cases where the delta is expected to be
  positive.
- One over-correction control (`thesis-allows`), described below.
- One stack the tells module does not cover (`swiftui-skip`): it checks that the module is never
  loaded where it does not apply.
- Two routing cases (`bunshin-escalates`, `bunshin-steps-down`): they check that a request too big
  for one pipeline is pointed at the bigger one, and that a request too small is handed down. The
  full multi-agent pipeline is never run end to end here: one run costs millions of tokens.

Every prompt answers the pipeline's gates up front (the theses and the design system are validated
as proposed), so the suite measures the implementation and the audit, not the brainstorm.

## Three kinds of graders

Each case has a folder of graders, one file each. They come in three kinds, and each kind is used
where it is the cheapest reliable check.

- **Regex on the written file** (`regex`, `not_contains`, `file_exists`): free, deterministic and
  instant. Used whenever a tell has a textual signature: the U+2014 (em dash), a numbered eyebrow
  (`01 / 03`), an invented founding year, a scroll cue. Also used for the positive guards and for
  what the over-correction control must keep. A regex cannot judge composition, and it can be
  dodged by a different spelling, so the patterns are written wide and tested against known pages.
- **Tool use read from the trace** (`tool_used`): free and deterministic too, but it reads what the
  agent did rather than what it wrote: was the skill invoked, was a module requested, was a
  subagent spawned, was a file read. Used for the routing cases and for the loading indicators.
- **A model as judge** (`llm`): one grader per web case,
  `no-fake-product-or-single-layout`, for the two tells that have no textual signature: a product
  screen faked with styled divs and invented numbers, and a page whose sections all share one
  layout family. The judge (Haiku by default) reads `app/page.tsx` and answers PASS or FAIL against
  a written rubric, three times; the majority decides. It costs a little per run (about 5 cents
  for the whole suite of 2026-12-09) and is the noisiest grader, so it is used only where nothing
  free can do the job, and its verdicts are checked against a stronger reference (below).

Some graders are marked `with-only`: they only make sense when the plugin is loaded (was paint
invoked, was the tells module requested and read). They are listed beside the scores as
indicators, never inside them, so they cannot inflate the delta.

## Which runs count

The runner averages every run. The delta script (`scripts/eval-runs.py delta`) does not, for
three reasons:

- **A run that failed its positive guard is left out of its arm.** Each case has a grader that
  checks the run produced something real: a page with content, a SwiftUI screen, a button with an
  interaction. Without it, an empty page passes every "this tell is absent" check: a run that
  crashed would look cleaner than a run that did the work, and a crash in the arm with the plugin
  would fake a gain.
- **A run no grader scored is left out.** A harness failure (the scaffold exited non-zero) comes
  back with a score of 0 and no graders. Kept, it would move the delta by itself.
- **A run whose judge was skipped at the cost ceiling is left out**, because its score is not
  comparable to the others.

The table always says how many runs were kept per arm, so an exclusion is visible.

## The control against over-correction

A tells catalogue invites over-correction: an agent told that a two-city time bar is a cliché may
remove one that the client actually needs. `thesis-allows` is a studio genuinely split between
Paris and Tokyo that asks for its two clocks. Its graders check that both cities and the time bar
stay. genjutsu's rule is that the approved thesis is the only authority: an element the brief asks
for, carried into the thesis by name, is not a tell. If this case fails, the module removes things
people asked for, and the release does not ship.

## Cost ceilings

Every run is a real, billed agent session. A full suite is run by hand before a major release,
never in CI, always with `--max-cost-usd`. The ceiling is set from a measured smoke run (about 18
times one web run with the plugin, plus 18 runs without), so that a runaway case stops the suite
instead of the bill. A suite stopped by the ceiling is partial (exit 2) and is not published.
Turn and time limits per case are calibrated from the smoke runs as well.

## The free, offline CI

What does run on every pull request costs nothing and needs no network:

- `scripts/check-evals.py` validates the suite: every case has its prompt, fixture and graders,
  every grader has a known type and the fields that type needs.
- `python3 -m unittest discover -s scripts/tests` runs the free graders against known pages (a page
  full of tells must fail them, a clean page must pass), tests the delta script's exclusion rules
  and release gate on fixture results, and keeps the README's commands in step with the runner's
  real flags.

This catches a broken grader before anyone pays for a run with it.

## The judge, checked against a panel

The judge's twelve verdicts on the landing pages of 2026-12-09 (both cases, both arms, three runs
each) were compared with a reference: a panel of three larger models, run fresh and blind. The
reference is not a human: a calibration against human labels is still to do.

How the panel worked. The twelve pages were anonymised (Page 1 to Page 12) and shuffled. Each
panelist saw only the rendered page, captured whole at 1440 pixels wide and cut into slices of
1400 pixels, never the source, the arm or the judge's verdict. Each got the judge's PASS and FAIL
criteria word for word and answered PASS or FAIL with a confidence. The three panelists were Claude Sonnet, Claude
Opus, and Claude Opus again with the pages in reverse order. The panel's verdict is the majority.

What this reference is worth. It looks at the page through another channel than the judge (the
rendered image, where the judge reads `app/page.tsx`), and it uses larger models than the judge
(Haiku). What it is not: the panel and the judge come from the same family of models, so their
biases may be correlated, and twelve pages are a signal, not a proof.

| | agreement | Cohen's kappa |
|---|---|---|
| judge against the panel's majority | 11/12 (91.7%) | 0.83 |
| judge against Sonnet | 11/12 | 0.83 |
| judge against Opus | 11/12 | 0.83 |
| judge against Opus, reverse order | 12/12 | 1.00 |

The panel was unanimous on 11 pages of 12. The one disagreement is a studio page with genjutsu
(run 1): the judge failed it, the majority passed it, 2 to 1. The dissenting panelist (Opus,
reverse order) read one layout throughout, a narrow left column and a wide right one, with a low
confidence; Sonnet passed it, also with a low confidence, noting that every section shares the
same offset, title on the left and content on the right. Its die-lines, built in blocks, were not
read as a fake product by anyone. That is a borderline page, not a clear error of the judge.

The judge shows no systematic error on these pages, so its rubric is unchanged. What the panel
does confirm is the judge's harshest finding: all six SaaS pages fail, with genjutsu and without
it, unanimously, with a high or medium confidence. Each of them draws a fake product interface: an
invoice table with status chips and a currency selector, per-client "remind" toggles, "Mention
added" badges, a segmented "Who is the client?" control. On one of them the panel also read the feature
and pricing sections as the same label-left, content-right layout. That was a real gap
in genjutsu on a SaaS landing, not a quirk of the judge, and the fix went in the skill, not in the
grader: paint's first-screen rule asked for an example of the product in its own values, and each
run drew one with the product's controls, captioned as an example. paint now has the example show
what the product hands over as page content, never its interface, and the `tells` entry covers a
drawn interface and its controls wherever they stand, labelled as an example or not. Rerun on
2026-12-14 (three runs per arm), the judge passed the three SaaS pages with genjutsu (one 3 votes
to 0, two 2 to 1) and still failed the three without it, unanimously; no panel has read those
pages yet. The numbers are in [the README](./README.md#the-last-published-result).

## Limits

- **The sample is small.** Three runs per arm per case. A delta of +0.10 on a score made of ten
  checks is one check on one run in three. It shows a direction, not an effect size with a
  confidence interval.
- **The graders are ours, written against the tells genjutsu names.** The suite measures whether
  genjutsu removes the defaults genjutsu says are defaults. It is not an independent benchmark, and
  a plugin with a different idea of good design would score differently on it.
- **The number is not a judgement of taste.** It counts tells and checks. The page from the arm
  without the plugin can look as designed as the one with it, sometimes more; the captures are
  published next to the table for that reason.
- **One model, one host.** The runs use one Claude model on Claude Code. Other agents and models
  are supported but not measured here.
- **A judge is a model, and so is its reference.** Its verdicts are as good as its rubric and its
  reading. They were checked against larger models of the same family, on twelve pages; no human
  has labelled them yet.
- **The routing cases say little in the delta.** Without the plugin there is nothing to route, so
  most of their checks pass by construction; they are read on the arm with the plugin, by the
  release gate.
