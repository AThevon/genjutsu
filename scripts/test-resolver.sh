#!/usr/bin/env bash
# Tests the $SKILL_BASE resolver that lives inside cast/SKILL.md, and byte for
# byte inside paint and bunshin.
#
# That block has shipped two total failures. In v3.3.0 it resolved to nothing on
# Cowork and the whole pipeline ran without a single one of its sub-skills. In
# v3.4.0 a cache was added to it and made the orchestrator serve the previous
# release's sub-skills after a plugin update, because the old version directory
# is still on disk and passes an "is it a directory" check.
#
# Both were silent. Both would have been caught by this file. The resolver is
# shell embedded in markdown, which is why it had no tests; the fix is to
# extract it and run it against fixture layouts rather than to leave it untested.
# Rule: no new install layout ships without a fixture here.
#
# The claude.ai layouts live under /mnt/skills, which cannot be created outside a
# container: the blocks read GENJUTSU_CLAUDE_AI_ROOT in its place, and section 21
# builds both layouts under that root. What this cannot cover: Cowork probes
# /sessions, so that branch is exercised only by the negative case (it must not
# match here). Section 22 runs the blocks again after the substitution Claude
# Code applies to the words typed after the slash command.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC_CAST="$ROOT/skills/cast/SKILL.md"
SRC_PAINT="$ROOT/skills/paint/SKILL.md"
SRC_BUNSHIN="$ROOT/skills/bunshin/SKILL.md"
SRC_ROUTER="$ROOT/packaging/genjutsu-router.md"
SRC_UIUX="$ROOT/skills/_jutsu/ui-ux-pro-max/SKILL.md"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/genjutsu-resolver.XXXXXX")"
# $TMPDIR often ends in a slash, which leaves a // in the fixture paths. The
# resolver returns physical paths (pwd -P), so normalise here too or every
# comparison fails on a difference that is not real.
WORK="$(cd "$WORK" && pwd -P)"
trap 'rm -rf "$WORK"' EXIT
# The block runs with its own TMPDIR, so a fixture that plants or looks for a
# file in TMPDIR (3c, 8) stays inside this run: parallel runs cannot collide, and
# the file is the one a resolver would really reach, not a path beside it.
RUN_TMP="$WORK/tmp"; mkdir -p "$RUN_TMP"
# --bundle <zip>: run every fixture against the files as they ship in the
# packaged bundle. Packaging renames every inner entry file to GUIDE and
# rewrites that name in every markdown file, so a block that is right in the
# repository can still break in the bundle, and only this run shows it.
if [ "${1:-}" = "--bundle" ]; then
  ZIP="${2:-}"
  if [ ! -f "$ZIP" ]; then
    echo "FAIL: usage: $0 --bundle <path to genjutsu.zip>"
    exit 1
  fi
  mkdir -p "$WORK/bundle"
  for pair in cast/GUIDE.md:cast.md paint/GUIDE.md:paint.md bunshin/GUIDE.md:bunshin.md \
      SKILL.md:router.md _jutsu/ui-ux-pro-max/GUIDE.md:uiux.md; do
    unzip -p "$ZIP" "${pair%%:*}" > "$WORK/bundle/${pair#*:}" 2>/dev/null
    if [ ! -s "$WORK/bundle/${pair#*:}" ]; then
      echo "FAIL: ${pair%%:*} is missing from $ZIP"
      exit 1
    fi
  done
  SRC_CAST="$WORK/bundle/cast.md"
  SRC_PAINT="$WORK/bundle/paint.md"
  SRC_BUNSHIN="$WORK/bundle/bunshin.md"
  SRC_ROUTER="$WORK/bundle/router.md"
  SRC_UIUX="$WORK/bundle/uiux.md"
  echo "source: bundle $ZIP"
else
  echo "source: repository"
fi

