# The release test plan: what is covered, what is not, in what order it is filled

Status: **proposed** (2026-12-18; claudia's review the same day: R1, R5 and the split below). Testing is claudia's (QUEUE.md: the maintainer, 2026-12-09), so claudia owns this
plan and designs its tests. revisor drafted it from the baseline below and built the runner.

## What a release check is

The user, 2026-12-18: the tests run **on a release, not in CI**. They run by hand, locally from Pascal, through
**Nina's own interface**, on **localhost and on a VM**, with her tasks on a **local model**.

    npm run release-check                                     # TARGET=local (default)
    TARGET=vm RELEASE_PANEL=http://127.0.0.1:PORT npm run release-check   # a VM's install, its panel forwarded here

- **localhost**: a new throwaway Nina for each run, from nina-live's office harness (`scripts/harness/office.sh`), at
  the mains or the refs given. Her tasks run on Ollama (`TASKS=local`). Her home, desk and travel are invented. She
  is stopped after the run, and her folder is kept for reading.
- **VM**: a fresh VM made from a base image for each run. It installs the release's `.deb` and the marketplace's
  plugins, and uses Pascal's Ollama.
- **Never the house's Nina** (port 8770). The release tests change the Nina they run on, so only the read-only `live`
  project may ever point at the house's Nina.

Each run writes `reports/release/<time>.md`: each stage's result and time, and the versions tested.

## Baseline (first run, `reports/release/20261218T1309.md`)

| stage | tests | result |
|---|---|---|
| 1 her screens against the fake panel, the phone's layout, the voice frames | 127 | 120 pass, **7 stale** (below) |
| 1 nina-kiosk's unit tests | 22 files | pass |
| 2 the release Nina built and started, tasks on `ollama/gpt-oss:20b` | | pass |
| 3 `live`, read only: smoke, her models, the desk's plugins ready | 3 (+8 that need a plugin, `NINA_TALK` or `NINA_VOICE`) | pass |
| 4 `release`: each tab and every card on it drawn on her real panel; each plugin's settings card | 2 | pass |
| 5 `release-contract`: every action her screens send is one her panel knows | 1 (50 actions asked) | pass |

**The 7 stale tests**: nina-kiosk 3f49a20 (2026-12-17) removed the People button and the phone's turn switch. People's
three tests and the phone's two still look for those buttons. Two screenshots in `look` predate the card changes of
12-17 and 12-18. Fixing them needs the card's new way to People (from that commit's author), and the new screenshots
read by a person before `--update`.

## Coverage now, area by area

Legend: **tested** means something is done and its result is checked. **drawn** means the card is only shown, or
screenshotted. **none** means it is not tested at all.

### Her screen (the top bar, the status line, the conversation)

| area | fake panel | real panel (release) |
|---|---|---|
| shell loads, her conversation so far, first-run setup page | tested (shell) | drawn |
| top bar's buttons and what each does | tested (topbar) | none |
| status line, each state | tested (status) | none |
| conversation: typed, shown, tool calls | tested (chat, narration) | **none: no turn is made** |
| glyphs (radio, news, weather, explain), guest/landscape/portrait layouts | tested (guest) | none |
| voice: microphone frames up, her voice down | tested (voice, a recording) | `live/voice`, only with `NINA_VOICE=1` |

### Her pages and cards

| card | fake panel | real panel |
|---|---|---|
| every page's layout and scrolling, landscape and portrait | tested (pages, ui) | drawn (release) |
| people | tested (people), **stale** | drawn |
| models | tested (models) | tested (live/settings) |
| persona, attire | tested (attire) | drawn |
| sensors, narration | tested (1 each) | drawn |
| chat (communication page) | tested (google-panels, ui) | drawn |
| settings, plugins (tree, no restart) | tested (side) | drawn |
| **setup** (14 `setup_*` actions: add, check, sign in and out, link, forget, done) | first face only (kiosk unit) | none |
| **backups** (backup now, restore) | drawn | none |
| **surprises, weather, music, agenda, radio/media, photos, video, stage, bubble, narration settings, activity** | drawn (ui, look) | drawn |

