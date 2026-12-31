#!/usr/bin/env bash
# release-check.sh: the release check, run by hand on a machine of ours (Pascal), never in CI: her interface tested as
# it ships, against a throwaway Nina of the release whose tasks run on a local model (Ollama), never the house's.
#
#   scripts/release-check.sh                 local: nina-live's office harness at the mains (or the *_REF given)
#   TARGET=vm RELEASE_PANEL=http://…  scripts/release-check.sh     a VM's install, its panel forwarded here
#
# Stages (each is reported; a stage that fails does not stop the next unless she cannot start):
#   1 screens   her screens against the fake panel, the phone's, the voice frames; nina-kiosk's unit tests
#   2 start     (local) office.sh prepare + start, office premises: TASKS=local (Ollama), an invented Home Assistant
#               (FAKEHA=1), Prana unit (FAKEPRANA=1), desk and travel, her plugin store on (STORE=1) with nina-plugins'
#               marketplace beside her, for tests/release/plugins.spec.mjs
#   3 live      the live project read only against her (smoke, settings, desk)
#   4 release   her tabs and cards on her real panel; her plugins (store, settings, Test, restart, tools); every
#               release test but those tagged @house
#   5 contract  every action her screens send is one her panel knows (last: it changes her)
#   6 stop      (local) she is stopped; her folder is kept for reading (DIR)
#   7 house     (local) a second Nina after her, on the same ports, house premises (no binding: every plugin admitted),
#               in DIR-house: FAKEHA=1 FAKEPRANA=1 DESK=fake TRAVEL=fake KITCHEN=1 STORE=1 (feeds comes from her store);
#               the release tests tagged @house
#               (what office premises keep from her tasks: travel, kitchen, feeds; R1's home cases); then stopped
#
# Env: NINA_LIVE (default ../nina-live), DIR (default ~/nina-harness/release), PANEL_PORT (18873), MPD_PORT (6613),
#      METIS_LANG_DIR (default ../metis-lang: at nina-live's pin), TASK_MODEL (office.sh's default), KEEP=1 (the last Nina is
#      left running: the house one when stage 7 runs, as the office one is always stopped before it). The report: reports/release/<time>.md, with the versions tested.
set -uo pipefail
HERE=$(cd "$(dirname "$0")/.." && pwd)
cd "$HERE"
TARGET=${TARGET:-local}
NINA_LIVE=${NINA_LIVE:-$HERE/../nina-live}
export DIR=${DIR:-$HOME/nina-harness/release} PANEL_PORT=${PANEL_PORT:-18873} MPD_PORT=${MPD_PORT:-6613}
export METIS_LANG_DIR=${METIS_LANG_DIR:-$HERE/../metis-lang}
id=$(date +%Y%m%dT%H%M)
out=$HERE/reports/release; mkdir -p "$out"; rep=$out/$id.md; log=$out/$id.log
rows=() fail=0
stage() { # NAME COMMAND…: runs it, its output into the log, its row into the report
  local name=$1; shift
  echo "== $name: $*" | tee -a "$log"
  local t0=$SECONDS
  if "$@" >>"$log" 2>&1; then rows+=("| $name | PASS | $((SECONDS - t0)) s |"); else rows+=("| $name | FAIL | $((SECONDS - t0)) s |"); fail=1; fi
  echo "   ${rows[-1]}"
}

case $TARGET in
local)
  PANEL=http://127.0.0.1:$PANEL_PORT
  [ "$PANEL_PORT" = 8770 ] && { echo "port 8770 is the house's Nina" >&2; exit 2; }
  ;;
vm)
  PANEL=${RELEASE_PANEL:?"TARGET=vm: RELEASE_PANEL, the VM's panel as forwarded here"}
  ;;
*) echo "TARGET local or vm" >&2; exit 2 ;;
esac

# the repos nina-live's catalog links as working trees (the house's composition: nina-narratives/devices and the
# plugins' domains it links): a release is tested at their mains, so each must be at its origin/main (nina-controller,
# 2026-12-18; a checkout left at an old commit by a certification night broke the house image). The modules are
# exported at their refs by office.sh and named in sources.txt; these are not.
catalog_at_main() {
  local f top seen="" bad=0
  while IFS= read -r f; do
    top=$(git -C "$(dirname "$f")" rev-parse --show-toplevel 2>/dev/null) || continue
    case " $seen " in *" $top "*) continue ;; esac
    seen="$seen $top"
    git -C "$top" fetch -q origin 2>/dev/null
    if [ "$(git -C "$top" rev-parse HEAD)" = "$(git -C "$top" rev-parse origin/main 2>/dev/null)" ]; then
      echo "$(basename "$top") $(git -C "$top" rev-parse --short HEAD) (its main, linked by the catalog)"
    else
      echo "$(basename "$top") $(git -C "$top" rev-parse --short HEAD) NOT its main $(git -C "$top" rev-parse --short origin/main) (linked by the catalog)"; bad=1
    fi
  done < <(find -L "$NINA_LIVE/catalog/domains" -maxdepth 2 -print0 2>/dev/null | xargs -0 -r readlink -f | sort -u)
  return $bad
}
[ "$TARGET" = local ] && stage "0 the catalog's linked checkouts at their mains" bash -c "$(declare -f catalog_at_main); NINA_LIVE='$NINA_LIVE' catalog_at_main | tee '$out/$id.catalog'"

