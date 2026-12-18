# The voice lab: talking to Nina on an AVD, silently

Subject s-7c1691ef (voice-explore). A virtual microphone on the lab machine, TTS voices as the people who talk, and
her panel's events read back. It runs **on demand only, never in CI**. Nothing plays in the room.

Its first use is wake words: each change to one is measured on an AVD before any phone. The voice explorer (book
scenes, plugin sets) is built on top of it.

## The pieces

| file | what it does |
|---|---|
| `mic.sh up\|down\|status` | Two null sinks. `nina_lab_mic`: what is said goes there; its monitor is the AVD's microphone. `nina_lab_out`: the AVD's speaker. The machine's default sink and source are never changed. |
| `avd.sh AVD_NAME` | Starts an AVD with `PULSE_SOURCE=nina_lab_mic.monitor`, `PULSE_SINK=nina_lab_out` and `-allow-host-audio`. Only that emulator's audio is routed. The AVD needs `hw.audioInput=yes`. |
| `tts.py VOICE TEXT OUT.wav` | One phrase in one voice, 16 kHz mono. Voices: `kokoro:NAME`, `espeak:LANG+VARIANT`, `rhvoice:NAME`, `paradee:NAME`, `piper:any`. |
| `remote-mic.mjs PANEL CLIP.wav...` | Clips streamed into her panel's remote microphone (`/api/audio`, as her screen on another device), in real time. Her voice comes back over the same socket, so nothing plays anywhere. No AVD microphone needed. |
| `say.py --serial S "VOICE=TEXT"...` | Each phrase played into the mic, her events read back: one JSON line each (heard, woke, keyword, peak, rtf, her reply; `--events` for all). |
| `wake.py --serial S --persona P --name N ...` | A wake-word table: the name and its near words, per voice family: woke, peak median and highest. |

## Which microphone

`say.py` and `wake.py` send each clip through her panel's remote microphone (`NINA_VOICE_VIA=remote`, the default).
`NINA_VOICE_VIA=mic` plays it into `nina_lab_mic` instead, the AVD's own microphone. On an Android 16 AVD (emulator
36.1.9, 2026-12-18) that gave her only zeros (`mic_level` -120 dB), from the null sink, a remap source and the room's
real microphone alike, so the remote microphone is the lab's way in. `mic.sh` and `avd.sh` stay for an emulator where
the host microphone works.

## Setting up the voices

Each backend needs only its own packages. `say.py` and `wake.py` run `tts.py` with `NINA_VOICE_PY_<BACKEND>`, else
`NINA_VOICE_PY`, else their own Python.

- Kokoro: `pip install kokoro-onnx`, and `kokoro-v1.0.onnx` and `voices-v1.0.bin` (the kokoro-onnx v1.0 release) in
  `NINA_VOICE_MODELS`.
- espeak-ng and RHVoice: their packages (`espeak-ng`, `RHVoice-test` on the PATH).
- Paradee: its TTS service running (`$XDG_RUNTIME_DIR/paradee-tts.sock`).
- Piper: a piper-sample-generator v2.0.0 checkout in `NINA_VOICE_PSG` (torch), and `en_US-libritts_r-medium.pt` in
  `NINA_VOICE_MODELS`. Each call is a different blended speaker.

Clips are cached in `~/.cache/nina-lab-voice` (`NINA_VOICE_CACHE`).

## A run

```
lab/voice/mic.sh up
lab/voice/avd.sh MY_AVD     # emulator -list-avds; an emulator build of Nina Pocket on it
lab/voice/say.py --serial emulator-5554 "kokoro:am_echo=Nina, what time is it?"
lab/voice/wake.py --serial emulator-5554 --persona silas --name Silas --near Sheila Cilla "see less" \
    --others Nina Elio Juliette Solenne Teodor --n 10 --n-others 3 > silas.md
lab/voice/mic.sh down                                    # when no AVD uses it any more
```

The default voices of `wake.py` are those the v3 wake-word models were not trained on (each family's held-out
voices). A model measured with its own training voices would look better than it is.

## What it shows, and what it does not

- `oww_peak` is her detector's highest score over an utterance, and `rtf` the time it spent per second of audio. An
  `rtf` above 1 means the detector cannot keep up on that AVD, and its misses are not the model's.
- The wake word on an x86_64 AVD (Nina Pocket's emulator build with `ORT_SO`, a runtime without cpuinfo) runs under
  the ARM translation at `rtf` 0.9-4.7: its queue lags by seconds, and an utterance's peak is the silence before it
  (~0.0008, the model's score on zeros). There the lab tests the wake word's path, not its detection rates. Measure
  those with the same Go detector on the host: fsttm-live `cmd/oww-check` over the clips.
- An AVD's mic is clean audio: no room, no distance, no phone microphone. Use `--phone` for a phone's band.
  A model that fails here fails on a phone too. One that passes here still needs the phone check.
- Her voice goes to `nina_lab_out`. Record its monitor (`parecord --device=nina_lab_out.monitor`) to hear her.

## Safety

- Silent: only null sinks. Nothing to the speakers, nothing from the room's microphone (`avd.sh` routes the AVD to
  the virtual mic).
- No real people: TTS voices only, no user's voice. Reports in this repository hold TTS phrases only, no household
  data.
- Her actions are real on the AVD (timers, lists, messages). The explorer cleans up what it made, and nothing is sent
  outside the lab's own test group.