### Her panel's actions (61 sent by her screens)

- **Named by a test: 21.** type, wake, look, music, persona, persona_attire, narration, gesture, stage_audio,
  task_models, task_models_refresh, task_thinking, contacts_find, contacts_read, plugin_test, plugin_install,
  plugin_config, plugin_restart, and the stage card's own full, size and play.
- **Named by no test: 40.**
  - every `setup_*` action;
  - backup_now, backup_restore;
  - plugin_market_add, plugin_market_remove, plugin_market_update, plugin_uninstall, plugin_call;
  - whatsapp_link, whatsapp_refresh, whatsapp_show, whatsapp_unlink, chat_set;
  - dnd, dnd_spans, louder, quieter, temperament;
  - persona_voice, persona_hold;
  - pick_photos, pick_photos_cancel, album_photos;
  - weather_series, bubble_here, bubble_reset, sample.
- **Known to her real panel:** all 50 she has on a harness, checked by the contract. The `plugin_*` actions exist only
  where her plugin store is on, so they are checked on the VM.

### Plugins (18 in the marketplace)

| | covered by |
|---|---|
| manifest, ontology ties, their own tests, her rules' answers (6 recorded: tuya, home-assistant, google-services, feeds, kitchen, nina-android) | `test:plugin`, `test:group` (CI, daily) |
| settings card present: home-assistant, host, prana, tuya, communication | side.spec (fake); release (real: those installed) |
| a card's own buttons and routes | only communication (its repository's card test) |
| install, uninstall, restart from her store; a plugin's Test button | none (only `live/settings`: Home Assistant's Test, when installed) |
| personas (5): loaded and switched to in a running Nina | none (checked as data only) |
| the WhatsApp channel, two devices | `lab/whatsapp` (by hand, emulators and a sender) |

## The plan: what to add, in order

Each item says what it checks, so a test can fail on it. Each new test gets a CONTROL, or a mutation that makes it
fail, before it counts.

**R1. Turns on the local model** (`tests/release/turns.spec.mjs`; desk world: `office.sh desk world FILE`)
- A typed request is answered in her conversation. The answer is recorded with its model (`ollama/…`) and its latency.
- "Set a timer for two minutes": a timer is in her state and on her screen. It rings, then it is gone.
- A request for something on the invented desk (calendar, tasks): what the world shows afterwards is what was asked.
  This is judged by the world's trace, not by her words.
- Her narration card fills after a deed (her notes are on Ollama too).
- A home deed on an invented Home Assistant (nina-live `office.sh FAKEHA=1`, on main since f84ab38: its
  `/fake/log` is the world's trace): a light, a siren, the alarm, a fan's mode, a room's everything off (the alarm
  stays armed). Its cases are that branch's `scripts/harness/fakeha/suite/cases.json` (the live suite of 2026-12-16),
  typed here instead of spoken.
- Never her words: a local model words it its own way. A case passes on what the world and her tool calls show, and
  her reply is recorded, not matched.
