#!/usr/bin/env bash
# pocket-fakeweb.sh: a lab emulator's Nina Pocket pointed at this machine's fakeweb, and back (reports/RELEASE-EMULATOR-
# 2026-12-19.md, items 6 and 7). Her weather (services.weather.url, which her config's takes over the app's own place)
# and her radio's directory (music.directory: fakeweb names its station's stream at the address it is asked on) at
# http://10.0.2.2:PORT, the emulator's address for this machine's 127.0.0.1, where office.sh FAKEWEB=1 (or
# `go run ./scripts/harness/fakeweb -addr 127.0.0.1:PORT` in nina-live) serves an invented Met.no. A lab edit of the
# app's own files/nina/nina.yaml through run-as (the Pocket's emulator build is debuggable): the app lays its assets
# down again only at its next install. The original is kept beside it, in the app's folder (nina.yaml.lab-orig).
# Restarts the app. Lab AVDs only: never a phone (a serial not emulator-…).
#
#   scripts/pocket-fakeweb.sh on  emulator-5562 [18895]
#   scripts/pocket-fakeweb.sh off emulator-5562
set -euo pipefail
what=${1:?on or off}; serial=${2:?an emulator serial}; port=${3:-18895}
case $serial in emulator-*) ;; *) echo "$serial is not an emulator: never a phone" >&2; exit 1 ;; esac
app() { adb -s "$serial" exec-out run-as live.nina.pocket "$@"; }
# adb exec-out gives back no exit status: each check prints its answer, and each write is guarded on the device itself
cfg=files/nina/nina.yaml orig=files/nina/nina.yaml.lab-orig
restart() {
  adb -s "$serial" shell am force-stop live.nina.pocket
  adb -s "$serial" shell monkey -p live.nina.pocket -c android.intent.category.LAUNCHER 1 > /dev/null 2>&1
}
lab() { # the lines added to her config
  echo "services:   # LAB (scripts/pocket-fakeweb.sh): the host fakeweb; off puts the original back"
  echo "  weather: {lat: 45.0, lon: 21.0, name: the harness, url: \"http://10.0.2.2:$1/weatherapi/locationforecast/2.0/complete\", open_meteo: \"off\"}"
}
case $what in
on)
  app sh -c "test -s $orig || cp $cfg $orig" # the original once: a second "on" keeps the first's
  [ "$(app sh -c "test -s $orig && echo kept")" = kept ] || { echo "her config could not be kept aside" >&2; exit 1; }
  cur=$(app cat "$orig")
  [ "$(grep -c '^services:' <<< "$cur")" = 0 ] || { echo "her config has a services: section already: edit it by hand" >&2; exit 1; }
  [ "$(grep -c '^music:' <<< "$cur")" = 1 ] || { echo "her config has no one music: section: edit it by hand" >&2; exit 1; }
  [ "$(grep -c '^  directory:' <<< "$cur")" = 0 ] || { echo "her config names a radio directory already: edit it by hand" >&2; exit 1; }
  # her radio's directory inside her music: section, her weather in a services: section of its own
  b=$( { awk -v d="  directory: http://10.0.2.2:$port   # LAB (scripts/pocket-fakeweb.sh): the host fakeweb's Radio Browser" \
    '{ print } /^music:/ { print d }' <<< "$cur"; lab "$port"; } | base64 -w0)
  app sh -c "test -s $orig && echo $b | base64 -d > $cfg"
  [ "$(app sh -c "grep -c '10.0.2.2:$port' $cfg")" = 2 ] || { echo "her config was not changed as meant: off puts it back" >&2; exit 1; }
  restart; echo "her weather and radio directory at http://10.0.2.2:$port (fakeweb); the original kept as $orig" ;;
off)
  [ "$(app sh -c "test -s $orig && echo kept")" = kept ] || { echo "no $orig: nothing to put back" >&2; exit 1; }
  app sh -c "test -s $orig && cat $orig > $cfg && rm $orig"
  restart; echo "her own config back" ;;
*) echo "on or off" >&2; exit 1 ;;
esac
