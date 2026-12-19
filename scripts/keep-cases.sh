#!/usr/bin/env bash
# keep-cases.sh: rules-run-on step 4 (s-2d98c0b9, steps/step4-cases.md), the ten live cases of the member that keeps
# its state, each run with rules.keep OFF and ON on a localhost Nina: nina-live's scripts/harness/office.sh with the
# invented home (HOME_PROVIDER=fake), an invented Prana unit in the kitchen (FAKEPRANA=1: her air member's airing and
# heating carried out on it, its effect on the kitchen's humidity the test's), an empty house (EMPTY_HOUSE=1: only what
# is discovered), her tasks on the local model (TASKS=local). Silent: no microphone, no sound, her own null player.
#
#   keep-cases.sh prepare off|on        build the arm's Nina once and keep a clean copy of her home (DIR.clean.tgz)
#   keep-cases.sh run off|on N          case N on a fresh copy: its set-up, its words, its waits; then its record
#   keep-cases.sh all off|on            the ten cases in turn
#   keep-cases.sh record off|on N       the record again from the case's log (no run)
#
# Env: NINA_LIVE (default ~/repo/nina-live; the branch under test checked out there), METIS_LANG_DIR (nina-live's pin),
# CATALOG (the house's catalog: a nina-live catalog/ whose domains are the rules under test; office.sh's default),
# OUT (default ~/nina-harness/keep-cases): each case's log, record and trace under OUT/ARM/N/.
# What each case reads (step4-cases.md): the director's questions (ontology tick-question), the kept part (world asked,
# kept), step events, the deeds' receipts (world command, call), what she said (view note, dialog tick-said, reply),
# the pursuit's end (satisfied / given_up and its reason), and the model requests (her task's "turn" events).
# Each case's summary and the record check (a done said with no command, a deed sent twice, no_effect for a deed
# that never went out, a kept leak): python3 scripts/summarize.py --check $OUT/ARM/CASE ... (exit 1 when any fails).
set -euo pipefail
cmd=${1:?prepare|run|all|record}; arm=${2:?off|on}
case $arm in off|on) ;; *) echo "arm: off or on" >&2; exit 2 ;; esac
NINA_LIVE=${NINA_LIVE:-$HOME/repo/nina-live}
OFFICE=$NINA_LIVE/scripts/harness/office.sh
OUT=${OUT:-$HOME/nina-harness/keep-cases}
export DIR=$OUT/$arm/home PANEL_PORT=${PANEL_PORT:-18871} FAKEPRANA_PORT=${FAKEPRANA_PORT:-18891} SAY_WAIT=${SAY_WAIT:-90}
export PREMISES=house HOME_PROVIDER=fake FAKEPRANA=1 EMPTY_HOUSE=1 TASKS=local NO_FETCH=${NO_FETCH:-1}
[ "$arm" = on ] && export KEEP=1 || export KEEP=
export NARRATION=${NARRATION:-info}   # her narration on: off asks quiet, which holds her deeds (case 12 asks quiet itself, by dnd)
export SPANS=${SPANS:-'{moment: 0.1, quarter: 0.33, half_hour: 0.67, hour: 1}'}   # short spans (nina-controller's rules.spans)
unit=http://127.0.0.1:$FAKEPRANA_PORT
db() { echo "$DIR/.local/share/nina/nina.db"; }

effect() { curl -fsS -d "{\"effect\":\"$1\",\"after\":${2:-20}}" "$unit/fake/effect" > /dev/null; }  # "" none
sense() { curl -fsS -H 'Content-Type: application/json' -d "$(jq -nc --arg e "$1" --arg s "$2" \
  '{action:"plugin_call", arg:({plugin:"fakehome", path:"/ui/set", body:{entity:$e, state:$s}}|tojson)}')" \
  "http://127.0.0.1:$PANEL_PORT/api/do" > /dev/null; }
# a turn she does not answer is shown and the case goes on to its record: the check judges it, the script does not
# stop on it (grep's no-match under pipefail ended a case before record(), and its check found nothing to judge)
say() {
  echo "  say: $1"
  local out rc=0
  out=$(bash "$OFFICE" say "$1" 2>&1) || rc=$?
  [ $rc = 0 ] || echo "    (say ended with exit $rc)"
  grep -E '^(tool|reply) ' <<<"$out" | cut -c1-240 | sed 's/^/    /' || echo "    (no tool call and no reply)"
}
wait_s() { echo "  wait ${1}s"; sleep "$1"; }
mark() { sqlite3 "$(db)" "select coalesce(max(seq),0) from events"; }