stage "1 screens (fake panel, phone, voice)" npx playwright test --project=fake --project=phone --project=voice --reporter=line
stage "1 kiosk unit tests" npm run --silent test:unit

# warm: the local model in memory before she is asked. It is unloaded after some minutes unused, loading it may take
# longer than the 20 s she waits for an answer, and the first case then fails for no fault of hers (31 December 2026).
warm() {
  curl -sf -m 180 -o /dev/null -H 'Content-Type: application/json' "${OLLAMA_BASE_URL%/v1}/api/generate" \
    -d "{\"model\":\"${TASK_MODEL:-gpt-oss:20b}\",\"keep_alive\":\"30m\",\"options\":{\"num_ctx\":${WARM_CTX:-32768}}}"
}
if [ "$TARGET" = local ]; then
  export TASKS=local DESK=fake TRAVEL=fake TYPED=1 STORE=1 FAKEHA=1 FAKEPRANA=1 # her store, for her plugins' tests;
  # FAKEHA: her home on an invented Home Assistant (HOME_PROVIDER=ha), FAKEPRANA: an invented Prana unit (R1, R5)
  export RELEASE_MARKETPLACE=$DIR/marketplace # nina-plugins at the release, beside her (office.sh STORE=1)
  export RELEASE_DIR=$DIR # her pid and log, for the checks her interface cannot make (a restart, a secret in her log)
  "$NINA_LIVE/scripts/harness/office.sh" stop >/dev/null 2>&1
  [ -d "$DIR" ] && mv "$DIR" "$DIR.before-$id" # a new Nina each run: nothing kept from the last
  stage "2 prepare (office.sh, TASKS=local)" "$NINA_LIVE/scripts/harness/office.sh" prepare
  stage "2 start" "$NINA_LIVE/scripts/harness/office.sh" start
  for _ in $(seq 1 60); do curl -s -m 2 -o /dev/null "$PANEL/api/state" && break; sleep 2; done
fi
if ! curl -s -m 5 -o /dev/null "$PANEL/api/state"; then
  rows+=("| her panel at $PANEL | FAIL: not answering | |"); fail=1
elif ! node scripts/her-ready.mjs "$PANEL"; then # answered twice ~10 s apart, her event stream up (s-4412c9f0)
  rows+=("| her panel at $PANEL | FAIL: answers, not ready (scripts/her-ready.mjs) | |"); fail=1
else
  NINA_PANEL=$PANEL stage "3 live, read only" npx playwright test --project=live --reporter=line
  [ -n "${OLLAMA_BASE_URL:-}" ] && stage "4 the local model in memory" warm
  RELEASE_PANEL=$PANEL RELEASE_THROWAWAY=1 stage "4 release: her screens on her panel" npx playwright test --project=release --grep-invert @house --reporter=line
  RELEASE_PANEL=$PANEL RELEASE_THROWAWAY=1 stage "5 contract: every action her screens send" npx playwright test --project=release-contract --no-deps --reporter=line
fi
if [ "$TARGET" = local ]; then
  "$NINA_LIVE/scripts/harness/office.sh" stop >/dev/null 2>&1 # the office Nina stopped: the house one takes its ports
  (
    export DIR=$DIR-house PREMISES=house KITCHEN=1 RELEASE_DIR=$DIR-house RELEASE_MARKETPLACE=$DIR-house/marketplace
    [ -d "$DIR" ] && mv "$DIR" "$DIR.before-$id"
    stage "7 house: prepare (PREMISES=house)" "$NINA_LIVE/scripts/harness/office.sh" prepare
    stage "7 house: start" "$NINA_LIVE/scripts/harness/office.sh" start
    stage "7 house: her panel ready" node scripts/her-ready.mjs "$PANEL"
    [ -n "${OLLAMA_BASE_URL:-}" ] && stage "7 house: the local model in memory" warm
    RELEASE_PANEL=$PANEL RELEASE_THROWAWAY=1 stage "7 house: the @house release tests" npx playwright test --project=release --grep @house --reporter=line
    [ "${KEEP:-}" != 1 ] && "$NINA_LIVE/scripts/harness/office.sh" stop >/dev/null 2>&1
    printf '%s\n' "${rows[@]}" > "$out/$id.house-rows"; echo $fail > "$out/$id.house-fail"
  )
  [ -f "$out/$id.house-rows" ] && { mapfile -t rows < "$out/$id.house-rows"; fail=$(( fail | $(cat "$out/$id.house-fail") )); rm -f "$out/$id.house-rows" "$out/$id.house-fail"; }
fi

{
  echo "# Release check $id ($TARGET)"
  echo
  echo "Her panel: $([ "$TARGET" = local ] && echo "a throwaway Nina from office.sh, tasks on $(grep -o 'ollama/[^"]*' "$DIR/nina.log" 2>/dev/null | head -1 || echo 'a local model')" || echo "$PANEL")."
  echo
  [ -f "$DIR/sources.txt" ] && { echo "Versions:"; echo; sed 's/^/- /' "$DIR/sources.txt"; echo; }
  [ -f "$out/$id.catalog" ] && { echo "The catalog's linked checkouts (the house's composition):"; echo; sed 's/^/- /' "$out/$id.catalog"; echo; rm -f "$out/$id.catalog"; }
  echo "| stage | result | time |"; echo "|---|---|---|"
  printf '%s\n' "${rows[@]}"
  echo
  echo "Each stage's output: reports/release/$id.log (local)."
} > "$rep"
cat "$rep"
exit $fail