# extract <file> <start marker> <end marker> <out>: the fenced code between two
# markers, fences stripped, so what runs here is byte-for-byte what ships.
extract() {
  awk -v s="$2" -v e="$3" '
    index($0, s) == 1          { inregion = 1; next }
    index($0, e) == 1          { inregion = 0 }
    inregion && /^```/         { infence = !infence; next }
    inregion && infence        { print }
  ' "$1" > "$4"
  if [ ! -s "$4" ]; then
    echo "FAIL: could not extract the block between $2 and $3 from $1"
    exit 1
  fi
}

BLOCK="$WORK/resolver.sh"
extract "$SRC_CAST" '<!-- genjutsu:shared:skill-base:start -->' \
  '<!-- genjutsu:shared:skill-base:end -->' "$BLOCK"

pass=0
fail=0

check() { # <name> <expected> <actual>
  if [ "$2" = "$3" ]; then
    echo "OK   $1"
    pass=$((pass + 1))
  else
    echo "FAIL $1"
    echo "       expected: ${2:-<empty>}"
    echo "       actual:   ${3:-<empty>}"
    fail=$((fail + 1))
  fi
}

check_grep() { # <name> <fixed string> <file>: the file must contain the string
  if grep -qF -- "$2" "$3"; then
    echo "OK   $1"
    pass=$((pass + 1))
  else
    echo "FAIL $1"
    echo "       expected to find: $2"
    sed 's/^/       | /' "$3"
    fail=$((fail + 1))
  fi
}

# Every fixture below runs cast's block. paint and bunshin carry the same one:
# check-shared-blocks.sh holds them to it in the repository, and this holds
# them to it here too, which covers the bundle, where packaging rewrote all three.
for pair in "paint:$SRC_PAINT" "bunshin:$SRC_BUNSHIN"; do
  pipe="${pair%%:*}"
  extract "${pair#*:}" '<!-- genjutsu:shared:skill-base:start -->' \
    '<!-- genjutsu:shared:skill-base:end -->' "$WORK/resolver-$pipe.sh"
  check "$pipe runs the same resolver block as cast" "same" \
    "$(cmp -s "$BLOCK" "$WORK/resolver-$pipe.sh" && echo same || echo different)"
done

# Fixture builders. The membership rule only accepts a _jutsu that holds
# motion-principles, with the entry file a plugin ships (SKILL) or the one the
# bundle ships (GUIDE).
mkjutsu() { # <dir> <SKILL|GUIDE>
  mkdir -p "$1/motion-principles" "$1/gsap"
  printf 'MOTION PRINCIPLES\n' > "$1/motion-principles/$2.md"
  printf 'GSAP MODULE\n' > "$1/gsap/$2.md"
}
mkplugin() { # <plugin root>: a Claude Code plugin checkout
  mkdir -p "$1/skills/cast" "$1/skills/paint" "$1/skills/bunshin"
  printf 'CAST PIPELINE\n' > "$1/skills/cast/SKILL.md"
  printf 'PAINT PIPELINE\n' > "$1/skills/paint/SKILL.md"
  printf 'BUNSHIN PIPELINE\n' > "$1/skills/bunshin/SKILL.md"
  mkjutsu "$1/skills/_jutsu" SKILL
}
mkbundle() { # <dir>: the genjutsu.zip bundle, unpacked
  mkdir -p "$1/cast" "$1/paint" "$1/bunshin"
  printf 'ROUTER\n' > "$1/SKILL.md"
  printf 'CAST PIPELINE\n' > "$1/cast/GUIDE.md"
  printf 'PAINT PIPELINE\n' > "$1/paint/GUIDE.md"
  printf 'BUNSHIN PIPELINE\n' > "$1/bunshin/GUIDE.md"
  mkjutsu "$1/_jutsu" GUIDE
}

# run_block <home> <pwd> <plugin root> <CLAUDE_SKILL_DIR> <GENJUTSU_SKILL_DIR>
# Sources the block in a fresh subshell, as a model's shell call would: no
# nounset, no pipefail. SKILL_BASE goes to $WORK/out, stderr to $WORK/err, and
# the block's own exit status is returned. Assign inside the subshell, not as a
# command prefix: a prefix would apply only to `cd`.
run_block() {
  (
    set +u +o pipefail
    HOME="$1"; export HOME
    CLAUDE_PLUGIN_ROOT="${3:-}"; export CLAUDE_PLUGIN_ROOT
    CLAUDE_SKILL_DIR="${4:-}"; export CLAUDE_SKILL_DIR
    GENJUTSU_SKILL_DIR="${5:-}"; export GENJUTSU_SKILL_DIR
    TMPDIR="$RUN_TMP"; export TMPDIR
    cd "$2" 2>/dev/null || exit 97
    # shellcheck disable=SC1090
    . "$BLOCK" >/dev/null 2>"$WORK/err"
    rc=$?
    printf '%s' "${SKILL_BASE:-}" > "$WORK/out"
    exit "$rc"
  )
}
resolve() { run_block "$@"; cat "$WORK/out"; }

# --- 1. Claude Code, CLAUDE_PLUGIN_ROOT substituted -------------------------
H="$WORK/t1/home"; P="$WORK/t1/plugin"
mkdir -p "$H" "$WORK/t1/cwd"; mkplugin "$P"
check "claude code: \$CLAUDE_PLUGIN_ROOT wins" \
  "$P/skills/_jutsu" "$(resolve "$H" "$WORK/t1/cwd" "$P")"

# --- 2. Claude Code, placeholder not substituted, cache fallback ------------
H="$WORK/t2/home"; C="$H/.claude/plugins/cache/genjutsu/genjutsu"
mkdir -p "$WORK/t2/cwd"; mkplugin "$C/3.5.0"
check "claude code: falls back to the versioned cache" \
  "$C/3.5.0/skills/_jutsu" "$(resolve "$H" "$WORK/t2/cwd" "")"

# --- 3. The v3.4.0 regression: two versions on disk, newest must win --------
H="$WORK/t3/home"; C="$H/.claude/plugins/cache/genjutsu/genjutsu"
mkdir -p "$WORK/t3/cwd"; mkplugin "$C/3.1.0"; mkplugin "$C/3.5.0"
check "stale version on disk: newest wins, not the leftover" \
  "$C/3.5.0/skills/_jutsu" "$(resolve "$H" "$WORK/t3/cwd" "")"

# 3b. sort -V, not lexical: 3.10.0 must beat 3.9.0
H="$WORK/t3b/home"; C="$H/.claude/plugins/cache/genjutsu/genjutsu"
mkdir -p "$WORK/t3b/cwd"; mkplugin "$C/3.9.0"; mkplugin "$C/3.10.0"
check "version ordering is numeric, not lexical" \
  "$C/3.10.0/skills/_jutsu" "$(resolve "$H" "$WORK/t3b/cwd" "")"

# 3c. The v3.4.0 bug, exercised directly. If any future version consults a cache
# file, a stale one pointing at the previous release will win here and this fails.
H="$WORK/t3c/home"; C="$H/.claude/plugins/cache/genjutsu/genjutsu"
mkdir -p "$WORK/t3c/cwd"; mkplugin "$C/3.1.0"; mkplugin "$C/3.5.0"
printf '%s\n' "$C/3.1.0/skills/_jutsu" > "$RUN_TMP/genjutsu-skill-base"
check "a stale cache file must not be consulted" \
  "$C/3.5.0/skills/_jutsu" "$(resolve "$H" "$WORK/t3c/cwd" "")"
rm -f "$RUN_TMP/genjutsu-skill-base"

# 3d. A newest version directory that is not a genjutsu install (half-deleted
# during an update) must not shadow the complete one below it.
H="$WORK/t3d/home"; C="$H/.claude/plugins/cache/genjutsu/genjutsu"
mkdir -p "$WORK/t3d/cwd" "$C/3.9.9/skills/_jutsu/gsap"; mkplugin "$C/3.5.0"
check "a newer cache dir without motion-principles is skipped" \
  "$C/3.5.0/skills/_jutsu" "$(resolve "$H" "$WORK/t3d/cwd" "")"

# --- 4. Skills-directory install under $HOME --------------------------------
H="$WORK/t4/home"
mkdir -p "$WORK/t4/cwd"; mkbundle "$H/.claude/skills/genjutsu"
check "skills directory under \$HOME" \
  "$H/.claude/skills/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t4/cwd" "")"

# --- 5. Session-rooted mount found by walking up from $PWD ------------------
H="$WORK/t5/home"; S="$WORK/t5/session"
mkdir -p "$H" "$S/project/nested/deep"; mkbundle "$S/.claude/skills/genjutsu"
check "walks up from \$PWD to a session root" \
  "$S/.claude/skills/genjutsu/_jutsu" "$(resolve "$H" "$S/project/nested/deep" "")"

# --- 6. Nothing anywhere: stop, with the install command --------------------
H="$WORK/t6/home"
mkdir -p "$H" "$WORK/t6/cwd"
run_block "$H" "$WORK/t6/cwd" "" "" ""; rc=$?
check "nothing installed: resolves empty rather than guessing" "" "$(cat "$WORK/out")"
check "nothing installed: the block exits non-zero" "1" "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
check_grep "nothing installed: the message gives the npx command" \
  "npx skills add https://genjutsu.athevon.dev -g" "$WORK/err"
check_grep "nothing installed: the message tells the model to stop" \
  "stop the pipeline" "$WORK/err"

# --- 7. A plugin root that does not exist must not be trusted ---------------
H="$WORK/t7/home"
mkdir -p "$H" "$WORK/t7/cwd"
check "a \$CLAUDE_PLUGIN_ROOT pointing nowhere is discarded" \
  "" "$(resolve "$H" "$WORK/t7/cwd" "$WORK/t7/does-not-exist")"

# --- 8. The block must not write a cache file -------------------------------
# Writing one is how the staleness bug got in. Start from no file and assert
# none appears, rather than comparing counts, which passes if one already exists.
H="$WORK/t8/home"
mkdir -p "$WORK/t8/cwd"; mkbundle "$H/.claude/skills/genjutsu"
rm -f "$RUN_TMP/genjutsu-skill-base"
resolve "$H" "$WORK/t8/cwd" "" >/dev/null
check "writes no cache file" "absent" \
  "$([ -e "$RUN_TMP/genjutsu-skill-base" ] && echo present || echo absent)"

# --- 9. Path 1: GENJUTSU_SKILL_DIR set before the block ---------------------
# Two installs of different versions: a 3.x plugin in the cache and a 4.x
# bundle from npx. The orchestrator that runs is the bundle's, so it must load
# the bundle's modules, never the cache's.
H="$WORK/t9/home"; B="$H/.agents/skills/genjutsu"
mkdir -p "$WORK/t9/cwd"; mkbundle "$B"; mkplugin "$H/.claude/plugins/cache/genjutsu/genjutsu/3.6.0"
# The old plugin is reachable through path 2 as well, so only the order (path 1 first) keeps the bundle.
check "path 1: GENJUTSU_SKILL_DIR wins over an older plugin in the cache" \
  "$B/_jutsu" "$(resolve "$H" "$WORK/t9/cwd" "$H/.claude/plugins/cache/genjutsu/genjutsu/3.6.0" "" "$B/cast")"

# 9b. The reverse: the plugin is the one running. Claude Code substitutes
# CLAUDE_SKILL_DIR with the plugin's skills/cast, and a bundle also sits in
# ~/.agents/skills. The plugin keeps its own modules.
H="$WORK/t9b/home"; P="$WORK/t9b/plugin"
mkdir -p "$WORK/t9b/cwd"; mkplugin "$P"; mkbundle "$H/.agents/skills/genjutsu"
check "path 1: a substituted CLAUDE_SKILL_DIR keeps the plugin on its own modules" \
  "$P/skills/_jutsu" "$(resolve "$H" "$WORK/t9b/cwd" "" "$P/skills/cast" "")"

# 9c. Both variables empty: the skill directory is unknown, and "$DIR/_jutsu"
# would become "/_jutsu". Trace the block and assert no such candidate is tried.
H="$WORK/t9c/home"
mkdir -p "$WORK/t9c/cwd"; mkbundle "$H/.claude/skills/genjutsu"
(
  set +u +o pipefail
  HOME="$H"; export HOME
  CLAUDE_PLUGIN_ROOT=""; CLAUDE_SKILL_DIR=""; GENJUTSU_SKILL_DIR=""
  export CLAUDE_PLUGIN_ROOT CLAUDE_SKILL_DIR GENJUTSU_SKILL_DIR
  cd "$WORK/t9c/cwd" || exit 1
  set -x
  . "$BLOCK" >/dev/null
) 2>"$WORK/trace"
check "path 1: an empty skill dir never probes /_jutsu" "0" \
  "$(grep -cE "[ '](/\.\.)?/_jutsu(/|'|$)" "$WORK/trace")"

# 9d. A relative GENJUTSU_SKILL_DIR with a trailing slash, as a model may write it.
H="$WORK/t9d/home"; B="$WORK/t9d/work/genjutsu"
mkdir -p "$H" "$WORK/t9d/work/project"; mkbundle "$B"
check "path 1: a relative skill dir with a trailing slash resolves" \
  "$B/_jutsu" "$(resolve "$H" "$WORK/t9d/work/project" "" "" "../genjutsu/cast/")"

# --- 10. Bundle copied into the project's .claude/skills --------------------
H="$WORK/t10/home"; PR="$WORK/t10/project"
mkdir -p "$H" "$PR/src"; mkbundle "$PR/.claude/skills/genjutsu"
check "project copy under .claude/skills, found from a subdirectory" \
  "$PR/.claude/skills/genjutsu/_jutsu" "$(resolve "$H" "$PR/src" "")"

# --- 11. npx default layout: .claude/skills/genjutsu -> .agents/skills/genjutsu
# with an old 3.x plugin in the cache. The bundle must win.
H="$WORK/t11/home"; PR="$WORK/t11/project"
mkdir -p "$PR/src" "$PR/.claude/skills"; mkbundle "$PR/.agents/skills/genjutsu"
ln -s "../../.agents/skills/genjutsu" "$PR/.claude/skills/genjutsu"
mkplugin "$H/.claude/plugins/cache/genjutsu/genjutsu/3.6.0"
check "npx project layout (symlink) beats an older plugin in the cache" \
  "$PR/.agents/skills/genjutsu/_jutsu" "$(resolve "$H" "$PR/src" "")"

# --- 12. npx global install: ~/.agents/skills/genjutsu ----------------------
H="$WORK/t12/home"
mkdir -p "$WORK/t12/cwd"; mkbundle "$H/.agents/skills/genjutsu"
check "npx global install under ~/.agents/skills" \
  "$H/.agents/skills/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t12/cwd" "")"

# --- 13. Collision in the shared skills directory ---------------------------
# Another package's cast, and another package's _jutsu without motion-principles,
# sit next to genjutsu. The model even points GENJUTSU_SKILL_DIR at the wrong
# cast. Neither foreign directory may be taken.
H="$WORK/t13/home"; A="$H/.agents/skills"
mkdir -p "$WORK/t13/cwd" "$A/cast" "$A/aaa-kit/_jutsu/gsap"
printf 'FOREIGN CAST\n' > "$A/cast/SKILL.md"
mkbundle "$A/genjutsu"
check "collision: a foreign cast and a foreign _jutsu are never taken" \
  "$A/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t13/cwd" "" "" "$A/cast")"

# --- 14. cast alone: installed from the repo route, no _jutsu anywhere --------
H="$WORK/t14/home"; A="$H/.agents/skills"
mkdir -p "$WORK/t14/cwd" "$A/cast" "$A/paint" "$A/bunshin"
printf 'CAST PIPELINE\n' > "$A/cast/SKILL.md"
printf 'PAINT PIPELINE\n' > "$A/paint/SKILL.md"
printf 'BUNSHIN PIPELINE\n' > "$A/bunshin/SKILL.md"
run_block "$H" "$WORK/t14/cwd" "" "" "$A/cast"; rc=$?
check "cast alone: the block exits non-zero" "1" "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
check_grep "cast alone: stderr names genjutsu.athevon.dev" "genjutsu.athevon.dev" "$WORK/err"
check "cast alone: load_skill is never defined, nothing runs on empty" "undefined" "$(
  (
    set +u
    HOME="$H"; export HOME; GENJUTSU_SKILL_DIR="$A/cast"; export GENJUTSU_SKILL_DIR
    CLAUDE_SKILL_DIR=""; CLAUDE_PLUGIN_ROOT=""; export CLAUDE_SKILL_DIR CLAUDE_PLUGIN_ROOT
    cd "$WORK/t14/cwd" || exit 1
    . "$BLOCK" >/dev/null 2>&1
    command -v load_skill >/dev/null 2>&1 && echo defined || echo undefined
  )
)"
run_block "$H" "$WORK/t14/cwd" "" "" "$A/bunshin"; rc=$?
check "bunshin alone: the block exits non-zero" "1" "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"

# --- 15. npx --copy mode into an agent's own directory ----------------------
H="$WORK/t15/home"
mkdir -p "$WORK/t15/cwd"; mkbundle "$H/.cursor/skills/genjutsu"
check "npx --copy into ~/.cursor/skills" \
  "$H/.cursor/skills/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t15/cwd" "")"
H="$WORK/t15b/home"
mkdir -p "$WORK/t15b/cwd"; mkbundle "$H/.codex/skills/genjutsu"
check "npx --copy into ~/.codex/skills" \
  "$H/.codex/skills/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t15b/cwd" "")"
# 15c. Any other agent: the skills CLI writes to a hidden directory of its own,
# one or two levels down. None of these is named in the block.
for layout in ".gemini/skills" ".copilot/skills" ".config/opencode/skills" ".codeium/windsurf/skills"; do
  H="$WORK/t15c/$(printf '%s' "$layout" | tr '/.' '__')/home"
  mkdir -p "$H/$(dirname "$layout")"; mkdir -p "$WORK/t15c/cwd"; mkbundle "$H/$layout/genjutsu"
  check "npx --copy into ~/$layout" \
    "$H/$layout/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t15c/cwd" "")"
done
# 15d. A project install for an agent with its own project directory.
H="$WORK/t15d/home"; mkdir -p "$H" "$WORK/t15d/proj/src"; mkbundle "$WORK/t15d/proj/.windsurf/skills/genjutsu"
check "a project install in .windsurf/skills, from a subfolder" \
  "$WORK/t15d/proj/.windsurf/skills/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t15d/proj/src" "")"
# 15e. A copy in a cache is not an install: never read there.
H="$WORK/t15e/home"; mkdir -p "$WORK/t15e/cwd"; mkbundle "$H/.cache/skills/genjutsu"
check "a bundle under ~/.cache is not an install" "" "$(resolve "$H" "$WORK/t15e/cwd" "")"

# --- 16. A home directory with a space in it --------------------------------
H="$WORK/t16/home with space"; P="$WORK/t16/plugin dir"
mkdir -p "$WORK/t16/cwd"; mkbundle "$H/.agents/skills/genjutsu"; mkplugin "$P"
check "a space in \$HOME is quoted through every probe" \
  "$H/.agents/skills/genjutsu/_jutsu" "$(resolve "$H" "$WORK/t16/cwd" "")"
check "a space in the skill dir is quoted through path 1" \
  "$P/skills/_jutsu" "$(resolve "$H" "$WORK/t16/cwd" "" "$P/skills/cast" "")"

# --- 17. load_skill and load_ref --------------------------------------------
# run_loader <home> <snippet>: source the block from a plugin layout, then run
# the snippet in the same shell, as the model does. stdout to $WORK/out.
run_loader() {
  (
    set +u +o pipefail
    HOME="$1"; export HOME
    CLAUDE_PLUGIN_ROOT=""; CLAUDE_SKILL_DIR=""; GENJUTSU_SKILL_DIR=""
    export CLAUDE_PLUGIN_ROOT CLAUDE_SKILL_DIR GENJUTSU_SKILL_DIR
    cd "$WORK" || exit 1
    . "$BLOCK" >/dev/null 2>&1
    eval "$2"
  ) >"$WORK/out" 2>"$WORK/err"
}
H="$WORK/t17/home"
mkbundle "$H/.agents/skills/genjutsu"
mkdir -p "$H/.agents/skills/genjutsu/_jutsu/tells/references"
printf 'WEB TELLS\n' > "$H/.agents/skills/genjutsu/_jutsu/tells/references/web.md"
run_loader "$H" 'load_skill gsap'
check "load_skill prints a GUIDE entry (bundle)" "GSAP MODULE" "$(cat "$WORK/out")"
run_loader "$H" 'load_ref tells references/web.md'
check "load_ref prints a reference file" "WEB TELLS" "$(cat "$WORK/out")"
run_loader "$H" 'load_skill threejs-r3f; echo "rc=$?"'
check "load_skill on a missing module returns 1 and carries on" "rc=1" "$(cat "$WORK/out")"
check_grep "load_skill on a missing module says NOT LOADED" \
  "genjutsu: sub-skill 'threejs-r3f' NOT LOADED" "$WORK/err"
run_loader "$H" 'load_ref tells references/compose.md; echo "rc=$?"'
check "load_ref on a missing file returns 1" "rc=1" "$(cat "$WORK/out")"
check_grep "load_ref on a missing file says NOT LOADED" \
  "genjutsu: reference 'tells/references/compose.md' NOT LOADED" "$WORK/err"
H="$WORK/t17b/home"
mkplugin "$H/.claude/plugins/cache/genjutsu/genjutsu/4.0.0"
run_loader "$H" 'load_skill gsap'
check "load_skill prints a SKILL entry (plugin)" "GSAP MODULE" "$(cat "$WORK/out")"

# --- 18. The block under zsh ------------------------------------------------
# The shell call runs in the user's login shell, which is /bin/zsh on macOS.
# zsh treats unquoted expansions, globs and some names differently, so run the
# two main paths under it. Pinned to /bin/zsh: a nix-packaged zsh 5.9 hangs on
# any $(... | ...) followed by $(dirname ...), the v3 block included.
if [ -x /bin/zsh ]; then
  H="$WORK/t18/home"
  mkdir -p "$WORK/t18/cwd"; mkbundle "$H/.agents/skills/genjutsu"
  got="$(cd "$WORK/t18/cwd" && HOME="$H" CLAUDE_PLUGIN_ROOT="" CLAUDE_SKILL_DIR="" GENJUTSU_SKILL_DIR="" \
    /bin/zsh -fc '. "$1" >/dev/null 2>&1; print -rn -- "$SKILL_BASE"' zsh "$BLOCK")"
  check "zsh: the probes resolve" "$H/.agents/skills/genjutsu/_jutsu" "$got"
  got="$(cd "$WORK/t18/cwd" && HOME="$WORK/t6/home" CLAUDE_PLUGIN_ROOT="" CLAUDE_SKILL_DIR="" GENJUTSU_SKILL_DIR="" \
    /bin/zsh -fc '. "$1" >/dev/null 2>&1; print -rn -- "rc=$?"' zsh "$BLOCK")"
  check "zsh: nothing installed stops with a non-zero status" "rc=1" "$got"
else
  echo "SKIP zsh cases: /bin/zsh is not present (they run on macOS)"
fi

# --- 19. The router of the bundle -------------------------------------------
# The router is the only file a host loads as a skill in the bundle: cast,
# paint and bunshin are read through it. It must find its own bundle, never
# another package's cast or bunshin, and hand the pipeline its directory as
# GENJUTSU_SKILL_DIR.
ROUTER_CAST="$WORK/router-cast.sh"; ROUTER_PAINT="$WORK/router-paint.sh"
ROUTER_BUNSHIN="$WORK/router-bunshin.sh"
extract "$SRC_ROUTER" '<!-- genjutsu:router:cast:start -->' \
  '<!-- genjutsu:router:cast:end -->' "$ROUTER_CAST"
extract "$SRC_ROUTER" '<!-- genjutsu:router:paint:start -->' \
  '<!-- genjutsu:router:paint:end -->' "$ROUTER_PAINT"
extract "$SRC_ROUTER" '<!-- genjutsu:router:bunshin:start -->' \
  '<!-- genjutsu:router:bunshin:end -->' "$ROUTER_BUNSHIN"

# run_router <block> <home> <pwd> <CLAUDE_SKILL_DIR> <GENJUTSU_BUNDLE_DIR>
run_router() {
  (
    set +u +o pipefail
    HOME="$2"; export HOME
    CLAUDE_SKILL_DIR="${4:-}"; export CLAUDE_SKILL_DIR
    GENJUTSU_BUNDLE_DIR="${5:-}"; export GENJUTSU_BUNDLE_DIR
    cd "$3" 2>/dev/null || exit 97
    # shellcheck disable=SC1090
    . "$1"
  ) >"$WORK/out" 2>"$WORK/err"
}

H="$WORK/r1/home"; B="$WORK/r1/skills/genjutsu"
mkdir -p "$H" "$WORK/r1/cwd"; mkbundle "$B"
run_router "$ROUTER_CAST" "$H" "$WORK/r1/cwd" "$B" ""
check_grep "router: a substituted CLAUDE_SKILL_DIR prints the cast dir" "GENJUTSU_SKILL_DIR=$B/cast" "$WORK/out"
check_grep "router: then prints the cast pipeline" "CAST PIPELINE" "$WORK/out"
run_router "$ROUTER_PAINT" "$H" "$WORK/r1/cwd" "" "$B"
check_grep "router: GENJUTSU_BUNDLE_DIR set by the model, paint block" "GENJUTSU_SKILL_DIR=$B/paint" "$WORK/out"
check_grep "router: the paint block prints the paint pipeline" "PAINT PIPELINE" "$WORK/out"
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/r1/cwd" "$B" ""
check_grep "router: a substituted CLAUDE_SKILL_DIR prints the bunshin dir" "GENJUTSU_SKILL_DIR=$B/bunshin" "$WORK/out"
check_grep "router: the bunshin block prints the bunshin pipeline" "BUNSHIN PIPELINE" "$WORK/out"
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/r1/cwd" "" "$B"
check_grep "router: GENJUTSU_BUNDLE_DIR set by the model, bunshin block" "GENJUTSU_SKILL_DIR=$B/bunshin" "$WORK/out"

H="$WORK/r2/home"; A="$H/.agents/skills"
mkdir -p "$WORK/r2/cwd" "$A/cast" "$A/aaa-kit/cast" "$A/bunshin" "$A/aaa-kit/bunshin" "$A/aaa-kit/_jutsu/gsap"
printf 'FOREIGN CAST\n' > "$A/cast/SKILL.md"
printf 'FOREIGN CAST\n' > "$A/aaa-kit/cast/SKILL.md"
printf 'FOREIGN BUNSHIN\n' > "$A/bunshin/SKILL.md"
printf 'FOREIGN BUNSHIN\n' > "$A/aaa-kit/bunshin/SKILL.md"
mkbundle "$A/genjutsu"
run_router "$ROUTER_CAST" "$H" "$WORK/r2/cwd" "" ""
check_grep "router: no substitution, finds ~/.agents/skills/genjutsu" "GENJUTSU_SKILL_DIR=$A/genjutsu/cast" "$WORK/out"
check "router: a foreign cast is never printed" "0" "$(grep -c 'FOREIGN CAST' "$WORK/out")"
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/r2/cwd" "" ""
check_grep "router: the bunshin block finds ~/.agents/skills/genjutsu" "GENJUTSU_SKILL_DIR=$A/genjutsu/bunshin" "$WORK/out"
check "router: a foreign bunshin is never printed" "0" "$(grep -c 'FOREIGN BUNSHIN' "$WORK/out")"
# bunshin is a word other packages use too. The model even points
# GENJUTSU_BUNDLE_DIR at a kit that holds a bunshin and a _jutsu without
# motion-principles: path 1 tries it first, so only the membership rule keeps it out.
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/r2/cwd" "" "$A/aaa-kit"
check_grep "router: a foreign kit named by GENJUTSU_BUNDLE_DIR is skipped" "GENJUTSU_SKILL_DIR=$A/genjutsu/bunshin" "$WORK/out"
check "router: the foreign kit's bunshin is never printed" "0" "$(grep -c 'FOREIGN BUNSHIN' "$WORK/out")"

# A bundle from before bunshin (v4: cast, paint and _jutsu only) holds no
# bunshin to run: named by GENJUTSU_BUNDLE_DIR, it is skipped, and the search
# goes on to the bundle that has one.
H="$WORK/r2b/home"; A="$H/.agents/skills"
mkdir -p "$WORK/r2b/cwd"; mkbundle "$A/genjutsu-4"; rm -rf "$A/genjutsu-4/bunshin"; mkbundle "$A/genjutsu"
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/r2b/cwd" "" "$A/genjutsu-4"
check_grep "router: a bundle without bunshin is skipped by the bunshin block" "GENJUTSU_SKILL_DIR=$A/genjutsu/bunshin" "$WORK/out"

H="$WORK/r3/home"
mkdir -p "$WORK/r3/cwd"; mkbundle "$H/.cursor/skills/genjutsu"
run_router "$ROUTER_CAST" "$H" "$WORK/r3/cwd" "" ""
check_grep "router: npx --copy into ~/.cursor/skills" "GENJUTSU_SKILL_DIR=$H/.cursor/skills/genjutsu/cast" "$WORK/out"
H="$WORK/r3b/home"
mkdir -p "$WORK/r3b/cwd" "$H/.config"; mkbundle "$H/.config/opencode/skills/genjutsu"
run_router "$ROUTER_PAINT" "$H" "$WORK/r3b/cwd" "" ""
check_grep "router: any agent's directory, ~/.config/opencode/skills" "GENJUTSU_SKILL_DIR=$H/.config/opencode/skills/genjutsu/paint" "$WORK/out"

H="$WORK/r4/home"; PR="$WORK/r4/project"
mkdir -p "$H" "$PR/src" "$PR/.claude/skills"; mkbundle "$PR/.agents/skills/genjutsu"
ln -s "../../.agents/skills/genjutsu" "$PR/.claude/skills/genjutsu"
run_router "$ROUTER_CAST" "$H" "$PR/src" "" ""
check_grep "router: npx project layout through the symlink" "GENJUTSU_SKILL_DIR=$PR/.agents/skills/genjutsu/cast" "$WORK/out"

H="$WORK/r5/home"
mkdir -p "$WORK/r5/cwd" "$H/.agents/skills/cast" "$H/.agents/skills/bunshin"
printf 'FOREIGN CAST\n' > "$H/.agents/skills/cast/SKILL.md"
printf 'FOREIGN BUNSHIN\n' > "$H/.agents/skills/bunshin/SKILL.md"
run_router "$ROUTER_CAST" "$H" "$WORK/r5/cwd" "" ""; rc=$?
check "router: no bundle anywhere exits non-zero" "1" "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
check_grep "router: no bundle gives the npx command" \
  "npx skills add https://genjutsu.athevon.dev -g" "$WORK/err"
check "router: no bundle prints no pipeline" "0" "$(grep -c 'PIPELINE' "$WORK/out")"
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/r5/cwd" "" ""; rc=$?
check "router: no bundle anywhere, the bunshin block exits non-zero" "1" "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
check "router: no bundle, the bunshin block prints no foreign bunshin" "0" "$(grep -c 'BUNSHIN' "$WORK/out")"

# The router hands the pipeline its GENJUTSU_SKILL_DIR; the pipeline's block
# must then resolve the bundle's modules from it, end to end.
H="$WORK/r6/home"; B="$WORK/r6/skills/genjutsu"
mkdir -p "$H" "$WORK/r6/cwd"; mkbundle "$B"
mkplugin "$H/.claude/plugins/cache/genjutsu/genjutsu/3.6.0"
run_router "$ROUTER_CAST" "$H" "$WORK/r6/cwd" "$B" ""
dir="$(sed -n 's/^GENJUTSU_SKILL_DIR=//p' "$WORK/out")"
check "router to resolver: the printed dir resolves the bundle's modules" \
  "$B/_jutsu" "$(resolve "$H" "$WORK/r6/cwd" "" "" "$dir")"
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/r6/cwd" "$B" ""
dir="$(sed -n 's/^GENJUTSU_SKILL_DIR=//p' "$WORK/out")"
check "router to resolver: the bunshin dir resolves the bundle's modules" \
  "$B/_jutsu" "$(resolve "$H" "$WORK/r6/cwd" "" "" "$dir")"

# --- 20. ui-ux-pro-max finds its own scripts --------------------------------
# Its commands used to `cd` into the module and run scripts/search.py relative
# to it, which breaks as soon as the working directory does not carry over from
# one shell call to the next. Each call now derives UIUX_DIR first.
UIUX_BLOCK="$WORK/uiux.sh"
extract "$SRC_UIUX" '<!-- genjutsu:uiux-dir:start -->' \
  '<!-- genjutsu:uiux-dir:end -->' "$UIUX_BLOCK"

# run_uiux <home> <pwd> <SKILL_BASE> <CLAUDE_SKILL_DIR> <UIUX_DIR given>
run_uiux() {
  (
    set +u +o pipefail
    HOME="$1"; export HOME
    SKILL_BASE="${3:-}"; CLAUDE_SKILL_DIR="${4:-}"; UIUX_DIR="${5:-}"
    export SKILL_BASE CLAUDE_SKILL_DIR UIUX_DIR
    cd "$2" 2>/dev/null || exit 97
    # shellcheck disable=SC1090
    . "$UIUX_BLOCK" >/dev/null 2>"$WORK/err"
    printf '%s' "${UIUX_DIR:-}" > "$WORK/out"
  )
  cat "$WORK/out"
}
mkuiux() { # <module dir>
  mkdir -p "$1/scripts"
  printf 'print("search")\n' > "$1/scripts/search.py"
}

H="$WORK/u1/home"; B="$WORK/u1/genjutsu"
mkdir -p "$H" "$WORK/u1/cwd"; mkbundle "$B"; mkuiux "$B/_jutsu/ui-ux-pro-max"
mkuiux "$H/.claude/skills/ui-ux-pro-max"
check "ui-ux-pro-max: \$SKILL_BASE from the orchestrator wins" \
  "$B/_jutsu/ui-ux-pro-max" "$(run_uiux "$H" "$WORK/u1/cwd" "$B/_jutsu" "" "")"

H="$WORK/u2/home"; M="$WORK/u2/uploads/ui-ux-pro-max"
mkdir -p "$H" "$WORK/u2/cwd"; mkuiux "$M"
check "ui-ux-pro-max standalone: a substituted CLAUDE_SKILL_DIR" \
  "$M" "$(run_uiux "$H" "$WORK/u2/cwd" "" "$M" "")"
check "ui-ux-pro-max standalone: a UIUX_DIR named by the model" \
  "$M" "$(run_uiux "$H" "$WORK/u2/cwd" "" "" "$M")"

H="$WORK/u3/home"
mkdir -p "$WORK/u3/cwd"; mkuiux "$H/.claude/skills/ui-ux-pro-max"
check "ui-ux-pro-max standalone: found in ~/.claude/skills with nothing given" \
  "$H/.claude/skills/ui-ux-pro-max" "$(run_uiux "$H" "$WORK/u3/cwd" "" "" "")"

H="$WORK/u4/home"
mkdir -p "$H" "$WORK/u4/cwd"
check "ui-ux-pro-max: nothing anywhere resolves empty" "" "$(run_uiux "$H" "$WORK/u4/cwd" "" "" "")"
check_grep "ui-ux-pro-max: nothing anywhere says to derive by hand" "derive the design system" "$WORK/err"

# End to end with the real module: derive, then run the real search.py from a
# project directory that is not the module's.
H="$WORK/u5/home"
mkdir -p "$H" "$WORK/u5/project"
got="$(
  set +u
  HOME="$H"; export HOME; SKILL_BASE=""; UIUX_DIR=""
  CLAUDE_SKILL_DIR="$ROOT/skills/_jutsu/ui-ux-pro-max"; export SKILL_BASE UIUX_DIR CLAUDE_SKILL_DIR
  cd "$WORK/u5/project" || exit 1
  . "$UIUX_BLOCK" >/dev/null 2>&1
  python3 "$UIUX_DIR/scripts/search.py" "fintech dashboard" --design-system -f markdown 2>&1 | grep -c '^#'
)"
check "ui-ux-pro-max: the real search.py runs from a project directory" "1" "$([ "${got:-0}" -gt 0 ] && echo 1 || echo 0)"

# --- 21. claude.ai: uploaded skills under /mnt/skills ----------------------
# claude.ai moved uploaded skills from /mnt/skills/user/<name>/ to
# /mnt/skills/plugins/<name>/ (seen on 2026-09-28), next to the user's other
# skills. v3 only probed /mnt/skills/user and found nothing there. The resolver
# and the router read GENJUTSU_CLAUDE_AI_ROOT in place of /mnt/skills, for
# this suite only, so both layouts can be built as fixtures.
M="$WORK/c1/mnt-skills"; H="$WORK/c1/home"
mkdir -p "$H" "$WORK/c1/cwd" "$M/plugins/add-theme" "$M/plugins/ps5-config"
printf 'FOREIGN SKILL\n' > "$M/plugins/add-theme/SKILL.md"
mkbundle "$M/plugins/genjutsu"
export GENJUTSU_CLAUDE_AI_ROOT="$M"
check "claude.ai: the bundle under /mnt/skills/plugins, next to other skills" \
  "$M/plugins/genjutsu/_jutsu" "$(resolve "$H" "$WORK/c1/cwd" "")"

C="$H/.claude/plugins/cache/genjutsu/genjutsu"; mkplugin "$C/3.6.0"
check "claude.ai: /mnt/skills/plugins wins over a stale plugin cache" \
  "$M/plugins/genjutsu/_jutsu" "$(resolve "$H" "$WORK/c1/cwd" "")"

M="$WORK/c2/mnt-skills"; H="$WORK/c2/home"
mkdir -p "$H" "$WORK/c2/cwd"; mkbundle "$M/user/genjutsu"
export GENJUTSU_CLAUDE_AI_ROOT="$M"
check "claude.ai: the older /mnt/skills/user layout still resolves" \
  "$M/user/genjutsu/_jutsu" "$(resolve "$H" "$WORK/c2/cwd" "")"

M="$WORK/c3/mnt-skills"; H="$WORK/c3/home"
mkdir -p "$H" "$WORK/c3/cwd" "$M/plugins/add-theme/_jutsu/gsap"
printf 'FOREIGN SKILL\n' > "$M/plugins/add-theme/SKILL.md"
export GENJUTSU_CLAUDE_AI_ROOT="$M"
run_block "$H" "$WORK/c3/cwd" "" "" ""; rc=$?
check "claude.ai: a foreign _jutsu without motion-principles is not genjutsu" "1" "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
check_grep "claude.ai: the failure names /mnt/skills/plugins among the roots tried" "/mnt/skills/plugins" "$WORK/err"

M="$WORK/c4/mnt-skills"; H="$WORK/c4/home"
mkdir -p "$H" "$WORK/c4/cwd" "$M/plugins/aaa-kit/cast"
printf 'FOREIGN CAST\n' > "$M/plugins/aaa-kit/cast/SKILL.md"
mkbundle "$M/plugins/genjutsu"
export GENJUTSU_CLAUDE_AI_ROOT="$M"
run_router "$ROUTER_CAST" "$H" "$WORK/c4/cwd" "" ""
check_grep "router on claude.ai: finds its bundle under /mnt/skills/plugins" "GENJUTSU_SKILL_DIR=$M/plugins/genjutsu/cast" "$WORK/out"
check "router on claude.ai: a foreign cast is never printed" "0" "$(grep -c 'FOREIGN CAST' "$WORK/out")"
run_router "$ROUTER_BUNSHIN" "$H" "$WORK/c4/cwd" "" ""
check_grep "router on claude.ai: the bunshin block finds the same bundle" "GENJUTSU_SKILL_DIR=$M/plugins/genjutsu/bunshin" "$WORK/out"
M="$WORK/c5/mnt-skills"; H="$WORK/c5/home"; B="$WORK/c5/bundle/genjutsu"
mkdir -p "$H" "$WORK/c5/cwd" "$M/user/add-theme"; mkbundle "$B"
export GENJUTSU_CLAUDE_AI_ROOT="$M"
check "claude.ai: an old /mnt/skills/user without genjutsu never wins over path 1" \
  "$B/_jutsu" "$(resolve "$H" "$WORK/c5/cwd" "" "" "$B/cast")"
run_block "$H" "$WORK/c5/cwd" "" "" ""; rc=$?
check "claude.ai: /mnt/skills/user without genjutsu and nothing else stops the pipeline" "1" "$([ "$rc" -ne 0 ] && echo 1 || echo 0)"
unset GENJUTSU_CLAUDE_AI_ROOT

# --- 22. Arguments typed after the slash command ---------------------------
# Claude Code rewrites an invoked skill's text before the model reads it: the
# words typed after "/genjutsu:cast" replace $ARGUMENTS, $ARGUMENTS[N] and $N
# (https://code.claude.com/docs/en/skills). v4.1.0 read its function arguments
# as positional parameters, so "/genjutsu:cast make the pricing cards feel
# physical" made genjutsu_is_jutsu test "the/motion-principles/SKILL.md" and
# nothing resolved. Every fixture above runs the files as written; this one runs
# them as the model receives them, after the substitution.
#
# simulate_args <file> <out> <word>...: the substitution as documented and as
# observed on Claude Code 2.1.289. $N is the word at 0-based index N and stays
# literal when no word sits there or when a word character follows it; a single
# backslash in front escapes the token and is dropped; when nothing received an
# argument, the words are appended as "ARGUMENTS: <words>".
simulate_args() {
  python3 - "$@" <<'PY'
import re
import sys
src, out, words = sys.argv[1], sys.argv[2], sys.argv[3:]
text = open(src, encoding="utf-8").read()
received = False
def sub(m):
    global received
    slashes, token, indexed, digits = m.group(1), m.group(2), m.group(3), m.group(4)
    if len(slashes) == 1:
        return "$" + token
    if token == "ARGUMENTS":
        received = True
        return slashes + " ".join(words)
    i = int(indexed if indexed is not None else digits)
    if i >= len(words):
        return m.group(0)
    received = True
    return slashes + words[i]
text = re.sub(r"(\\*)\$(ARGUMENTS\[(\d+)\]|ARGUMENTS(?![\w\[])|(\d+)(?!\w))", sub, text)
if not received:
    text += "\n\nARGUMENTS: " + " ".join(words)
open(out, "w", encoding="utf-8").write(text)
PY
}
TYPED="make the pricing cards feel physical"
for pair in "cast:$SRC_CAST" "paint:$SRC_PAINT" "bunshin:$SRC_BUNSHIN" "router:$SRC_ROUTER"; do
  # shellcheck disable=SC2086
  simulate_args "${pair#*:}" "$WORK/typed-${pair%%:*}.md" $TYPED
done

# Three ways in: path 1 (CLAUDE_SKILL_DIR), path 2 (CLAUDE_PLUGIN_ROOT) and the
# plugin cache, which is the one run_loader reaches. Each one goes through
# genjutsu_is_jutsu; the loaders go through load_skill and load_ref.
H="$WORK/a1/home"; P="$WORK/a1/plugin"; C="$H/.claude/plugins/cache/genjutsu/genjutsu/4.1.0"
mkdir -p "$WORK/a1/cwd"; mkplugin "$P"; mkplugin "$C"
mkdir -p "$C/skills/_jutsu/tells/references"
printf 'WEB TELLS\n' > "$C/skills/_jutsu/tells/references/web.md"
BLOCK_AS_WRITTEN="$BLOCK"
for pipe in cast paint bunshin; do
  BLOCK="$WORK/typed-resolver-$pipe.sh"
  extract "$WORK/typed-$pipe.md" '<!-- genjutsu:shared:skill-base:start -->' \
    '<!-- genjutsu:shared:skill-base:end -->' "$BLOCK"
  check "typed arguments, $pipe: CLAUDE_SKILL_DIR still resolves the plugin's modules" \
    "$P/skills/_jutsu" "$(resolve "$H" "$WORK/a1/cwd" "" "$P/skills/$pipe" "")"
  check "typed arguments, $pipe: CLAUDE_PLUGIN_ROOT still resolves them" \
    "$P/skills/_jutsu" "$(resolve "$H" "$WORK/a1/cwd" "$P" "" "")"
  run_loader "$H" 'load_skill gsap'
  check "typed arguments, $pipe: load_skill prints the module" "GSAP MODULE" "$(cat "$WORK/out")"
  run_loader "$H" 'load_ref tells references/web.md'
  check "typed arguments, $pipe: load_ref prints the reference" "WEB TELLS" "$(cat "$WORK/out")"
done
BLOCK="$BLOCK_AS_WRITTEN"

B="$WORK/a2/skills/genjutsu"
mkdir -p "$WORK/a2/home" "$WORK/a2/cwd"; mkbundle "$B"
for pipe in cast paint bunshin; do
  extract "$WORK/typed-router.md" "<!-- genjutsu:router:$pipe:start -->" \
    "<!-- genjutsu:router:$pipe:end -->" "$WORK/typed-router-$pipe.sh"
  run_router "$WORK/typed-router-$pipe.sh" "$WORK/a2/home" "$WORK/a2/cwd" "$B" ""
  check_grep "typed arguments, router: the $pipe block still finds its bundle" \
    "GENJUTSU_SKILL_DIR=$B/$pipe" "$WORK/out"
done

# --- summary ---
echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ] || exit 1
