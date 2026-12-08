#!/usr/bin/env bash
# make-audio.sh: the voice tests' recordings (audio/), made here from text: RHVoice's English voices (slt, bdl) and sox.
# Invented phrases only; each 16 kHz mono s16le WAV with half a second of quiet before and a second after (her wake
# word and her endpointer need the quiet around the words). Run again to remake them all.
#
#   audio/wake/       her name: should wake her
#   audio/speech/     her name, a pause, a request: should wake her and be heard
#   audio/negative/   not for her: should not wake her
set -euo pipefail
cd "$(dirname "$0")/../audio"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
say() { # say VOICE OUT TEXT [noise dB]
  local v=$1 out=$2 text=$3 noise=${4:-}
  mkdir -p "$(dirname "$out")"
  printf '%s' "$text" | RHVoice-test -p "$v" -o "$tmp/raw.wav" >/dev/null 2>&1
  sox "$tmp/raw.wav" -r 16000 -c 1 -b 16 "$tmp/s.wav" pad 0.5 1.0 norm -3
  if [ -n "$noise" ]; then
    local d; d=$(soxi -D "$tmp/s.wav")
    sox -n -r 16000 -c 1 -b 16 "$tmp/n.wav" synth "$d" pinknoise vol "$noise" dB
    sox -m "$tmp/s.wav" "$tmp/n.wav" -b 16 "$out" norm -3
  else
    cp "$tmp/s.wav" "$out"
  fi
  echo "$out: $(soxi -D "$out") s"
}
say slt wake/hey-nina-slt.wav "Hey Nina."
say bdl wake/hey-nina-bdl.wav "Hey Nina."
say slt wake/nina-slt.wav "Nina."
say slt speech/hey-nina-what-time-slt.wav "Hey Nina. ... What time is it?"
say bdl speech/hey-nina-what-time-bdl.wav "Hey Nina. ... What time is it?"
say slt speech/hey-nina-what-time-noisy.wav "Hey Nina. ... What time is it?" -24
say slt negative/ventilation-slt.wav "Turn on the lab ventilation, please."
say bdl negative/meeting-bdl.wav "The meeting moved to Thursday afternoon."
mkdir -p negative
sox -n -r 16000 -c 1 -b 16 negative/silence.wav trim 0 3 && echo "negative/silence.wav: 3 s"
sox -n -r 16000 -c 1 -b 16 negative/pink-noise.wav synth 3 pinknoise vol -20 dB && echo "negative/pink-noise.wav: 3 s"
