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
