#!/usr/bin/env bash
# avd.sh AVD_NAME [emulator args...]: start an AVD whose microphone is the lab's virtual mic (mic.sh) and whose speaker
# is a null sink: what say.py plays reaches her, and nothing she says plays in the room. Only this emulator's audio is
# routed (PULSE_SOURCE, PULSE_SINK for its own process); other AVDs and the machine's defaults are left as they are.
# The AVD needs hw.audioInput=yes in its config.ini; the emulator refuses the host's audio unless -allow-host-audio.
#   lab/voice/avd.sh MY_AVD        (emulator -list-avds: the names)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
avd=${1:?usage: avd.sh AVD_NAME [emulator args...]}; shift
emu=${ANDROID_HOME:-$HOME/Android/Sdk}/emulator/emulator
"$emu" -list-avds | grep -qx "$avd" || { echo "no AVD $avd (emulator -list-avds)" >&2; exit 1; }
"$here/mic.sh" up >/dev/null
log=${TMPDIR:-/tmp}/nina-lab-avd-$avd.log
PULSE_SOURCE=nina_lab_mic.monitor PULSE_SINK=nina_lab_out nohup "$emu" -avd "$avd" -no-snapshot-load -feature -Vulkan \
  -allow-host-audio "$@" >"$log" 2>&1 &
echo "started $avd (pid $!), its log $log; its microphone nina_lab_mic.monitor, its speaker nina_lab_out"
