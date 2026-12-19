# Plugin baseline, 2026-12-19 (scripts/lifecycle.mjs, nina-controller)

Each plugin tested once (the user: "It's the same code. It makes no sense to test it twice. We need coverage."):
the phone plugins on emulator-5580 (Pocket 172 emulator build, signed in, her keys), the computer plugins on the
harness 18880 (nina-live main, nina-narratives d20ff6f, office.sh TASKS=local DESK=fake TRAVEL=fake TYPED=1 STORE=1
FAKEHA=1 FAKEPRANA=1 FAKEWEB=1, house premises). Q5 files: plugins/sunny/ (claudia: the phone seven; revisor: the
computer seven). Full tables: lifecycle-emulator-5580-2026-12-19T09-16-32.md, lifecycle-18880-2026-12-19T09-12-15.md.

| plugin | target | Q1 install | Q2 settings | Q3 Test | Q4 restart | Q5 one call | Q6 uninstall |
|---|---|---|---|---|---|---|---|
| nina-android | 5580 | pass | n/a | pass | n/a | pass (map opened; a permission screen in front) | pass |
| google-services | 5580 | pass | pass | pass (says "no tools of its own") | pass | pass (calendar read) | pass |
| communication | 5580 | pass | n/a | pass | pass | **FAIL** T1 | pass |
| search | 5580 | pass | n/a | pass (says "no tools of its own") | pass | pass (web_search) | pass |
| travel | 5580 | pass | n/a | pass | pass | **FAIL** T1 | pass |
| feeds | 5580 | pass | pass | pass | pass | pass (news) | pass |
| personas (persona-elio) | 5580 | pass | n/a | pass | n/a | pass | pass |
| home-assistant | 18880 | pass | pass | pass | pass | pass (light.hallway on, on fakeha) | pass |
| host | 18880 | pass | n/a | pass | pass | **FAIL** T1 | pass |
| tuya | 18880 | pass | n/a | pass | pass | **FAIL** T1 | pass |
| prana | 18880 | pass | pass | pass | pass | **FAIL** T3 | pass |
| office-worker | 18880 | pass | n/a | pass | n/a | FAIL, expected (T4) | pass |
| household | 18880 | pass | n/a | pass | n/a | pass | pass |
| kitchen | 18880 | pass | pass | pass | pass | **FAIL** T1 | pass |

Lifecycle (Q1-Q4, Q6): 14 of 14 plugins pass. Q5 (one sunny-day call): 7 pass, 7 fail, and 5 of those 7 are one cause.

## Triage (ranked by: a tester hits it in the first minutes)

- **T1 (critical)**: a question that needs a plugin's tool never reaches it. Her voice hands it to her tasks as
  act=question (home_escalate), and the hand-off is refused: "Not done: nobody asked for it. The person asked about
  it. Answer them in words; change nothing." Then she asks to clarify or says she can't. Hit: travel ("next train"),
  communication ("my WhatsApp contacts"), host ("how warm is this machine"), tuya ("what Tuya devices"), kitchen
  ("what's in the pantry"); on the harness also feeds ("news today"). A request (act=request) goes through.
- **T2**: web search fails on the way: on the harness her task's google_search "The connected tool reported a
  failure" (twice), and on 5580 the voice's web_search fallback errored after T1's refusal, though search's own Q5
  passed there. To reproduce before ranking.
- **T3 (test or design)**: prana "boost" on a stopped unit is refused with an offer to start it first. Either the
  sunny-day call should be "turn the ventilation on", or a boost should start the unit itself.
- **T4 (expected)**: office-worker and household come from premises binding, which the user decided to cut
  (methodology/PREMISES-AND-ROLES.md, "One Nina, many skills"). Not fixed separately.
- **T5 (low)**: Test says "offers her tasks no tools of its own" for google-services and search, which work; a
  tester reads it as broken.
- **T6 (low)**: nina-android: after opening the map, a permission screen (com.google.android.permissioncontroller)
  is in front.
- **T7 (low, flaky)**: communication's uninstall stuck once in 3 runs on claudia's emulator (still listed installed).

## Rerun, 2026-12-19 afternoon (scripts/baseline.sh, today's mains; Pocket 174 on emulator-5580)

