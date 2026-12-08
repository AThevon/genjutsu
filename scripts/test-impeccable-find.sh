#!/usr/bin/env bash
# Tests the block that finds Impeccable, in cast, paint, bunshin and the orchestration
# reference: an install for any agent is found, a project install beats a home one, a folder
# named impeccable without its entry file is not an install, and the four copies stay alike.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/genjutsu-impfind.XXXXXX")"; WORK="$(cd "$WORK" && pwd -P)"
trap 'rm -rf "$WORK"' EXIT
pass=0; fail=0
check() { if [ "$2" = "$3" ]; then echo "OK   $1"; pass=$((pass + 1)); else echo "FAIL $1"; echo "     want: $2"; echo "     got:  $3"; fail=$((fail + 1)); fi; }
block() { awk '/^imp_cands\(\) \{/,/^done$/' "$1"; }
for f in skills/cast/SKILL.md skills/paint/SKILL.md skills/_jutsu/orchestration/references/impeccable.md; do
  check "the block in $f is the one cast carries, the version line aside" \
    "$(block "$ROOT/skills/cast/SKILL.md" | grep -v 'echo "impeccable')" "$(block "$ROOT/$f" | grep -v 'echo "impeccable')"
done
check "bunshin carries the same block" "$(block "$ROOT/skills/cast/SKILL.md" | grep -v 'echo "impeccable')" "$(block "$ROOT/skills/bunshin/SKILL.md" | grep -v 'echo "impeccable')"
B="$WORK/block.sh"; block "$ROOT/skills/bunshin/SKILL.md" > "$B"
mkimp() { mkdir -p "$1"; printf 'version: %s\n' "$2" > "$1/SKILL.md"; }
run() { (cd "$2" && HOME="$1" sh "$B" | sed 's/^impeccable: //'); }
H="$WORK/a/home"; P="$WORK/a/proj"; mkdir -p "$H" "$P"; mkimp "$H/.agents/skills/impeccable" 4.13.2
check "an npx install in ~/.agents/skills" "$H/.agents/skills/impeccable (4.13.2)" "$(run "$H" "$P")"
for layout in .cursor/skills .gemini/skills .config/opencode/skills .codeium/windsurf/skills; do
  H="$WORK/b/$(printf '%s' "$layout" | tr '/.' '__')"; P="$WORK/b/proj"; mkdir -p "$P"; mkimp "$H/$layout/impeccable" 1
  check "any agent: ~/$layout" "$H/$layout/impeccable (1)" "$(run "$H" "$P")"
done
H="$WORK/c/home"; P="$WORK/c/proj"; mkimp "$H/.cursor/skills/impeccable" 1; mkimp "$P/.windsurf/skills/impeccable" 2
check "a project install beats a home one" "$P/.windsurf/skills/impeccable (2)" "$(run "$H" "$P")"
H="$WORK/d/home"; P="$WORK/d/proj"; mkdir -p "$H/.cursor/skills/impeccable" "$P"
check "a folder without its entry file is not an install" "" "$(run "$H" "$P")"
H="$WORK/e/home"; P="$WORK/e/proj"; mkdir -p "$P"; mkimp "$H/.cache/skills/impeccable" 1
check "a copy under ~/.cache is not an install" "" "$(run "$H" "$P")"
echo; echo "$pass passed, $fail failed"; [ "$fail" -eq 0 ]
