# nina-testing

Nina's browser tests: her screens (nina-kiosk's `ha-ui/www/nina`, acasa until 2026-12-10: `shell.html`, `side.html`, her cards) and her plugins'
cards, driven by [Playwright](https://playwright.dev) in Chromium. They are the check run at every step of the
refactor of her screens (plugins give the content, her page the layout and styling).

**Cases to test go through [QUEUE.md](QUEUE.md)**: how to send one, where each kind of check belongs, how to add a
test and how to run them on a host and on Android.

```sh
npm install && npx playwright install chromium
npm test                  # fake + voice: her screens against a fake panel (~20 s)
npm run test:ui           # the same, watched and stepped through (Playwright's UI mode)
npm run test:unit         # nina-kiosk's own unit tests (ha-ui/test, node --test)
npm run test:live         # a running Nina's screen, read only (NINA_PANEL, default http://127.0.0.1:8770)
NINA_VOICE=1 npm run test:live -- voice   # her ears, live, on the isolated voice harness (see below)
npm run fake              # a fake panel to look at in a browser: http://127.0.0.1:8790/nina/shell.html
npm run inventory         # what her screens show (top bar, tabs, each page's cards); add a panel's URL for a real one
npm run release-check     # by hand on Pascal, never CI: the above, then a throwaway Nina of the release (office.sh,
                          # tasks on a local model) driven through her interface (scripts/release-check.sh)
```

## What is tested where

| project | against | what |
|---|---|---|
| `fake` | `fake/panel.mjs`, `fixtures/state.json` | her screen whole (`shell`), her top bar's buttons and what each does (`topbar`), her status line in each state (`status`), her conversation (`chat`), her side page's tabs and every page's cards drawn, each plugin's settings card present with its plugin and gone without it, a tool bringing its page up and home again (`side`), how her pages look (`look`, screenshots) |
| `voice` | the fake panel, a recording as the microphone | a remote screen's microphone: 20 ms frames of 16 kHz s16le over `/api/audio`, the recording's sound (compared with a control), silence as silence, mic off; her voice played and cut, waiting its turn (`hold`, `floor`). Runs after `fake`, alone: a busy machine drops the fake microphone's sound |
| `android` | the real Nina Pocket on an Android emulator | her screen in the app itself, through its WebView: the phone project's checks against the app's own bridge and panel. By hand (`npm run test:android`), not in `npm test` |
| `device` | Nina Pocket as installed (a release build too) on the emulator, or on a tablet named by `NINA_TABLET` | the full set of plugins the device may have, installed, current and running; one it cannot run refused; at rest her processor and her memory within bounds (`tests/device/`). By hand (`npm run test:device`), not in `npm test` |
| `release`, `release-contract` | a throwaway Nina of the release (`RELEASE_PANEL`, `RELEASE_THROWAWAY=1`; never port 8770): `npm run release-check` starts one from nina-live's office harness with her tasks on Ollama | her tabs and every card on them drawn on her real panel, her plugins' settings cards; then (last, it changes her) every action her screens send is one her panel knows |
| `live` | a running Nina | `smoke`: her screen whole against her real panel and plugins, read only. `settings`: her plugins' Tests and her models (nothing she keeps changed). `voice` (only with `NINA_VOICE=1`): the recordings said to her through a remote screen, her wake word and her ears judged from her own events |

**The fake panel** (`fake/panel.mjs`) serves her real files (`/nina/` from nina-kiosk, `/plugins/<name>/` from each
plugin's checkout beside this one (`../nina-ha-plugin/web`: the version under test), else this machine's installed copy,
`/personas/`) and answers her panel's API (`/api/state`, `/api/conversation`,
`/api/recent`, `/api/events` SSE, `/api/do`, `/api/prefs`, `/api/screen`, the `/api/audio` WebSocket) from the state
the test holds. A test sets the state (`panel.state`), sends her events (`panel.emit`, `panel.status`), reads what her
screens asked of her (`panel.did("prefs")`), and for the voice: `panel.audio.last` (what came up), `panel.audio.speak`
and `panel.audio.tell` (what goes down). Pages reach nothing but the panel: every other address is refused and listed.
Where the files are: `NINA_WWW`, `NINA_PLUGINS_WEB`, `NINA_PERSONAS_WEB` (`fake/paths.mjs`; defaults: a nina-kiosk checkout
beside this one, each plugin's checkout beside it, this machine's Nina). A test of a plugin whose web folder is in none
of them skips and says why. `nina.connected()` waits until her screens' stream is open and their first reads of her
panel are answered, so a status the test sends after it is the newest they have (`slowState`: a busy machine's).

**The fixture** (`fixtures/state.json`) is a real panel's state with everything of the house replaced by invented
values: `node scripts/capture-state.mjs [PANEL] > fixtures/state.json`. Read it before committing: this repository is
public.

**The recordings** (`audio/`) are made here from text, invented phrases only: `scripts/make-audio.sh` (RHVoice's slt and
bdl voices, sox): `wake/` her name, `speech/` her name, a pause and a request (one with pink noise), `negative/` words not
for her, silence, noise. Chromium plays one as its microphone (`--use-file-for-fake-audio-capture`): the page's own
`getUserMedia`, her AudioWorklet and her socket run as on a phone. In a test: `test.use(mic("speech/…wav"))`.

**Live voice** runs on an isolated Nina, never the house's unless named (`NINA_VOICE_PANEL`; default
`http://127.0.0.1:18872`): nina-live's office harness with her wake word as a house's, no microphone, no sound of hers:

