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

## Not covered yet (critical to add)

- Q5 sees only her voice's calls: her tasks' tool events are not on /api/events (the tests quote her answer note
  instead). Her tasks' calls on the event stream would make every Q5 exact.
- The release suite's screens (S1-S8, tests/release) are not run on the emulator; P1-P3 on the harness reported
  feeds/kitchen/travel "installed, never started" (likely the same settle timing fixed in lifecycle; to recheck).
- A home on a real connection (lights, fans): the user, "cannot go in emulator, it needs actual connection".
