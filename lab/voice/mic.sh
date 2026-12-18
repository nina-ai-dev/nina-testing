#!/usr/bin/env bash
# mic.sh up|down|status: the lab's virtual microphone on this machine (PulseAudio or PipeWire's pulse server).
#   nina_lab_mic       a null sink: what say.py plays goes here, and nowhere else (no speaker, no room)
#   nina_lab_mic.monitor   its monitor: the AVD's microphone (avd.sh starts the emulator with PULSE_SOURCE on it)
#   nina_lab_out       a second null sink: the AVD's speaker (her voice), so nothing she says plays in the room
# The machine's default sink and source are never changed (checked after each load, put back if a module moved them).
set -euo pipefail
sinks() { pactl list short sinks | awk '{print $2}'; }
up() {
  local ds dsrc
  ds=$(pactl get-default-sink); dsrc=$(pactl get-default-source)
  for s in nina_lab_mic nina_lab_out; do
    sinks | grep -qx "$s" || pactl load-module module-null-sink sink_name=$s rate=16000 channels=1 \
      sink_properties=device.description=$s >/dev/null
  done
  [ "$(pactl get-default-sink)" = "$ds" ] || pactl set-default-sink "$ds"
  [ "$(pactl get-default-source)" = "$dsrc" ] || pactl set-default-source "$dsrc"
  status
}
down() {
  pactl list short modules | awk '/module-null-sink/ && /sink_name=nina_lab_(mic|out)/ {print $1}' | while read -r m; do pactl unload-module "$m"; done
  status
}
status() {
  for s in nina_lab_mic nina_lab_out; do
    if sinks | grep -qx "$s"; then echo "$s: up (source $s.monitor)"; else echo "$s: down"; fi
  done
  echo "default sink: $(pactl get-default-sink)"; echo "default source: $(pactl get-default-source)"
}
case "${1:-status}" in up) up ;; down) down ;; status) status ;; *) echo "usage: mic.sh up|down|status" >&2; exit 2 ;; esac