One command each half: reports/baseline-2026-12-19T11-25-32.md (computer), baseline-2026-12-19T11-28-59.md (phone,
plugins), screens-emulator-5580-2026-12-19T11-37-40.txt (phone, her screens: 9 pass, 11 FAIL, 32 skipped).

Plugins: lifecycle 14/14; one sunny-day call 8/14 (was 7/14: prana now passes, T3 closed by the user's design, nina-ha
80aab8b + metis-runtime 3cc55f6).

Changes to the triage (claudia's findings folded in):
- **T1 (critical) stands**: host, tuya, kitchen, communication, travel: home_escalate "Not done: nobody asked for it".
  office-worker: delegate accepted, no note back in 120 s (the personality redesign is moving it: T4).
- **T2 explained**: the harness had search off (claudia, nina-live 623b38d: fakesearch). T2a known: search on with no
  search plugin is a web_search that fails. On the phone the CONTROL failed on a **429 quota** of gemini-3.8-flash
  (environment: the lab key's quota), not on the code.
- **T3 closed** (above). **T4** moving (revisor's skills-not-roles: role no longer read).
- **T8 (critical, new)**: "What surprised you?" on the phone (174, which carries 421f13f) still says her workings:
  "Three surprises are waiting for the loop, none are taken, and nothing has been ruled yet." The explainer's input has
  no statuses now; the explainer asks through her tasks' model (Ask = Tasks.Ask), whose own context likely carries the
  loop's tally (hypothesis, unverified). claudia's matcher catches it. Passes on the harness at e7bf9b8.
- **T9 (high, new)**: her pages throw "Cannot access 'crumb' before initialization" (kiosk side.html: a tab clicked
  while views.json/scenes.json still load calls go(), which reads `crumb` before its `let`). Moving the declaration
  above the awaits fixes it.
- **T10 (high, new)**: typed turns refused: "another turn was typed before this one ended" (screen S1-S3 on phone and
  tablet: "Next one.", "Pause it.", "Show me my photos."). Either she holds the turn too long after a screen action, or
  the case types too soon; it is E1's family (a typed turn gets no answer when her voice fails to start).
- **T11 (medium, new)**: the stage's own buttons (S4): back-to-first shows the wrong scene (weather/1 for routines/2);
  Add photos shows "here", not "opening the photo picker"; one timed out.
- **T12 (low, new)**: a phone's music page asks plugin_call host /ui/state ("plugin host is not running"); host is
  for computers (targets), so the page must not ask it there.
- E1 and P3a (claudia): the store says "ready" before her restart; a typed turn unanswered when her voice fails.
- Skipped on the phone: agenda (the invented desk is harness-only), radio and weather need pocket-fakeweb.sh.

### Correction (nina-controller): the phone's screens and plugins above ran on Pocket 172
baseline.sh installed 174 before the emulator's package service was up ("Can't find service: package") and went on;
fixed (it waits, stops on a failed install, names the build). Rerun on 174 (screens-emulator-5580-2026-12-19T12-53-19.txt):
9 pass, 12 FAIL, 32 skipped.
- **T8 closed**: both surprises cases pass on 174 (told plainly, the dismissed one not; none: "Nothing has surprised
  me lately."). The leak was 172's.
- **T9 stands** (crumb), **T10 stands** (S1-S3 "another turn was typed before this one ended"), **T11 stands** (S4 and
  S2 back-to-first shows weather/1).
- New on 174: cards' surprises card does not open its page (class "page", not "on"); search installed: no web_search
  called (with the lab key's 429 on gemini-3.8-flash in the CONTROL: environment).
- T1 on the harness after nina-live a86abd9 + read marks: host passes (host_temperature, 85 degrees); tuya and kitchen
  wait for their releases (the marketplace pins the old commits).

## Not covered yet (critical to add)

- Q5 sees only her voice's calls: her tasks' tool events are not on /api/events (the tests quote her answer note
  instead). Her tasks' calls on the event stream would make every Q5 exact.
- The release suite's screens (S1-S8, tests/release) are not run on the emulator; P1-P3 on the harness reported
  feeds/kitchen/travel "installed, never started" (likely the same settle timing fixed in lifecycle; to recheck).
- A home on a real connection (lights, fans): the user, "cannot go in emulator, it needs actual connection".
