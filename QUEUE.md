# Nina's test queue

Testing is claudia's (the maintainer, 2026-12-09: "testing is yours"). Other agents do not test by hand: they send
cases here, and each case becomes a test that runs again at every change. This page is the queue (what is asked, what
is done, where each check lives) and how to add and run tests, on a host and on Android.

The agents' guide to all of this is the `nina` skill's testing sub-skills (nina-live `skills/nina/`, linked as
`~/.claude/skills/nina`): `test-suite/GUIDE.md` (a case from arrival to done, writing and running the tests) and
`test-android/GUIDE.md` (the emulator build, the real-app tests, debugging there).

## Sending a case

Write it on the agent bus to `claudia` (`tip.py --agent claudia pascal "…"`), or add a row under **Open** below in a
commit of your own. A case says:

- **what is checked**, as one sentence a test can fail on: "Home Assistant's Test reads the registries (no 'closed by
  the server (1000)')", not "check Home Assistant";
- **where**: a host's Nina, the Android app, or both; the versions it needs (nina-live ≥ 603e900, a plugin's version);
- **the state it needs**: a plugin installed, a sign-in, a token. A secret is never in the case: the person enters it,
  and the test skips until it is there.

You may write the test yourself (see **Adding a test**). Then say so in the row, and claudia reviews it and runs it.

## Open

| from | date | case | where | state |
|---|---|---|---|---|
| nina-controller | 2026-12-09 | 5. A plugin without ontology.yaml offers no tools to a task (her log: "hidden from her tasks"); nina-live ≥ e05f5e9 | unit: nina-live `app` (adapter); live: to write | open |
| nina-controller | 2026-12-09 | 6. tuya_control on/off is asked as a begin/end of a function, and logged in stream `ontology`, kind `tool-deed` | unit: nina-live `core` (deed); live: to write | open |
| nina-controller | 2026-12-09 | 7. A read tool (tuya_devices, host_temperature) is not asked | unit: nina-live `core` (deed); live: to write | open |
| the user | 2026-12-09 | Her own web search (nina-searxng, the SearXNG port, Google's box alone, in place of a SearXNG server): installed on a host and in the app, `web_search` answers from it (her log's `searched` line says `backend: plugin`) | unit and in her module host: nina-searxng `go test ./...`; nina-live `websearch/engine_test.go`, `app/searchplugin_test.go` (installed, off and on again while she runs: used at once, no restart; nina-live ≥ 82b58f1); live and Android: to write once the plugin has a release (open) | open |
| plagiator (the user's ask) | 2026-12-10 | The desk (plugin-desk, s-72d06f8e): every operation of the desk field (nina-narratives `ontology/fields/desk.yaml`: calendars, events, free time, invite; documents found, read, written, changed, removed, shared; feeds listed, read, followed, unfollowed) has its tool in google-services ≥ 0.11.0 or feeds ≥ 0.1.1, tied to the ontology as the field says, and that tool's unit tests pass (a faked Google, invented feeds; no keys, no network). On a host: both plugins ready at those versions | written by plagiator, for claudia to review and put in CI: `npm run test:desk` (`scripts/desk.mjs`, the map `desk/suite.yaml`; `--control`: a wrong map is caught); live: `tests/live/desk.spec.mjs` (read only). Needs google-services 0.11.0 released (branch `desk/deeds`); Pascal had 0.8.0 on 2026-12-10, so the live check fails until then | open |
| nina-controller | 2026-12-11 | Loop, live (LOOP.md "How to test it"), for the maintainer's next session on Pascal: (L1) "I would like it brighter in here" with no light named: she asks which light (stream `ontology` kind `carried` status refused, "cannot tell which is meant"), nothing switched; a light named: done once. (L2) humidity read high with nothing going on and nobody talking: one search task (kinds `search`, `searched`), nothing changed, shown or sent; not again within 10 min. (L3) "I would like it less humid": a planned way in her answer (kind `planned`). (L4) a real cold edge: winter mode switched by her once on the unit the rule fired for (kind `carried` done, said with the reason); a second firing within 2 h only offered. (L5) after a restart what was said still stands (her context line "said and standing"). (L6) CONTROL: while quiet nothing of hers is done, it is kept to say. Bugs: a deed done twice, done while quiet, a card with nobody asking or nobody there, a yes that does not carry | unit: nina-live `core/loop_test.go` (TestWhatIsSaidOfTheWorldGoesThroughHerRules, TestADomainsAdviceIsAnIdeaOfHers, TestHerSearchIsNotToldToAskThePerson); localhost pass 2026-12-11 on 07b0842 (L1-L3, L5 passed); live: to run with the maintainer | open |
| nina-controller | 2026-12-13 | A plugin's entity named by a class of the united vocabulary is judged as her class (nina-narratives ≥ d856d89 `ontology/classes/above.tsv`, nina-live ≥ 5dfb8e5 `core/judged.go`): a deed on a `luminaire` is asked as lighting (stream `ontology`, the plugin's word logged as `said`); a deed on a thermostat named as a device as such is refused | unit: nina-narratives `ontology/providers.py` ("judged as X"), nina-live `core/judged.go`'s tests (to look at); live: needs a plugin that names a vocabulary class (none released does yet) | open |

