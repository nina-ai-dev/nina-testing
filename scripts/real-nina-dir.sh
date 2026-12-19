#!/usr/bin/env bash
# real-nina-dir.sh OUT [UNIT] [CONFIG]: a RELEASE_DIR for a real Nina that is no office.sh harness (Pascal's house:
# a systemd --user service, her log in the journal, her config and workspace where her deployment keeps them).
# The release suite reads a harness's shape (release.mjs): DIR/.local/share/nina/{nina.db,…}, DIR/nina.log,
# DIR/nina.pid, DIR/nina/nina.yaml, and writes her surprises to DIR/.local/share/nina/metis/surprises. OUT gets:
#   .local/share/nina/*   links to her data folder's entries; metis -> her config's workspace (where her surprises are)
#   nina/nina.yaml        a link to her config
#   nina.log, nina.pid    kept by a follower (her journal since her service started, her service's MainPID) until OUT/stop exists
#                         or this script's follower is killed (its pid: OUT/follower.pid)
# No sources.txt: no invented desk here (release.mjs DESK false). Read-only towards her except what the cases write.
set -euo pipefail
OUT=${1:?OUT}; UNIT=${2:-nina}; CONF=${3:-$(systemctl --user show -p ExecStart --value "$UNIT" | grep -oE -- '-config [^ ;]+' | cut -d' ' -f2)}
DATA=${NINA_DATA:-$HOME/.local/share/nina}
[ -f "$CONF" ] || { echo "no config: $CONF" >&2; exit 1; }
WS=$(sed -nE 's/^workspace:[[:space:]]*([^#[:space:]]+).*/\1/p' "$CONF"); WS=${WS/#\~/$HOME}
mkdir -p "$OUT/.local/share/nina" "$OUT/nina"
for e in "$DATA"/* "$DATA"/.[!.]*; do [ -e "$e" ] && ln -sfn "$e" "$OUT/.local/share/nina/$(basename "$e")"; done
if [ -n "$WS" ]; then rm -f "$OUT/.local/share/nina/metis"; ln -sfn "$WS" "$OUT/.local/share/nina/metis"; fi
ln -sfn "$CONF" "$OUT/nina/nina.yaml"
rm -f "$OUT/stop"; : > "$OUT/nina.log"
(
  # since her service's start (a plugin readied before now is in it: release.mjs ready()), then followed
  journalctl --user -u "$UNIT" -f -o cat --since "@$(( $(systemctl --user show -p ActiveEnterTimestampMonotonic --value "$UNIT") > 0 ? $(date -d "$(systemctl --user show -p ActiveEnterTimestamp --value "$UNIT")" +%s) : $(date +%s) ))" >> "$OUT/nina.log" 2>/dev/null & J=$!
  trap 'kill $J 2>/dev/null' EXIT
  while [ ! -e "$OUT/stop" ]; do
    p=$(systemctl --user show -p MainPID --value "$UNIT"); [ "$p" != 0 ] && echo "$p" > "$OUT/nina.pid.new" && mv "$OUT/nina.pid.new" "$OUT/nina.pid"
    sleep 1
  done
) >/dev/null 2>&1 &
echo $! > "$OUT/follower.pid"
echo "RELEASE_DIR=$OUT (config $CONF, workspace ${WS:-none}); stop: touch $OUT/stop"