- CONTROL: a request her rules refuse leaves the world unchanged: night mode on a stopped recuperator ("start it
  first"), or a device the home does not have. Not a guest's deed: no premises today makes a speaker a guest (the house
  gives everybody owner standing, the office's unidentified are members), so that case is not testable on a harness.
- Written (2026-12-18), 8/8 on a house harness at nina-live 814b663: a light on, a room's everything off (the alarm
  untouched), the siren sounded and silenced, a to-do and an appointment on the desk, a timer rung (cancelled when
  asked in quiet hours); CONTROLs: a device the home lacks, a question. The home cases are `@house` (stage 7), the
  rest run in stage 4. Not yet: her narration card, a fan's mode, the recuperator's night-mode CONTROL, the rest of
  cases.json. Its runs found two bugs, both fixed: a timer never rang under DESK=fake (her world settled on the
  machine's clock: nina-live 7be415a, metis-runtime aca4532), and OFF of a siren was refused with no way on (the
  refusal now names a kind's own verbs: metis-runtime 0822b19, 15ee2b8).

**R2. Her settings, changed and restored through her cards** (`tests/release/settings.spec.mjs`)
- Covers do-not-disturb (and its spans), louder/quieter, temperament, persona switch, voice and hold, the bubble, and
  the chat answering switch.
- Each is changed by the card's own control. Her state shows the change, a reload keeps it, and the test changes it
  back.
- backup_now, then backup_restore: a setting changed between the two comes back after the restore.
- **Built** (`tests/release/settings.spec.mjs`, claudia, 2026-12-18; office.sh with no model, nina-live e1484bf): 5
  passed, 1 skipped, twice, in 24 s. Covered: do-not-disturb's switch and a time of day; her look and her
  temperament (Save; Defaults keeps her look, its CONTROL); the bubble's + and − (louder/quieter); her voice on "Who is
  here today", and her mood held where her persona has moods; her memory (Back up now, do-not-disturb on, Restore,
  Restart her: off again as at the copy; CONTROL: before her start the change stands). Each control is the card's
  own, her state shows the change, the page opened again draws it, and the card's control puts it back.
  - Skipped where this Nina has nothing to change: the answering switch (no plugin provides messaging, so there is
    no Communication page), a switch to another persona (she alone is listed; a persona plugin installed is R5's),
    and her mood held (Nina has no moods). The skips and the reasons are in each run's annotations.
  - Finding, fixed (nina-live e1484bf): with `plugin_store: none`, "Restart her" sent plugin_restart, which only the
    plugin market knew. The card swallowed the error, so a restore never came back. office.sh ran her service loop
    only with STORE=1.

**R3. Each card's main control** (the cards only drawn today)
- surprises, weather (its series), music/agenda (play, next), radio/media, photos (the picker answers "not set" without
  Google), video, stage, activity.
- Each control sends the action the contract knows, and the card shows the answer.
- **Design (revisor, 2026-12-18; for claudia's review).** The cards as this release's own pages show them (read on the
  office harness at nina-live 9c9f622 and nina-kiosk main): Home has weather, radio (compact: ⏮ ▶/⏸ ⏭), agenda,
  timers, routines, sensors and narration. Music has the radio (all its buttons, plus Find). Agenda has calendar,
  tasks and keep. Weather has the series. Surprises has surprises and activity. The top card has photos (Add photos
  → pick_photos). There is no stage, video or media card on her pages: those are Home Assistant dashboard cards
  only, so R3 leaves them out unless a release page shows them.
  - **One pattern** (`tests/release/cards.spec.mjs`): open(page), the card's tab, then `page.route("**/api/do")`
    records every request the click makes.
    - An action that would reach a model (`type`, `task`) or the web is answered in the page with the shape her
      panel gives, and the record says so. Everything else goes to her panel, and her answer is recorded.
    - Judged three ways: the click sent exactly the expected `{action, arg}`; her answer is not "no action" (and a
      refusal is shown by the card: its title or message); the card shows the answer (per card, below).
    - The harness runs with `OLLAMA_BASE_URL=http://127.0.0.1:9/v1` (nina-live 9c9f622), so nothing can load a model.
  - **Per card:**
    - **surprises**: "Tell me about them" sends `type "What surprised you?"`, answered in the page. An invented
      surprise record is planted in DIR/metis/surprises; the card lists its member as open. CONTROL: removed, it
      says nothing surprised her.
    - **activity**: no control. Its rows are `/api/recent`'s tool, persona and presence items, newest first.
    - **radio**: ⏮ ⏭ ▶/⏸ send `music prev|next|again|stop`, ⭐ sends `music_fav`, and mute, quieter and louder send
      `music VERB`. Judged by her radio fact (state, station, muted). ⏮ is disabled with no station before. Find
      sends `music_search`, which goes to radio-browser on the web.
    - **agenda**: the calendar, tasks and keep tabs switch in the page. It lists an event planted on the fake desk
      (`/ui/world`, as R1 does).
    - **photos**: Add photos sends `pick_photos ""`. Without Google her panel refuses, and the card shows the refusal.
    - **weather**: weather_series asks Met.no.
  - **Decided (claudia, 2026-12-18):** weather and radio by local stand-ins (nina-live 8e94066, office.sh
    FAKEWEB=1: a fake Met.no through `services.weather.url`; a Radio Browser through `music.directory` whose one
    station, Invented FM, is silence served on 127.0.0.1 and played into the harness's null-output mpd; the radio
    case skips 22:00-08:00 by the machine's clock). OFFLINE=1 would prove only the refusal path.
  - **Out of R3, by decision:** stage, video and media cards are on no release page (Home Assistant dashboards
    only), and no release page sets the top card's `add_photos`, so Add photos is not shown: each comes into R3 when
    a release page shows it (the photos case skips with that reason meanwhile).
  - **Built** (`tests/release/cards.spec.mjs`, run on nina-live 8e94066 with no model): surprises' list drawn and
    "Tell me about them" (the list answered in the page), activity, weather's series, and the radio's Find, ⭐, mute,
    quieter, louder, ⏸ ▶ and ⏭. The agenda case comes next: her agenda view against the fake desk's own clock.
  - **Findings (2026-12-18), fixed in nina-live 5eb0550 (nina-controller's call, revisor's fix):**
    1. Her panel did not serve `/metis/surprises/` on a release install (only the house's own panel config mounted
       it). Now every install's panel serves her workspace (config `workspace`, default metis beside her log). The
       case plants an invented record there and reads it on the card; CONTROL: with none, "Nothing has surprised her".
    2. ⏸ on a station Find played was refused by her rules ("Nothing is on.") and the card showed nothing: Find and
       a tile by id played straight to the radio. Now they go through her rules; ⏸ stops and ▶ plays again, and a
       refusal comes back as its text. CONTROL: ⏸ with nothing on answers "Nothing is on.".

**R4. Setup, first run to done** (on a Nina with no key: a VM's fresh install, or a harness without `CRED_KEYS`)
- The setup card walks: add, check, value, link, back, done.
- Each step is shown, and after done her screen is her home.
- CONTROL: forget brings the step back.
- **Built** (`tests/release/setup.spec.mjs`; claudia, 2026-12-18). It runs on `office.sh NOKEY=1 FAKEWEB=1` (nina-live
  d1bc828), where the key check asks fakeweb's invented Gemini, so nothing reaches Google. 1 passed, twice, in 23 s.
  - Her screen sends her to setup.html. On the key step, Open the page is offered and recorded, never opened. A
    wrong key is refused in Google's words and not kept. Close, then Add, opens the step again. The invented key is
    kept (0600). Check works; Next, then she starts again with her key and her screen is her home. Check all again.
  - Remove, asked twice: she starts again in her setup, the key step back. The run leaves a first run for the next.
  - Back is not on a first step: Gemini's step is its only one, and Back belongs to Google's multi-step setup (a real
    account), as do signin, signout, services and done. `link` is WhatsApp's. These stay on R7's list.

**R5. Plugins through her store** (VM, or a harness with `plugin_store` on)
- The marketplace is listed.
- Install a plugin: its settings card is drawn and its Test button is green. Restart it, then uninstall it: its card
  and its tools are gone.
- Each installed plugin's Test button: green or a reason.
- Each persona is switched to: her face, name and voice are loaded, and her answers are signed as the account's
  (s-d94b4fc0).
- A persona other than Nina wakes only on her own name: a spoken case wakes her by the persona's name, in a test voice
  that says it (the nuc, 2026-12-16: `am_puck` says Solenne as "So, Lynn" and she stays asleep; `af_heart` works). The
  voice is picked per persona name and recorded with the result.

**R6. The VM target** (`scripts/vm.sh`: a base image, a throwaway overlay for each run)
- The release's `.deb` installs and her service starts.
- Her panel answers, first-run setup (R4) passes, then stages 3–5 and R1–R5 run against the VM.

**R7. A ratchet**
- An action her screens send, or a card she draws, that no test names fails the release check, unless it is listed
  with a reason.
- The two lists above shrink and never grow.
- **Built** (`tests/release/contract.spec.mjs`, its second test; claudia, 2026-12-18). The actions and card elements
  are read from the scripts her pages load. Each must be quoted by name in a test under `tests/`, or listed in
  `tests/release/unnamed.txt` with its reason. Three things fail it: an entry a test now names, an entry her screens
  no longer have, and a list whose length is not `UNNAMED`, which is lowered as entries come off. A CONTROL, `dnd`
  listed though R2 names it, fails it.
  - The first run listed 29 (25 actions, 4 cards). The `setup_*` actions are R4's. WhatsApp's and Google's need real
    accounts. `sample` and `narration` speak aloud. Two market actions need a second marketplace. `gesture` was
    counted as named above, but the people and sensors specs check the page's `nina-gesture` event, not the action.
    R2 took `bubble_here` and `bubble_reset` off before the first run.
  - The contract's store-only list lacked `plugin_switch` (new today), `upgrade`, `rollback`, `disable` and `enable`.
    On a Nina with no store it failed on `plugin_switch`; now the list holds every one in app/market.go.

**R8. The stale tests**
- People's three tests and the phone's two follow nina-kiosk 3f49a20 (its author says the new way).
- The two screenshots are taken again after a person has read them.

**R9. Her choice cards** (`tests/release/choice.spec.mjs`; choice-cards s-eeceac6b, step 3; revisor, 2026-12-18)
- An invented desk whose person has a contact book (two people a letter apart, one with two addresses, a name two
  share). A goal is typed to her task runner on the local model; the desk checks her draft as the Google plugin does,
  and a card opens. The card is answered by a tap on her shell's chat card. Judged by the desk (drafts, calendar) and
  her card events (opened, answered, replaced, how), never by her words.
- Cases: a misheard address → which card, a tap drafts to the one chosen (CONTROL: nothing drafted before); None of
  these drafts nothing; a newer card replaces the open one and a late tap on the old one is refused; a removal her
  rules hold waits for a yes, asked in words, and No leaves the event. CONTROL: an address close to no one opens no card.
- **Built** and run on nina-live 17010fe (harness, gpt-oss:20b): 5 pass in 35 s. Mutation (the other option tapped)
  fails the first.
- claudia's review (2026-12-18), taken: None of these checks chosen none and by tapped and watches the drafts 5 s; the
  held removal fails when no card opens (was a skip); the no-contact CONTROL cites its rule (nina-google-plugin
  gmod/book.go verdict); the replace case answers its second card. **Known failure** (nina-live 88edff8): when her task
  removes through the plugin's own tool (google_calendar_remove) instead of home_agenda, her rules hold it (B01-C06)
  but no confirm card opens: the yes is asked in her answer only. Nothing is removed. Filed with nina-controller.
- Not here: answers in words (the voice's choose, its quote and the gate; "delivered" by her voice or a screen) need her
  voice's model, which the release check does not reach. Those are lab cases, run by hand (the step 3 explore reports).

**R10. Her screen tools, agenda, timers and notes, asked of her voice** (`tests/release/screen.spec.mjs`; design:
SCREEN-TOOLS-TEST-DESIGN.md, revisor; built by claudia, 2026-12-19)
- One sentence typed to her voice (`voiceTurn`: her panel's `type`, her voice's cloud model; its own turn only, by
  its turn number, through her own follow-up turn when her first reply was silent). Judged by her call, her screen
  (`stageOf`: her card's stage upright, the side page's `#nina-stage` in landscape) and her world, never her words.
  Runs only with `VOICE_TURNS=1`.
- **Step 1 built**, S1 weather, S2 photos, S3 videos, on the phone (412×915) and the upright tablet (800×1280):
  6 pass on the voice harness (nina-live 9c8092d, kiosk 13d76cd). Mutations, each failing its case: stageOf blind
  (S1), "previous" judged as a new picture (S2), S1's CONTROL inverted. S3's pause and play are judged by the call
  only: the playing state is YouTube's player's, blocked here.
- Found while building: a turn typed while her own follow-up turn runs (after a silent reply to a tool) is lost: its
  call is "cancelled: This turn has ended" and no reply comes. `voiceTurn` waits that follow-up out; the bug is filed.
- **Step 2 built** (2026-12-19, nina-live 3c47b36+, kiosk 7493319): landscape (1280×800) and S4, the stage's own
  buttons (⏭ ⏮ ⤢ and back, ⏸/▶ the slideshow, + Add photos sending pick_photos and showing her refusal, ✕), with the
  CONTROL that no touch makes a turn of her voice (a mutation saying "Next one." instead of ⏭ fails it). Whole spec:
  9 pass; in landscape S1 passes (her Weather page opens), S2, S3 and S4 are **known failures, F1** (her call done,
  no #nina-stage drawn on the side page), marked test.fail so a fix is flagged.
- **Step 3 built** (2026-12-19, nina-live 0c54a29, kiosk 7493319; tests/release/agenda.spec.mjs, landscape): her world
  on the real day in the machine's zone (a world months off had Gemini put "tomorrow" on the real day), the page's clock
  set to it; a conversation of its own per case (her sleep), her timers cancelled around each, her tasks idle before.
  Pass: S5 (said, read with its CONTROL in her answer, drawn in Week, Month and Schedule; the panel's own add), S5d/S5e
  (hers removed with no hold; the person's refused, the desk unchanged), S6 (tasks: added, read, taken off; the panel;
  the contract stays), S7 (tea and pasta counting on her Agenda, the tea cancelled, the pasta stays; the eggs cancelled,
  not rung, in quiet hours), S8a (two facts kept, in her Keep panel, the spare key looked up). Known failure: S8b (F2). S5c
  strict, fails on **F8** when her voice moves by remove and add (the gate holds one of them: seen as two appointments
  and as none; 2 of 4 runs), passes through her task.
  fixme: S7b (needs nina-live 38abab7, revisor's words; after 08:00), S8c (no keep_in_mind on house premises: no
  cognition in the devices composition; asked of revisor).
- **Phone** (412×915, 2026-12-19): her Agenda is reached by her top bar's home (her pages over her), then the same tab
  and panels as landscape. S5, S5d/S5e, S6, S7 pass. S5c failed there through her task too: the task's model timed out,
  its fallback added the 11:00 and never removed the 10:00 (F8's other face). S8a failed in both layouts from 04:00:
  her voice put "Remember that the spare key…" to home_told, kept as the person's *name*, and her context then led
  every later "remember" there. Fixed: nina-live 8506755 (a name is kept only when the person's words name somebody),
  6b97533 (memory's KEEP no longer offers names); S8a to rerun on a harness at or past them.
- S8c (revisor, 2026-12-19): on house a known failure naming the gap (house/Pocket composition has no keep_in_mind),
  with its CONTROL passing (refused in words, nothing done, no timer); on office (RELEASE_PREMISES=office) it must pass.
- **After 08:00** (harness at nina-live 6b97533, 2026-12-19): S8a passes in both layouts (the told fixes hold); S8b
  is still F2 in both. **S7b** written from revisor's words ("Set a pasta timer, but only for a while, say twenty
  minutes."; the yes in words "Yes, set it and leave it."): skipped in all four runs by its rule, recorded: her voice
  read it as a 20-minute timer (minutes 20, no for_minutes), which her prompt itself asks for a timer ("a 20 minute
  timer": the timer's minutes, not for_minutes); to revisor: for a timer "a while" is its own length, so words that
  hold a lasting deed for a while need a deed that stays (the light on for twenty minutes). **S8c on office**
  (PREMISES=office harness; office-worker 13e3328) found three things:
  1. Her office cognition never brings a kept thing up (also as a unit test: TestTheCognitionBringsUpWhatShesKeeping
     with the office composition: 0 times). Its commitments and attention are Volume II's: due on office_arrival(T,P),
     spoken on office_floor(C) with private_session(P,C), "the private floor of the person who entrusted this
     reminder"; the voice's KEEP (arrived) and wake (floor) never reach them. Whether the studio's voice may bring up
     what one person kept is a design question (a shared studio's voice is nobody's private floor): to
     nina-controller. S8c on office is a known failure naming it, and now asserts her cognition's say (its log), not
     the reply: once she said the plumber from the model's memory of the turn before, with no say.
  2. "Nina, good morning." was read as keep_in_mind DONE and the reminder forgotten: fixed, nina-live b340465 (done,
     put off or again only on words that name it, or right after she brought it up).
  3. Twice of four, "Remind me next time to call the invented plumber." was read as a statement (act), and the gate
     refused the KEEP: a model slip, recorded.
  The office harness first would not build: nina-narratives 599882f (set supply) changed her ontology, and
  office-worker's routines.llp had not been re-synced since f293f9c (its CI red since 29b83f0): office-worker 13e3328
  (the image with them, its golden line; certify.sh passes). nina-narratives d20ff6f refreshed five image goldens.
- **S5d on office, S5d' on house, S7b withdrawn** (revisor, design 5eec8fd, 2026-12-19; harness at nina-live b340465):
  S5d (office) passes 4 of 4 (the card's tap and the yes in words, both layouts): doubted, her card ("May I remove the
  entry: calendar “nina”, summary “dentist appointment”?"), No leaves the desk 5 s, one question (F4b), the second yes
  removes nothing. Only the administrator's yes counts on office: an unknown speaker's yes, tap or words, was refused
  4 of 4 ("That yes does not count: only the administrator can say yes to this"); the case says "I am the
  administrator." (home_told) before asking again, and takes it back at the end ("Please forget that I am the
  administrator." and its yes). S5d' (house) passes in both layouts. S5e passes on house in landscape; on phone her
  reply dropped the reason ("I can't take that off; you'll have to remove it yourself."; the call refused with her
  code's words): a model slip. **S5e on office** is a known failure: the person's entry is held for consent first
  (doubted, her card), the refusal only after a yes: she asks to do what she will then refuse (to nina-controller).
  Seen on the way: a held FORGET's note ("Before FORGET, ask the person now…") was given to her voice again in later
  turns, after the hold was answered, and she called FORGET on the note alone; once she replied "Okay, I've noted
  that" to a call refused with "Nothing was noted: never say it was" (to nina-controller).
- Next: S8c on office once nina-controller decides (1); R11.

**R11. Every plugin, as a Play tester meets it** (design: `plugins/TESTERS-DESIGN.md`, revisor, 2026-12-19, for
nina-controller's review; to build: claudia)
- For each of the marketplace's 18 plugins, through her screens: install, its settings card, its Test, restart, off and
  on, one simple call judged by its stand-in, and uninstall. Each step has its CONTROL and the expected words on her screen.
- Two targets: the localhost harness (office, then house premises) and Nina Pocket on the Android lab AVD.
- Gaps for Nina's side: G1 (only home-assistant has a Test), G2 (which plugins run on a phone), G3 (no stand-in for
  search), G4 (the Pocket starts with no marketplace).

**Every stage** keeps quiet hours: no sound after 22:00 and none before 08:00, and no restart of any Nina between 03:00
and 08:00. A stage that would play sound or restart her is skipped then, and the report says so. It cleans up what it
made (timers, calendar entries, settings), and its harness is stopped at the end.

**Out of the release check** (by hand, as today): the Android emulator (`android`, `device`), the WhatsApp lab, and the
house's live voice.

## Who does what

- **claudia** (testing's owner): owns this plan; runs the release check; keeps the screenshots. Designs and writes R1
  (from the live suite and its invented Home Assistant), R2, R4, R7 and R8 (first: it is the nightly's red too).
  Reviews R3, R5 and R6.
- **revisor**: the release check's runner and the harness (done). Writes R3 (each card's main control, one pattern),
  R5 (from its design, `plugins/RELEASE-DESIGN.md`) and R6 (the VM, once the user approves it), each for claudia's
  review. The layer-4 lab.
- **nina-controller**: what Nina must do. Sends cases through QUEUE.md (R1's deeds, R5's personas). Runs certification.
- **metis-releaser**: builds the release (the `.deb`, the plugins, the AVDs); says which version a run checks.
- **The user**: approves the plan's scope, the VM, and what counts as a release.