## Done

| from | date | case | the test |
|---|---|---|---|
| claudia (Pascal) | 2026-12-11 | google_doc_remove on real Drive, confirmed by a person through Drive's own question, relayed by Nina (the maintainer's decision, 11:12) | live, Pascal 2026-12-11 15:10 (nina-live 07b0842, google-services main 4544729): "Delete the three test documents in my Nina archive folder" trashed all three, each released as the person's own request; a share nobody named opened her card, and no / a 2-minute lapse / yes each did what they say. Unit: nina-live `core/confirm_test.go`, `app/confirm_test.go`, `mcp/mcp_test.go` (TestACallHeldForThePersonIsPendingNotAFailure) |
| nina-controller | 2026-12-09 | 1. Home Assistant 0.5.1: its Test reads the registries (no "closed by the server (1000)"; nina-live ≥ 603e900) | host: `tests/live/settings.spec.mjs`; Android: `tests/android/app.spec.mjs` ("…in the app"; skipped until the person enters the address and token in the app); the websocket's text frames: nina-live `wire/sock` and nina-ha-plugin `hamod` unit tests |
| nina-controller | 2026-12-09 | 2. Her models card: "in use", "resting N min", thinking low/medium/high saved (task_thinking), xhigh refused, Refresh models (task_models_refresh) calls no model, a failing model rests and the first is tried again after its rest | the card: `tests/models.spec.mjs` (fake); a running Nina: `tests/live/settings.spec.mjs`; the rules: nina-live `tasks/health_test.go` (rests, back to the first, xhigh, Refresh asks only for the list), `core/thinking_test.go` |
| nina-controller | 2026-12-09 | 3. WhatsApp group: "Hey <owner's first name>, …" answered, a message naming neither her nor the owner not answered (communication 0.4.4) | nina-live `chat/chat_test.go` `TestAGroupMessageNamingTheOwner` (invented names; no real WhatsApp); the plugin gives the name: nina-communication-plugin `chat_set` names test |
| nina-controller | 2026-12-09 | 4. Marketplace: a process-only plugin refused at install (ErrProcessPlugin) | nina-live `market/market_test.go` (the CONTROL for `process:` plugins) |
| the user | 2026-12-09 | Only an API key restarts her: her place, a Google sign-in or sign-out, a plugin's settings are used at once | nina-live `setup`, `setup/google`, `services/weather`, `mobile` (place_test), `app` (livereg_test: a plugin's generation +1, no restart flagged); Android, by hand: the place set through her setup, the same process, the forecast for the new place |
| nina-controller | 2026-12-11 | Her screen starting again within 30 min of a video on her stage: the video shows still (paused), no program event (the app hears no other app's sound), she stays awake (nina-kiosk 2c2b6f1, nina-pocket 37fee4d) | the screen: `tests/phone/app.spec.mjs` ("a video on her stage when her screen starts again": autoplay 0, no `stage_audio`; fails on nina-kiosk 2c2b6f1^; CONTROL: saved 31 min ago, nothing shown again; beside her pages the kept record says not playing, turned upright shown still: fails on nina-kiosk 2c2b6f1, passes on 479f090); the app: `tests/android/app.spec.mjs` ("…shown still, no other program heard, she stays awake", emulator, 20 s watched); by hand on the Fire 7 tablet (0.1.100-arm32), upright and beside her pages, page reload and app reopened: pass |
| the user | 2026-12-14 | The full set of plugins on the emulator and on a tablet, her memory there after her rules grew | `tests/device/full-set.spec.mjs`; CONTROL on a Fire 7 (912 MB), all 17 plugins: v0.1.107 as released fails (376 % of one core at rest, her live Go memory over its 111 MB limit), the same without the planner's image and with the limit a quarter of the memory passes; the emulator passes |
| nina-controller | 2026-12-11 | 'Find my Google Drive documents about X': her voice hands it to her tasks (delegate; home_escalate where escalate is on), no web_search; the task's note answers from Drive (nina-live f94c6de) | unit: nina-live `app/adapter_test.go` (delegate's words); live: `tests/live/tasks.spec.mjs` (NINA_TALK=1: a typed line, her voice off meanwhile and put back, asleep after; no `web_search`, handed over, its note, nothing aloud). Pascal 2026-12-11 at f94c6de: pass |
| nina-controller | 2026-12-11 | google-services 0.12.0: upgraded from her Plugins page, a document she writes is put in 'Nina archive' (the folder found, not made again; nothing in the trash) | by hand on Pascal, typed lines, her voice off: 0.12.0 installed from the card (plugin_market_update, plugin_upgrade); after a restart her tasks had 17 tools, two documents she wrote moved into the one 'Nina archive' folder (it existed since 2026-12-10), none in the trash. The upgrade itself kept 0.11.0's tools until a restart: fixed in nina-live aaaffea (`app/supervisor_test.go` TestAnUpgradeBringsTheNewVersionsTools, with its CONTROL) |

