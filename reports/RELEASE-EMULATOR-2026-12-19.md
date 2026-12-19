# The release suite on an emulator, and the T2/P1-P3 rechecks (claudia, 2026-12-19)

nina-controller's three items after the baseline (BASELINE-2026-12-19-lifecycle.md): (1) the release suite's screens
on an emulator's forwarded panel, (2) T2 reproduced, (3) P1-P3's "installed, never started" rechecked. Test coverage
only: no product fix.

## (1) tests/release on an emulator

How: `RELEASE_ADB=emulator-NNNN` (new, release.mjs), its panel forwarded (`adb -s emulator-NNNN forward tcp:PORT
tcp:8770`, `RELEASE_PANEL=http://127.0.0.1:PORT`), `RELEASE_THROWAWAY=1` (a lab AVD). Her event log is read from the
app's own folder (run-as, the Pocket's emulator build is debuggable): a fresh copy of nina.db and its WAL for each read,
so `voiceTurn`, `typedTask`, `logSeq` and the specs' own reads work on a phone as on a harness. Her workspace's files
are written and removed through the app (`herWrite`, `herRemove`).

```
adb -s emulator-5562 forward tcp:18970 tcp:8770
RELEASE_ADB=emulator-5562 RELEASE_PANEL=http://127.0.0.1:18970 RELEASE_THROWAWAY=1 VOICE_TURNS=1 \
  npx playwright test --project release tests/release/{screen,screens,cards,agenda,choice,search}.spec.mjs
```

Run on emulator-5562 (Pixel_7_Nina_API_36_dup_kids.aca55a, Nina Pocket 172 emulator build, signed in, its own keys):
**51 tests: 5 pass, 14 fail, 32 skip.** Skips are what a phone cannot do, each with its reason; none counted as a pass.