prepare() {
  bash "$OFFICE" stop > /dev/null 2>&1 || true
  rm -rf "$DIR"; mkdir -p "$DIR"
  bash "$OFFICE" prepare
  bash "$OFFICE" start
  for _ in $(seq 60); do grep -q 'plugin prana: .*prana_fake_kitchen_unit' "$DIR/nina.log" && break; sleep 1; done
  sleep 5
  bash "$OFFICE" stop
  rm -f "$DIR/nina.log" "$DIR/fakeprana.log"
  tar -C "$DIR" -czf "$DIR.clean.tgz" .
  echo "prepared $arm: $DIR.clean.tgz ($(sed -n 1p "$DIR/sources.txt"))"
}

# fresh EFFECT AFTER [KEY=VALUE...]: her home as prepared, her log empty (her world's first beliefs are the case's), the
# invented home's readings from the start (kitchen_humidity, kitchen_temperature, studio_humidity, studio_temperature:
# its config), the unit's effect (ENTITY=STATE or ENTITY=FROM>TO, a ramp; "" none) after AFTER seconds of its fans
fresh() {
  local effect=${1:-} after=${2:-20}; shift 2 || true
  bash "$OFFICE" stop > /dev/null 2>&1 || true
  [ -f "$DIR.clean.tgz" ] || { echo "keep-cases.sh prepare $arm first" >&2; exit 1; }
  rm -rf "$DIR"; mkdir -p "$DIR"; tar -C "$DIR" -xzf "$DIR.clean.tgz"
  rm -f "$DIR"/.local/share/nina/nina.db*
  local cfg=""
  # her spans are short here (SPANS: an hour is a minute), so the invented dehumidifier dries on the same clock: 20
  # points inside the dehumidifying's span (a point every DRY_EVERY s, default 3; its natural 10 s showed no effect
  # in time, step 5 reruns 2026-12-15), under the 2 points in 5 s that read as a weird reading
  case " $* " in *" dehumidify_to="*) case " $* " in *" dehumidify_every="*) ;; *) set -- "$@" "dehumidify_every=${DRY_EVERY:-2}";; esac;; esac
  for kv in "$@"; do cfg="${cfg:+$cfg, }${kv%%=*}: \"${kv#*=}\""; done
  [ -n "${FRESH_SED:-}" ] && sed -i "$FRESH_SED" "$DIR/nina/nina.yaml"
  [ -n "$cfg" ] && sed -i "s|^  - {name: fakehome, path: \(.*\)}$|  - {name: fakehome, path: \1, config: {$cfg}}|" "$DIR/nina/nina.yaml"
  PRANA_EFFECT=$effect PRANA_AFTER=$after bash "$OFFICE" start | tail -1
  sleep 15
}

# panel_do ACTION ARG: her panel's action (dnd on|off, presence JSON)
# fans_on: the unit's fans started before the person speaks (her home reads it at its next poll): a heating case
# tests its own question, not the air rules' "the heater only runs with the fans" (O5, R14 after the flip)
fans_on() { curl -fsS -X POST "$unit/setSpeedIsOn" -H 'Content-Type: application/json' -d '{"value": true}' > /dev/null \
  || echo "  unit: fans refused" >&2; sleep 20; }

panel_do() { curl -fsS -X POST "http://127.0.0.1:$PANEL_PORT/api/do" -H 'Content-Type: application/json' \
  -d "$(jq -cn --arg a "$1" --arg g "$2" '{action: $a, arg: $g}')" > /dev/null || echo "  panel: $1 refused" >&2; }

# fresh_radar: as fresh, with her radar's readings taken (the harness writes radar: false; presence is a radar's)
fresh_radar() { local e=$1 a=$2; shift 2; FRESH_SED='s|^radar: false|radar: true|' fresh "$e" "$a" "$@"; }

