#!/usr/bin/env bash
# baseline.sh: the plugin baseline in one command (the user, 2026-12-19: "We set up, tear down, install plugin. and
# executing the test provided by other agents"). Each plugin is tested once ("It's the same code. It makes no sense to
# test it twice. We need coverage"), on one of two targets:
#
#   the computer: a throwaway Nina from nina-live (scripts/harness/office.sh: her store, her tasks on the local model,
#                 invented Home Assistant, Prana, web, desk and travel), prepared, started and stopped here;
#   the phone:    a lab AVD with Nina Pocket (signed in, her keys), booted here when it is not running and shut
#                 down after when it was booted here.
#
# scripts/lifecycle.mjs runs Q1-Q6 for each plugin on its target (a plugin whose targets do not name the target is
# reported n/a there); this writes one table of both, reports/baseline-STAMP.md.
#
#   scripts/baseline.sh [host|phone|both]          (default both)
#
# Environment (defaults: nina-controller's block in lab/PORTS.md):
#   HOST_PLUGINS   the computer's set  (default: household home-assistant host tuya prana kitchen; household first, so its own
#                  Q1-Q6 run before a device plugin brings it. personality is shipped (listed, SKILLS), no store install:
#                  revisor's redesign, 2026-12-19; its store lifecycle is K3 of plugins/SKILLS-TEST-DESIGN.md)
#   PHONE_PLUGINS  the phone's set     (default: nina-android google-services communication search travel feeds personas)
#   NINA_LIVE      the nina-live checkout the harness is built from (default ../nina-live); its siblings (the plugins
#                  the catalog links, nina-narratives) must be at their mains, or her image is not its golden
#   REPO_ROOT, METIS_LANG_DIR  office.sh's (default: NINA_LIVE's parent, REPO_ROOT/metis-lang)
#   DIR, PANEL_PORT, MPD_PORT, FAKEHA_PORT, FAKEPRANA_PORT, FAKEWEB_PORT  the harness (~/nina-harness/baseline,
#                  18880, 6620, 18886, 18887, 18885)
#   AVD, AVD_PORT  the phone (Pixel_7_Nina_API_36_nina.pero.tm, 5580: the WhatsApp lab's; lifecycle installs again any
#                  plugin it found installed, and no test sends a message)
#   APK            install this Pocket build first (adb install -r: her data kept); default: the one installed
#   SCREENS=0      skip the release suite's screens on the phone (default: run them after its plugins)
#   KEEP=1         leave the harness and the emulator running after
set -uo pipefail
HERE=$(cd "$(dirname "$0")/.." && pwd)
WHAT=${1:-both}
HOST_PLUGINS=${HOST_PLUGINS:-household home-assistant host tuya prana kitchen}
PHONE_PLUGINS=${PHONE_PLUGINS:-nina-android google-services communication search travel feeds personas}
NINA_LIVE=$(cd "${NINA_LIVE:-$HERE/../nina-live}" 2>/dev/null && pwd) || { echo "baseline: no nina-live at ${NINA_LIVE:-$HERE/../nina-live} (set NINA_LIVE)" >&2; exit 2; }
export REPO_ROOT=${REPO_ROOT:-$(dirname "$NINA_LIVE")} METIS_LANG_DIR=${METIS_LANG_DIR:-$(dirname "$NINA_LIVE")/metis-lang}
export DIR=${DIR:-$HOME/nina-harness/baseline} PANEL_PORT=${PANEL_PORT:-18880} MPD_PORT=${MPD_PORT:-6620}
export FAKEHA_PORT=${FAKEHA_PORT:-18886} FAKEPRANA_PORT=${FAKEPRANA_PORT:-18887} FAKEWEB_PORT=${FAKEWEB_PORT:-18885}
export SKILLS=${SKILLS:-personality} SHIPPED=${SHIPPED-personality} TASKS=local DESK=fake TRAVEL=fake TYPED=1 STORE=1 FAKEHA=1 FAKEPRANA=1 FAKEWEB=1
AVD=${AVD:-Pixel_7_Nina_API_36_nina.pero.tm} AVD_PORT=${AVD_PORT:-5580} SERIAL=emulator-${AVD_PORT:-5580}
EMU=${EMU:-$HOME/Android/Sdk/emulator/emulator} ADB=${ADB:-adb}
[ "$PANEL_PORT" = 8770 ] && { echo "baseline: 8770 is the house's Nina" >&2; exit 2; }
H=$(date +%H); [ "$H" -ge 3 ] && [ "$H" -lt 8 ] && { echo "baseline: quiet hours (03:00-08:00): installs restart a Nina" >&2; exit 2; }
cd "$HERE"
STAMP=$(date -u +%Y-%m-%dT%H-%M-%S)
reports=()
started_harness=0 booted=0
teardown() {
  [ "${KEEP:-}" = 1 ] && return
  [ $started_harness = 1 ] && "$NINA_LIVE/scripts/harness/office.sh" stop >/dev/null 2>&1 && echo "harness stopped"
  [ $booted = 1 ] && "$ADB" -s "$SERIAL" emu kill >/dev/null 2>&1 && echo "$SERIAL shut down"
}
trap teardown EXIT
newest() { ls -t reports/lifecycle-"$1"-*.json 2>/dev/null | head -1; }