```sh
cd nina-live && DIR=~/nina-harness/voice PANEL_PORT=18872 MPD_PORT=6612 WAKE=local \
  METIS_LANG_DIR=… scripts/harness/office.sh prepare && DIR=~/nina-harness/voice PANEL_PORT=18872 MPD_PORT=6612 scripts/harness/office.sh start
```

It wakes her for real: a remote screen's voice is switched on first (her replies go to that screen, never the
room's speakers), then its microphone (the recording plays); her events say whether her wake word took her name and
what her ears heard. After each: the microphone off, her reply let finish, her asleep, the voice off. It is skipped
while she is awake, and when no Nina answers there. Every test browser runs muted (`--mute-audio`): nothing a test
plays reaches this machine's speakers. Pascal, 2026-12-08: the three requests woke her ~1 s into the recording and were heard as
"Hey Nina, what time is it?"; the two negatives did not wake her.

**Her pages' scrolling** (`tests/pages.spec.mjs`, both layouts): three kinds of page. Home: the page scrolls, no
card does (every part of its cards that could scroll is given 1500 px more, and none does). A page of one card (music,
agenda, weather, communication): the card fills the page to its bottom, the page never scrolls, the card's content
scrolls with her thin scrollbar (2000 px more), again after the window changes. Settings and surprises: the page
scrolls through its cards. On every page her top bar stays put (the window never scrolls, her page does under it);
Home's clock and date scroll with its cards. The settings card-by-card screenshots use a 1400 px tall window,
each card whole in view.

**Her screen on the phone** (`tests/phone/`, the `phone` project): Nina Pocket shows her same screens (the APK
carries nina-kiosk's `ha-ui/www/nina`), opened as nina-live `mobile/persona.go` opens them (`remote&fps=20,8&lite&scale=0.7`),
at the Pixel 7's size and touch. The app's bridge (`window.NinaApp`, nina-pocket `MainActivity.NinaApp`) is faked in
every frame with one state (mic, voice, radio) and a list of the calls her pages made (`nina.app.calls()`); the
phone's plugins are Google's and the app's own (`nina-android`, its card from a nina-pocket checkout: `NINA_POCKET`).
They hold what the phone does differently (her mic and voice, the turn, the gear, the radio, her settings) while those
branches move into one device layer (nina-live `docs/design/one-screen.md`).

**Her screen in the real app** (`tests/android/`, the `android` project, `npm run test:android`): the same checks
against Nina Pocket itself on an Android emulator: the app's own `window.NinaApp` (its methods, the switches it holds),
her mic and voice switched through it and back, the turn turning the emulator's screen and back, the gear to her
settings (Google's card, the app's own, no host's plugins, Home Assistant never asked), her status in one word, every on
or off on her settings her one switch (the app's own card's too, since one-screen.md B), Home Assistant's Test when the
person has set it up in the app. Every check leaves the app as it found it.
- The app: nina-pocket `EMULATOR=1 ./build.sh arm64` (`out/nina-pocket-arm64-emulator.apk`). Android Studio's emulator
  on an x86_64 machine runs arm64 apps through its ARM translation, and only this build gets through it (no processor
  features read from the host, no wake word; nina-pocket `build.sh`). Install it, open it, and set it up (her Google
  sign-in) by hand.
- The emulator: Android Studio's (`Pixel_7_Nina` here: Pixel 7, Android 16, Google Play). `ANDROID_SERIAL` picks one
  (`emulator-NNNN` only); without it, the only emulator running. The tests never address anything but an emulator.
- How: the app's WebView DevTools socket forwarded by adb (`webview_devtools_remote_<pid>`), one page driven over the
  DevTools protocol (`tests/android/app.mjs`). Playwright's `connectOverCDP` needs browser features a WebView lacks, and
  its `_android` mode reads every device adb sees (phones on USB too).

**Screenshots** (`tests/look.spec.mjs-snapshots/`) are this machine's (its fonts): another machine makes its own
(`npx playwright test look --update-snapshots`). The clock is fixed, `Math.random` seeded (her backgrounds, her blinks),
SVG animations held at their start. A change of look on purpose: update them, look at the new images, commit them.

## Known, at the start (2026-12-08)

- acasa's unit tests: 6 of 37 failed on main (stale tests, not her screens); fixed by nina-controller in
  nina-ha-integration 6401f8e: 37 of 37 pass.
- The gear on a desktop opens her Settings beside her once her side page is ready; tapped before that (the first
  second), it opens them over the whole screen.

### Her look, card by card

- `tests/ui.spec.mjs`: the generic rules, every card of every page, wide (1280) and narrow (450): each wears her one
  sheet first; each in her frame keeps its head and scrolls its content (thin) when its slot limits its height; none cuts
  its content. `NOT_YET` (off her sheet) and `NOT_FRAMED` (not in her frame) only shrink.
- `tests/guest.spec.mjs`: her tools' cards over her face and their glyphs, one rule for every tool.
- Screenshots tolerate 0.1% of pixels (a moved checkbox fails them).
- `node scripts/style-diff.mjs BEFORE_WWW AFTER_WWW [page ...]`: every element's computed style on her pages between two
  copies of her www: a refactor's changes where screenshots do not look (a card drawn small, a hover, a font).