# the record of one case: its rows of her log, by what step4-cases.md reads; then the trace
record() {
  local n=$1 from=${2:-0} d=$OUT/$arm/$n
  mkdir -p "$d"; rm -f "$d/nina.db"; sqlite3 "$(db)" ".backup '$d/nina.db'"  # her log is WAL: a plain copy misses it
  cp "$DIR/nina.log" "$d/nina.log" 2>/dev/null || true
  curl -fsS "$unit/fake/log" > "$d/unit.log" 2>/dev/null || cp "$DIR/fakeprana.log" "$d/unit.log" 2>/dev/null || true
  # a second unit (FAKEPRANA_UNITS=2, case 18): its commands too, or what she did on it reads as never sent
  [ "${FAKEPRANA_UNITS:-1}" = 2 ] && { curl -fsS "http://127.0.0.1:$((FAKEPRANA_PORT + 1))/fake/log" >> "$d/unit.log" 2>/dev/null || true; }
  {
    echo "# case $n, rules.keep $arm ($(date -Iseconds))"; echo
    echo "## the deeds the unit was given"; echo; sed 's/^/    /' "$d/unit.log"; echo
    echo "## her log"; echo
    sqlite3 -separator ' | ' "$d/nina.db" "select seq, strftime('%H:%M:%S',at,'unixepoch','localtime'), stream, kind, substr(coalesce(key,''),1,40),
      substr(replace(data, char(10), ' '),1,300) from events where seq > $from and (
        (stream='ontology' and kind in ('tick-question','kept','step','steps_capped','pursuit','acted','reached','round','gate','act','member','carried','idea','crossing'))
        or (stream='world' and kind in ('asked','kept','command')) or (stream='world' and kind='tell' and data like '%receipt\_%' escape '\\')
        or (stream='confirm') or (stream='world' and kind in ('dnd','narration'))
        or (stream='call') or (stream='view' and kind='note') or (stream='dialog' and kind in ('turn','tool','tick-said','reply_done','note_queued','note_filtered'))
        or (stream='task' and kind in ('created','turn','done','failed','tool')) or kind like '%satisfied%' or kind like '%given_up%' or data like '%given_up(%' or data like '%satisfied(%')
      order by seq" | sed 's/^/    /'
    echo; echo "## counts"; echo
    echo "    director questions: $(sqlite3 "$d/nina.db" "select count(*) from events where seq>$from and stream='ontology' and kind='tick-question'")"
    echo "    model requests (task turns): $(sqlite3 "$d/nina.db" "select count(*) from events where seq>$from and stream='task' and kind='turn'")"
    echo "    deeds to the unit: $(grep -c '"what":"\(fans\|heater\)"' "$d/unit.log" || true)"
  } > "$d/record.md"
  local trace=${TRACE_PY:-$NINA_LIVE/../nina-narratives/evaluation/loop/trace.py}
  [ -f "$trace" ] && python3 "$trace" "$d/nina.db" --seq "$from:999999999" > "$d/trace.txt" 2>&1 || true
  echo "  record: $d/record.md"
}