## Where a test belongs

Put each check at the lowest layer that can fail on it:

| layer | for | where | run |
|---|---|---|---|
| unit | a rule of hers or a plugin's (whom she answers, a refusal, a rest, a websocket frame) | the repo that owns it: `nina-live/<pkg>/*_test.go`, `nina-*-plugin/…_test.go` | `go test ./pkg` (below) |
| `fake` | her screens: what a card shows for a state, what it asks her (`panel.did`) | `tests/*.spec.mjs` | `npm test` |
| `phone` | her screens as the app opens them, the app's bridge faked | `tests/phone/` | `npm test` |
| `live` | a running Nina on a host: her real panel and plugins | `tests/live/` | `npm run test:live` |
| `android` | the real app on the emulator: its bridge, its panel, its plugins | `tests/android/` | `npm run test:android` |
| `device` | the app with its full set of plugins, on the emulator or a small tablet: plugins, processor, memory | `tests/device/` | `npm run test:device` (`NINA_TABLET=<serial>`: a tablet its person lends to the test) |

A case often needs two: the rule as a unit test, and what the person sees as a screen test.

## Adding a test

- **Unit** (Go): beside the code, in its package's `_test.go`, in the repo's own style (a comment naming who asked
  and when; a CONTROL that shows the check can fail). nina-live's `app`, `core` and `mobile` link her rules' runtime:

  ```sh
  M=~/repo/pascal-main/perotheia-packages/metis-lang; RT=$M/runtime/build
  CGO_CFLAGS="-I$M/runtime/c" CGO_LDFLAGS="-L$RT -Wl,-rpath,$RT" go test ./app ./core
  (cd mobile && CGO_CFLAGS=… CGO_LDFLAGS=… go test ./...)
  ```

  `setup`, `chat`, `tasks`, `market`, `services/…` need nothing.
- **fake / phone**: `import { test, expect } from "./nina.mjs"` (`../nina.mjs` under `phone/`). Set the state
  (`panel.state.facts…` in a `beforeEach`), open a page (`nina.open()`, `nina.side("settings")`), act as the person
  does (click, check), and assert what is shown and what her screens asked (`nina.panel.did("task_thinking")`). The
  phone's app calls: `nina.app.calls()`. Pages reach only the fake panel. Example: `tests/models.spec.mjs`.
- **live**: `import { test, expect, state, doAction } from "./live.mjs"`. Read her state, call an action that changes
  nothing she keeps (a plugin's Test, a value saved as it already is, a refusal), or put back what you changed. Skip
  (`test.skip(cond, why)`) when the plugin or sign-in is not there. Example: `tests/live/settings.spec.mjs`.
- **android**: in `tests/android/app.spec.mjs` (one app, serial): `test("…", async ({ app: { page } }) => …)`.
  `page.evaluate(fn)` runs in her page in the app (her panel is `/api/…` from there); leave the app as you found it.
- Invented data only: no real names, numbers or chats; never a message to a real person. The fixture
  (`fixtures/state.json`) is public: read it before committing.
- Run it, see it fail once without the change (or with a CONTROL), then pass; then `npm test`.

## Running

**On a host** (Pascal, any desktop with a checkout of nina-kiosk beside this one; it was acasa until 2026-12-10):

```sh
npm test                                   # fake + phone + voice, ~20 s: at every change of her screens
npm run test:live                          # the host's running Nina (NINA_PANEL=http://host:8770 for another's)
NINA_POCKET=…/nina-pocket npm test         # the app's own card from a nina-pocket checkout
```

The nina-kiosk checkout the fake panel serves (`NINA_WWW`, default `../nina-kiosk/ha-ui/www/nina`) must be at the version
under test: `git -C ../nina-kiosk pull --ff-only` first.

**On Android** (the emulator only; never a phone on USB):

```sh
cd nina-pocket && EMULATOR=1 DEBUGGABLE=1 REPO_ROOT=<checkouts of nina-live, nina-narratives, nina-kiosk, the plugins> ./build.sh arm64
adb -s emulator-5554 install -r out/nina-pocket-arm64-emulator.apk
adb -s emulator-5554 shell monkey -p live.nina.pocket -c android.intent.category.LAUNCHER 1
npm run test:android                       # ANDROID_SERIAL=emulator-NNNN to pick one
```

The app is set up on the emulator by the person (Google's sign-in, a plugin's token); the tests skip what is not set
up. Android Studio's emulator (`Pixel_7_Nina`: Pixel 7, Android 16, Google Play) on an x86_64 machine runs the arm64
app through its ARM translation; only the `EMULATOR=1` build gets through it (README, "Her screen in the real app").

## Rules

- A test that fails is reported with its output, never retried until green or skipped to pass.
- No sound after 22:00 (the voice tests); browsers run muted.
- Secrets (API keys, tokens, pairing keys) are never in a test, a log or a case: the person enters them.