if [ "$WHAT" = both ] || [ "$WHAT" = host ]; then
  echo "== the computer: harness $DIR on $PANEL_PORT, nina-live $(git -C "$NINA_LIVE" rev-parse --short HEAD)"
  # her image is built from the catalog's linked checkouts: each at its main, or the golden refuses it
  for r in $(find -L "$NINA_LIVE/catalog/domains" -maxdepth 2 -print0 2>/dev/null | xargs -0 -r readlink -f | xargs -r -n1 dirname | sort -u); do
    top=$(git -C "$r" rev-parse --show-toplevel 2>/dev/null) || continue
    [ "$(git -C "$top" rev-parse HEAD)" = "$(git -C "$top" rev-parse origin/main 2>/dev/null)" ] || echo "note: $(basename "$top") is not at its origin/main (fetch it: her image may not be its golden)"
  done | sort -u
  "$NINA_LIVE/scripts/harness/office.sh" stop >/dev/null 2>&1
  [ -d "$DIR" ] && rm -rf "$DIR.before" && mv "$DIR" "$DIR.before" # a new Nina each run: nothing kept from the last
  if "$NINA_LIVE/scripts/harness/office.sh" prepare > "$HERE/reports/.harness-prepare.log" 2>&1 && "$NINA_LIVE/scripts/harness/office.sh" start > "$HERE/reports/.harness-start.log" 2>&1; then
    started_harness=1
    node scripts/her-ready.mjs "http://127.0.0.1:$PANEL_PORT" || echo "baseline: her panel on $PANEL_PORT is not ready; the lifecycle runs anyway" >&2
    before=$(newest "$PANEL_PORT")
    RELEASE_DIR=$DIR node scripts/lifecycle.mjs --panel "http://127.0.0.1:$PANEL_PORT" $HOST_PLUGINS
    after=$(newest "$PANEL_PORT"); [ -n "$after" ] && [ "$after" != "$before" ] && reports+=("$after")
    [ "${KEEP:-}" != 1 ] && "$NINA_LIVE/scripts/harness/office.sh" stop >/dev/null 2>&1 && started_harness=0 && echo "harness stopped"
  else
    echo "baseline: the harness did not start (reports/.harness-prepare.log, .harness-start.log):" >&2
    tail -n 3 "$HERE/reports/.harness-prepare.log" "$HERE/reports/.harness-start.log" >&2
  fi
fi

if [ "$WHAT" = both ] || [ "$WHAT" = phone ]; then
  echo "== the phone: $AVD as $SERIAL"
  if ! "$ADB" devices | grep -q "^$SERIAL\s*device"; then
    "$EMU" -avd "$AVD" -port "$AVD_PORT" -no-snapshot-load -feature -Vulkan -no-audio -no-window >/dev/null 2>&1 &
    booted=1
    "$ADB" -s "$SERIAL" wait-for-device
  fi
  # booted means its package service is up: an install before that fails ("Can't find service: package"), and the run
  # went on with the build that was there (2026-12-19: 172 tested as 174)
  until [ "$("$ADB" -s "$SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do sleep 3; done
  if [ -n "${APK:-}" ]; then
    "$ADB" -s "$SERIAL" install -r "$APK" 2>&1 | tail -1 | grep -q '^Success' || { echo "baseline: $APK did not install on $SERIAL" >&2; exit 1; }
  fi
  echo "Pocket on $SERIAL: $("$ADB" -s "$SERIAL" shell dumpsys package live.nina.pocket | grep -m1 -o 'versionName=[^ ]*')"
  before=$(newest "$SERIAL")
  node scripts/lifecycle.mjs --avd "$SERIAL" $PHONE_PLUGINS
  after=$(newest "$SERIAL"); [ -n "$after" ] && [ "$after" != "$before" ] && reports+=("$after")
  # her screens on the phone: the release suite on its forwarded panel (claudia's RELEASE_ADB, 2026-12-19); what a
  # phone cannot do here (the invented desk, fakeweb's weather and radio) skips with its reason
  if [ "${SCREENS:-1}" = 1 ]; then
    sp=$((19400 + AVD_PORT % 1000)); "$ADB" -s "$SERIAL" forward tcp:$sp tcp:8770 >/dev/null
    # her panel ready first: the lifecycle just restarted her, and the 12-22 screens started 19 s after it lost their
    # connection in 11 agenda cases (s-4412c9f0); the same cases after a clean start lost none
    node scripts/her-ready.mjs "http://127.0.0.1:$sp" || echo "baseline: her panel on $SERIAL is not ready; the screens run anyway, read their reds with that" >&2
    RELEASE_ADB=$SERIAL RELEASE_PANEL=http://127.0.0.1:$sp RELEASE_THROWAWAY=1 VOICE_TURNS=1 \
      npx playwright test --project=release tests/release/{screen,screens,cards,agenda,choice,search,surprises}.spec.mjs \
      --reporter=line > "reports/screens-$SERIAL-$STAMP.txt" 2>&1
    echo "screens: $(grep -E '^ +[0-9]+ (passed|failed|skipped|flaky)' "reports/screens-$SERIAL-$STAMP.txt" | tr -s ' ' | tr '\n' ';') reports/screens-$SERIAL-$STAMP.txt"
    screens="reports/screens-$SERIAL-$STAMP.txt"
  fi
fi

[ ${#reports[@]} -gt 0 ] || { echo "baseline: no report" >&2; exit 1; }
node scripts/baseline-report.mjs "reports/baseline-$STAMP.md" "${reports[@]}"
if [ -n "${screens:-}" ]; then
  { echo; echo "## Her screens on the phone (tests/release, $SERIAL)"; echo; grep -E '^ +[0-9]+ (passed|failed|skipped|flaky)|^ +\[release\] ' "$screens" | sed 's/^ */- /'; } >> "reports/baseline-$STAMP.md"
fi