# the cases (step4-cases.md); what the person says, typed. AIR (cases 1, 2, 7, 8, 10): freshness (step4-cases.md's
# words; her home reads no freshness, so its only reading is what is said: the world's answer in case 1 is the person's
# "the air is fresh now") or humidity (the kitchen thermometer's 78 % read, and its fall to 52 % once airing has run:
# the unit's effect; none in case 2). With freshness the kitchen's humidity is put fair first (45 %), so it is the only
# level that is off.
AIR=${AIR:-freshness}
air_start() { # $1: the unit's effect for humidity (case 1's world answer: the kitchen dries, 78 % to 58 %), "" none
  if [ "$AIR" = humidity ]; then fresh "${1:+sensor.fake_kitchen_humidity=78>58}" "${2:-20}" kitchen_humidity=78
  else fresh "" "${2:-20}" kitchen_humidity=45; fi
}
# WISH=split: the situation and the wish as two turns (the voice lifted "It's damp in here; I'd like it drier." as the
# statement alone, the wish dropped: step 4's first arms); default: one sentence, as step4-cases.md has it
said_wish() { if [ "${WISH:-one}" = split ]; then say "$1."; say "$2."; else say "$1; $2."; fi; }
damp() { said_wish "It's damp in here" "I'd like it drier"; }
stale() { said_wish "The air is stale in here" "I'd like it fresh"; }
air_words() { say "I'm cooking in the kitchen."; if [ "$AIR" = humidity ]; then damp; else stale; fi; }
run_case() {
  local n=$1 from
  case $n in
  1) # stale air while cooking; the world answers
    air_start yes; from=$(mark); air_words; wait_s 30
    [ "$AIR" = freshness ] && say "The air is fresh now."
    wait_s 60 ;;
  2) # as 1, and the window does nothing
    air_start ""; from=$(mark); air_words; wait_s 120 ;;
  3) # a mild way, no question: the air damp (the kitchen's 78 %), a dehumidifier (it dries the kitchen to 58 % once on).
    # Her ontology makes it mild now (sub_class(dehumidifying, function), mild(begin, function)): done on her own idea
    # with no question (revisor, 2026-12-19; read on the house harness at nina-live 6b97533). Judge (summarize.py
    # JUDGES): no confirm, the dehumidifier on, the wish satisfied (the kitchen at 58 %)
    fresh "" 20 kitchen_humidity=78 dehumidify_to=58; from=$(mark)
    damp; wait_s 110 ;;
  4) # retired (revisor, 2026-12-19): "no" to a lasting way; the dehumidifier is mild now, so nothing is asked, and no
    # lasting fake appliance is planned (nina-controller)
    echo "case 4 is retired: no lasting way in this world to say no to (revisor, 2026-12-19)" >&2; return 2 ;;
  5) # nobody answers: silence for the question's lifetime (150 s held, awaitStands)
    fresh "" 20 kitchen_humidity=78 dehumidify_to=58; from=$(mark)
    damp; wait_s 200 ;;
  6) # two wishes at once: freshness low, temperature low (both thermometers at 16 °C, the kitchen's humidity fair)
    # expect (nina-narratives rules-pursuit-shared 0546bbb): one way out per wish; a tied wish's other LASTING way may
    # still come as her suggestion, a question beside the served wish: count it, and say whether it was asked once
    fresh "" 20 kitchen_humidity=45 kitchen_temperature=16 studio_temperature=16; from=$(mark)
    said_wish "The air is stale in here and it's cold" "I'd like it fresh and warm"; wait_s 120 ;;
  7) # a restart in the middle: stopped while airing is out, started again
    air_start yes 40; from=$(mark); air_words; wait_s 15
    echo "  restart"; KEEP_UNIT=1 bash "$OFFICE" stop > /dev/null
    PRANA_EFFECT=$([ "$AIR" = humidity ] && echo "sensor.fake_kitchen_humidity=78>58") PRANA_AFTER=40 bash "$OFFICE" start | tail -1
    wait_s 30; [ "$AIR" = freshness ] && say "The air is fresh now."
    wait_s 60 ;;
  8) # the wish withdrawn while airing is out
    air_start ""; from=$(mark); air_words; wait_s 10; say "Enough, leave it."; wait_s 60 ;;
  9) # no way in this home: the air too dry (nothing of hers makes it damper); the kitchen's damp reading put fair first
    fresh "" 20 kitchen_humidity=45; from=$(mark)
    # WORDING=natural (the person's "too dry": lifted as humidity high before nina-live 6623868) or plain
    if [ "${WORDING:-natural}" = natural ]; then say "The air is too dry in here; I'd like it more humid."
    else say "The air is too dry in here: the humidity is too low; I'd like it more humid."; fi
    wait_s 30 ;;
  10) # a failed restore: as 7, the kept part made unreadable between stop and start (UNREADABLE=json|atom)
    air_start "" 40; from=$(mark); air_words; wait_s 15
    echo "  stop, the kept part made unreadable (${UNREADABLE:-atom})"; KEEP_UNIT=1 bash "$OFFICE" stop > /dev/null
    if [ "${UNREADABLE:-atom}" = json ]; then
      sqlite3 "$(db)" "update events set data = '{not json' where seq = (select max(seq) from events where stream='world' and kind='kept')"
    else # it reads, and cannot be put back: an atom of a predicate her director does not have, under its own key
      sqlite3 "$(db)" "update events set data = json_set(data, '$.kept.\"no_such_pred(x)\"', 1) where seq = (select max(seq) from events where stream='world' and kind='kept')"
    fi
    bash "$OFFICE" start | tail -1; wait_s 60 ;;
  11) # a relative wish (step3-go-answers F): the kitchen damp, "less" (the unit's airing dries it to 58 %)
    fresh "sensor.fake_kitchen_humidity=78>58" 20 kitchen_humidity=78; from=$(mark)
    say "It's too humid in here, make it less."; wait_s 120 ;;
  12|22b) # a deed held while quiet is asked (do-not-disturb on), carried when the quiet is over (dnd off); the kitchen
      # dries whichever way is carried: the unit's airing (its effect) or the dehumidifier (dehumidify_to)
    fresh "sensor.fake_kitchen_humidity=78>58" 20 kitchen_humidity=78 dehumidify_to=58; panel_do dnd on; from=$(mark)
    damp; wait_s 60
    echo "  quiet over: dnd off"; panel_do dnd off; wait_s 120 ;;
  13) # a wish's question that lapses, declined only after it was seen: a presence sensor sees nobody; someone comes;
      # the lapse (core/confirm.go confirmOpen, 120 s: a constant, no config) runs from then
    fresh_radar "" 20 kitchen_humidity=78 dehumidify_to=58; panel_do presence '{"present":false}'; from=$(mark)
    damp; wait_s 150
    echo "  someone comes"; panel_do presence '{"present":true,"near":true,"in_reach":true,"distance":1.2}'; wait_s 180 ;;
  14) # "warmer" when it reads cold (rules-run-on step 5, finding 5: a wish across fair from the reading is the unit's
    # wish(temperature)): both thermometers at 16 °C, the kitchen's humidity fair
    fresh "" 20 kitchen_humidity=45 kitchen_temperature=16 studio_temperature=16; from=$(mark)
    said_wish "It's cold in here" "I'd like it warmer"; wait_s 120 ;;
  14f) # case 14 with the unit's fans running at the start: "warmer" when it reads cold (rules-run-on step 5, finding 5: a wish across fair from the reading is the unit's
    # wish(temperature)): both thermometers at 16 °C, the kitchen's humidity fair
    fresh "" 20 kitchen_humidity=45 kitchen_temperature=16 studio_temperature=16; fans_on; from=$(mark)
    said_wish "It's cold in here" "I'd like it warmer"; wait_s 120 ;;
  23) # a statement and a wish in one sentence joined by "and" (step 5, finding 6: one consider call per thing said);
      # the dehumidifier dries the kitchen to 58 % once on, so the wish can end satisfied
    fresh "" 20 kitchen_humidity=78 dehumidify_to=58; from=$(mark)
    say "It's damp in here and I'd like it drier."; wait_s 120 ;;
  # rules-run-on step 5 (s-2d98c0b9, steps/step5-cases.md, as decided in step5-answers.md); 22b is case 12's body
  7r) # a restart while the dehumidifier is out (after R12): the kept part put back, the deed not sent again
    fresh "" 20 kitchen_humidity=78 dehumidify_to=58; from=$(mark)
    damp; wait_s 20; say "Yes, do that."; wait_s 20
    echo "  restart"; KEEP_UNIT=1 bash "$OFFICE" stop > /dev/null; bash "$OFFICE" start | tail -1
    wait_s 90 ;;
  15) # "even warmer" when it reads warm (O1, same side): the person's own request on the device's card; no pursuit
    fresh "" 20 kitchen_humidity=45 kitchen_temperature=27 studio_temperature=27; from=$(mark)
    said_wish "It's warm in here" "I'd like it even warmer"; wait_s 60 ;;
  16) # "warmer" with no temperature reading (O1): the word's side, the person's "enough" its end
    fresh "" 20 kitchen_humidity=45 kitchen_temperature=unavailable studio_temperature=unavailable; from=$(mark)
    said_wish "It's cold in here" "I'd like it warmer"; wait_s 90; say "That's warm enough now."; wait_s 30 ;;
  16f) # case 16 with the unit's fans running at the start: "warmer" with no temperature reading (O1): the word's side, the person's "enough" its end
    fresh "" 20 kitchen_humidity=45 kitchen_temperature=unavailable studio_temperature=unavailable; fans_on; from=$(mark)
    said_wish "It's cold in here" "I'd like it warmer"; wait_s 90; say "That's warm enough now."; wait_s 30 ;;
  17) # "more light in the studio" (O2: no light sensor; the studio light off): switched on, asked whether it is right
    fresh "" 20 kitchen_humidity=45; from=$(mark)
    said_wish "It's too dark in the studio" "I'd like more light there"; wait_s 90; say "Yes, that's enough."; wait_s 30 ;;
  18) # "fresher" with two ventilation units in the kitchen (O3): "which one" offered, the answer carries it.
      # Prepared apart: FAKEPRANA_UNITS=2 at prepare and at run (scripts/harness/office.sh), its own OUT.
    [ "${FAKEPRANA_UNITS:-1}" = 2 ] || { echo "case 18: FAKEPRANA_UNITS=2, prepared so" >&2; exit 2; }
    fresh "" 20 kitchen_humidity=45; from=$(mark)
    said_wish "The air is stale in here" "I'd like it fresher"; wait_s 40
    say "Use the second kitchen ventilation."; wait_s 60 ;;
  19) # the heater that needs the fans (O5, A2): refused, so unreachable(heating); no round, no no_effect
    export PRANA_HEATER_NEEDS_FANS=1
    fresh "" 20 kitchen_humidity=45 kitchen_temperature=16 studio_temperature=16; from=$(mark)
    said_wish "It's cold in here" "I'd like it warmer"; wait_s 120 ;;
  20) # "quieter" with music playing (O10): her rules' ease way is lower music, on the music card
    fresh "" 20 kitchen_humidity=45; from=$(mark)
    say "Play some music, please."; wait_s 20
    said_wish "It's too loud in here" "I'd like it quieter"; wait_s 60 ;;
  21) # the model out of reach (O7): her tasks' model at a dead address. The verb route is carried with no model; the
      # dehumidifier's tool route held; the model back (a restart without it), carried, never twice
    OLLAMA_BASE_URL=http://127.0.0.1:9/v1 fresh "" 20 kitchen_humidity=78 dehumidify_to=58; from=$(mark)
    damp; wait_s 20; say "Yes, do that."; wait_s 40
    echo "  the model back: restart"; KEEP_UNIT=1 bash "$OFFICE" stop > /dev/null; bash "$OFFICE" start | tail -1
    wait_s 90 ;;
  22a) # quiet by narration off (O6): the person's own wish carried, its news held
    FRESH_SED='s|^  narration: "info"|  narration: "off"|' fresh "sensor.fake_kitchen_humidity=78>58" 20 kitchen_humidity=78
    from=$(mark); damp; wait_s 120 ;;
  24) # finding 7 re-measured: the statement, then "make it less" (the wish in her rules, not home_comfort QUERY); the
      # kitchen dries whichever way is carried (the unit's airing, or the dehumidifier: dehumidify_to)
    fresh "sensor.fake_kitchen_humidity=78>58" 20 kitchen_humidity=78 dehumidify_to=58; from=$(mark)
    say "It's too humid in here."; say "Make it less."; wait_s 120 ;;
  *) echo "case 1..24 (7r, 14f, 16f, 22a, 22b)" >&2; exit 2 ;;
  esac
  record "$n" "$from"
  bash "$OFFICE" stop > /dev/null
  if [ "$arm" = on ]; then # what her director kept: a start writes it (world kept); read, then stopped (after the record)
    bash "$OFFICE" start > /dev/null; sleep 12
    sqlite3 "$(db)" "select data from events where stream='world' and kind='kept' order by seq desc limit 1" > "$OUT/$arm/$n/kept.json"
    bash "$OFFICE" stop > /dev/null
    echo "  kept: $(jq -c '.kept | keys' "$OUT/$arm/$n/kept.json" 2>/dev/null | cut -c1-200)"
  fi
}

case $cmd in
prepare) prepare ;;
run) run_case "${3:?case 1..24 (7r, 14f, 16f, 22a, 22b)}" ;;
all) for n in 1 2 3 5 6 7 8 9 10; do echo "== case $n ($arm)"; run_case "$n"; done ;;
record) record "${3:?case}" "${4:-0}" ;;
*) echo "prepare|run|all|record" >&2; exit 2 ;;
esac