| spec | tests | result | why |
|---|---|---|---|
| screens.spec (each tab and card drawn; each plugin's settings card) | 2 | **pass** | |
| cards.spec surprises: her panel serves her surprises folder | 1 | **pass** | |
| cards.spec surprises: a record listed, Tell me about them, a tap marks it seen | 1 | **pass** | (after the test fix below) |
| cards.spec activity: her recent deeds drawn | 1 | **pass** | |
| cards.spec weather, radio | 2 | skip | a phone asks the real web; fakeweb is a harness's |
| cards.spec photos: Add photos | 1 | skip | no Add photos on her release pages (as on a harness) |
| screen.spec S1-S4 (weather, photos, videos, the stage's buttons) x phone, tablet upright, landscape | 12 | **FAIL** | **her voice did not start**: "The Gemini API free tier is not available for this project" (this AVD's key's project has no billing). Every typed turn went unanswered, and her screen said nothing of it |
| search.spec T2, both cases | 2 | **FAIL** | the same: her voice did not start |
| agenda.spec S5-S8 x phone, landscape | 24 | skip | a phone's desk is the person's real Google account: every case loads an invented world on the desk (office.sh DESK=fake) first, then changes and judges it |
| choice.spec R9 | 5 | skip | the same: an invented desk |

Triage candidates from (1):
- **E1**: her voice cannot start (the key's project unbilled) and **a typed turn gets no answer at all**: no reply, no
  note, nothing on her screen (her log: typed, wake, voice_warm_failed, then nothing). A tester with such a key sees a
  dead chat box. On the release's own Nina, a key check at setup or a sentence on her screen would say why.
- To run S1-S4 on an emulator: a key whose project has billing (a person's to give), or emulator-5580's (nina-controller's
  AVD, whose voice works).
- The agenda and choice suites need an invented desk on the phone to run there at all (no such stand-in in the Pocket).

Test faults found and fixed by running there (they would have failed on a harness too):
- cards.spec surprises: expected a status pill her redesigned Surprises page (kiosk, 2026-12-19) no longer draws; now
  judged by the row, Tell me about them, and a tap's surprises_seen. Its record had a fixed id: once tapped seen, never
  listed again; now its own id each run, its .seen mark removed after.

## (2) T2: her web search (tests/release/search.spec.mjs)

| her config's search | her search plugin | a web question gets |
|---|---|---|
| enabled: false (office.sh writes it: the harness the baseline ran on) | either | no web_search at all. Her task took another tool: the local model, the desk's google_search (a Google Workspace search, not the web), refused "no world on the desk (POST /ui/world)": that is the baseline's "The connected tool reported a failure". The cloud model answered from memory with no call |
| enabled, no grounding models (packaging/deb: a desktop) | not installed | web_search offered, and it fails every time: "the web search failed: " with no errors (no backend to ask) |
| enabled | installed | **done**, from her plugin (her search log: searched, backend plugin) |
| enabled with grounding (the Pocket: gemini-3.8-flash) | not installed | Gemini's grounding: as that model answers (today: 503s and timeouts on gemini-3.8-flash, seen on the harness's tasks) |

The phone's "web_search fallback errored after T1's refusal" (5580) fits the last row: search was uninstalled at that
point of the lifecycle run, so her web_search went to Gemini's grounding. Not re-run on 5562: its voice does not start
(E1).

Triage candidates from (2):
- **T2a**: with search on and no search plugin (a desktop whose person uninstalled it), web_search is still offered
  and fails every time. Recorded as a known failure (test.fail on a harness target).
- **T2b**: office.sh's harness has search off, unlike every install: the baseline's T2 on the harness came from that,
  plus a desk with no world loaded. search.spec skips on such a harness, saying why.
- Seen in passing: a task tool event's args are logged as null although the call had them (5077's turn has
  {"query": …}; 5081's tool event args null).

## (3) P1-P3 "feeds/kitchen/travel: installed, never started, and her store does not say why"

**The test, not her.** On a harness of nina-live main (office.sh STORE=1, house): her log had each one "ready" a second
after its install; it was stopped only by the test's own uninstall 15 s later. Fixed in nina-testing e2a7e32:
- it read settings.plugins, which lists her config's plugins only; a plugin her store installed is in market.installed;
- it did not settle after an install (she ends herself and starts again; her store says "ready" before that restart);
- P3 pressed a Test only for a card with test set, which no card sets now: it pressed none;
- its BROKEN pattern took her healthy "no tools of its own" for broken.

After: P1, P3 pass (137 s): 14 plugins installed, Tested ("is working") and uninstalled; CONTROL nina-android refused
(needs android).

Triage candidate from (3):
- **P3a (low)**: her store says "ready" for a plugin while she is about to end herself and start it again; a Test
  pressed then says "it is starting".

## (5) Harness parity for search (nina-live 623b38d)

office.sh now writes `search: {enabled: true}`, as packaging/deb does. With STORE=1 FAKEWEB=1 the exported marketplace's
search is the harness's stand-in, scripts/harness/fakesearch: nina_web_search answered by fakeweb's new /search
(SearXNG's JSON, three invented results naming the query, logged with its q). Her store installs and uninstalls it as a
person would the real one. On a harness of it, search.spec: installed, a typed web question's web_search done (her
search log: backend plugin, sources *.invented.test; fakeweb's log "/search what is a heat pump"); CONTROL uninstalled:
web_search fails, T2a, still the expected failure. search.spec no longer skips on such a harness.

Seen in passing: on the harness, a voice turn whose web_search was done ended with no reply (no_reply, then
reply_done with nothing said) within 90 s; the call is what search.spec judges, the missing reply is not.

## (6) The emulator's weather and radio against this machine's fakeweb

**Weather: possible with no app code.** Her config's services.weather takes over the app's own place
(nina-live app/services.go), and the app lays its config (files/nina/nina.yaml) down again only at its next install
(nina-pocket MainActivity.installAssets: by the package's lastUpdateTime). So a lab edit through run-as points her
weather at http://10.0.2.2:PORT, the emulator's address for this machine's 127.0.0.1, where fakeweb serves Met.no:

```
scripts/pocket-fakeweb.sh on  emulator-5562 18995   # her original kept in the app's folder (nina.yaml.lab-orig); restarts her
RELEASE_ADB=emulator-5562 RELEASE_PANEL=… RELEASE_THROWAWAY=1 FAKEWEB_PORT=18995 npx playwright test --project release tests/release/cards.spec.mjs
scripts/pocket-fakeweb.sh off emulator-5562          # her own config back, byte for byte
```

cards.spec's weather case runs on a phone whose config names fakeweb at 10.0.2.2 (else it skips, saying so). On 5562:
on, the weather case passed (fakeweb asked for the forecast); off, it skipped again; her config back identical. The
script refuses a serial that is not an emulator, and an "off" with no original kept.

**Radio:** done in (7), below.

## (7) Radio on an emulator (nina-live dd72056)

fakeweb names its station's stream at the address it was asked on (the request's Host: 10.0.2.2:PORT for a phone; its
listen address when none is given; TestTheStationsStreamIsNamedWhereItWasAsked, CONTROL no Host). pocket-fakeweb.sh
also puts `directory: http://10.0.2.2:PORT` inside her music: section (refused if her config has no single music:
section, or names a directory already); off puts the original back byte for byte. cards.spec's radio case runs on a
phone whose config names that directory, else skips saying so. On emulator-5562: Find played Invented FM from
fakeweb's /invented.wav, every button judged by her answers, passed twice in a row (media volume 0, silent); off, it
skipped again. On the harness: unchanged (5 pass, 1 skip).

Two test fixes on the way: the radio case judges its own actions (music_search, music, music_fav); what else the page
asked meanwhile is an annotation. And a favourite left by a run that failed before its cleanup is taken out first.

Triage note: on a phone the music page asks `plugin_call host /ui/state` and gets "plugin host is not running": a
desktop plugin the phone has not.

## (8) "What surprised you?" told in her own words (tests/release/surprises.spec.mjs)

The regression case for nina-live 421f13f (with 6499b0e, 6fe6a5e). Two invented surprises go in her workspace: a
conversation's, its belief worded "the user wanted the kettle boiling" as the Pixel's was, and a home one. A third is
dismissed with surprises_seen, as a tap on her page. She is asked by a typed turn in a conversation of its own. Her
explanation, narrator_start, narrator_said and the turn's words are read from her log. FAIL on her workings' words
(queue, open, taken, ruled, status, loop, interaction loop, workspace, runtime, the user, and the record's "Told:"). Both
are expected to be told (kettle, lamp|light). CONTROL: the dismissed one is not told; with all dismissed, the explanation
is exactly "Nothing has surprised me lately." When her explanation's model fails (her fallback line) the case skips,
naming each model's error. The matcher fails on the Pixel's three sentences and passes today's answers.

On a harness at nina-live e7bf9b8: both pass. She said "The invented hallway lamp did not answer. Before that, I was
told the kettle was unplugged, when I had thought you wanted it boiling."

**A finding on the way, fixed (nina-controller's go):** her voice deadlocked at its first local playback. fsttm-live
3a8b85c made localOut.start re-lock the speaker's mutex, which Speaker.Write already holds. Her narrator's first chunk
hung her engine's loop for good, and every later typed turn hung in Engine.Do (found from a SIGQUIT goroutine dump). This
hits every target with aplay/pacat; the Pocket's remote sink is not affected. Fixed in fsttm-live 8fb0053 (the device
read under the caller's lock; TestALocalSpeakersFirstChunkStartsItsPlayerAndReturns fails with the re-lock put back),
and pinned in nina-live e7bf9b8. voiceTurn now says "her voice is stuck" when her panel does not take a typed turn
within 20 s, instead of waiting out the test's timeout.
