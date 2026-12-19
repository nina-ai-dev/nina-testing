# Every plugin, as a Play tester meets it: test design (R11, in full)

Status: **design for nina-controller's review** (revisor, 2026-12-19). **Implementation: claudia.** It widens R11 in
`SCREEN-TOOLS-TEST-DESIGN.md` and builds on R5 (`plugins/RELEASE-DESIGN.md`, P1–P7, built and green). This document
is the whole handoff: nothing here needs a second message to be understood.

## The user's words (verbatim, 2026-12-18)

> Elena case is artificial and too complicated. Don't spend much time. Anyways, we cannot distinguish voices and still
> don't have mic array to distinguish at least direction. I appreciate your effort, but be humble which cases we can
> cover and which not. In my opinion, the two-person Nina and Elena is too complicated and too early. I would prefer
> that you test all screen tools and then also the plugins. They are simple to test, and we can get it abreast to
> give something to test for our 12 testers in the Google Play.

Asked which plugins matter most for the Google Play testers, the user answered: **"All in the marketplace"**.

> I mean, you make design because I give you all the inputs needed and give to Claude the implementation part.

> I saw examples when you play broken telephone. From the rich input I give you, you're sending just short
> description which was nothing.

nina-controller's brief (2026-12-19, verbatim):

> The user's priority for the 12 Play testers (memory humble-scope, 12-18): after her screen tools, every marketplace
> plugin must be solid. Design the plugin test cases for claudia to implement, as you did R10/R11: for each plugin in
> nina-plugins .nina-plugin/marketplace.json, install, its settings card, its Test, a restart, uninstall, and one
> simple call, on the localhost harness and the Android lab AVD. Give CONTROLs and the expected words or screens. Put
> the design in nina-testing and send claudia the pointer; I review.

## What R5 has, and what this adds

R5 tests every plugin through **her actions** (`plugin_install`, `plugin_test`, …) on the office harness. It is green:
P1 install and uninstall, P2 settings fields, P3 Test, P4 card routes, P7 restart, and P5 one call for host, travel,
kitchen and feeds. A tester does none of that through actions. They tap her screens, on a phone. So this design adds
three things:

1. **The six steps on her screens** (Q1–Q6 below): the plugins card's buttons and the settings card's fields, tapped
   as a person taps them, each judged by what her screen then shows and what her state and the stand-in then hold.
2. **One simple call for every plugin**, not only four: the request a tester would make first, judged by the world.
3. **A second target, Nina Pocket on the Android lab AVD.** It is the app the testers get. The same six steps run there,
   in the app's own WebView.

R5's action-level tests stay as they are: they are the fast check that her store works. R11 is the tester's check.

## The two targets

**T1, the localhost harness** (`nina-live/scripts/harness/office.sh`, a throwaway Nina, never port 8770):
- **office:** `STORE=1 FAKEHA=1 FAKEPRANA=1 DESK=fake FAKEWEB=1 HOME_PROVIDER=fake`. Her premises are the office's.
- **house:** the same Nina stopped, then `PREMISES=house STORE=1 FAKEHA=1 FAKEPRANA=1 DESK=fake TRAVEL=fake KITCHEN=1
  FAKEWEB=1`. travel, kitchen and feeds start only here: the office's premises keep them out, and her screen says so
  (below).
- Her screens are opened at `http://127.0.0.1:PANEL_PORT/nina/shell.html` by Playwright, the phone layout first
  (412×915), as R10 does.

**T2, Nina Pocket on the Android lab AVD** (`tests/android/app.mjs`: her page in the app over DevTools; her panel by
`adb -s SERIAL forward tcp:PORT tcp:8770`):
- **Which AVD:** the development AVD `Pixel_7_Nina_API_36_aaos.developer` (emulator-5554), where the emulator build of
  Nina Pocket runs now. The kids AVD (`Pixel_7_Nina_API_36_dup_kids.aca55a`) is free too (the user: its own account),
  but the app is not running there now. claudia picks one and names it in the report. **Never** `lib.aca55a` (the user's
  personal number), **never** `nina.pero.tm` (the WhatsApp lab: communication's lab only, by hand), never a physical
  phone (a serial that is not `emulator-…`).
- **The build:** the emulator build of the nina-pocket commit under test (`EMULATOR=1 DEBUGGABLE=1`, the Android
  guide), its nina-live and nina-kiosk checked out at the versions under test. The report names all three.
- **What the AVD has today** (read 2026-12-19, nothing changed): her store is on, `market.has` is
  `["android", "android-actions/1"]`, no marketplace is added, and her plugins are google-services and nina-android (the
  app's own). The test adds the release's marketplace through her plugins card, as a tester would. How a tester gets its
  address is gap G4.
- **Tests skip what is not set up.** Nothing secret is typed into the app: a Google sign-in, a key or a token is the
  person's. A plugin that needs one runs without it, and its Test must say so in words.

## Rules for every case

- **Her interface only.** Every step is a tap or typed words on her screens. The judge may read her state
  (`/api/state`, her settings event), her log on a local target, and a stand-in's trace.
- **Judged by the world and by her screen, never by her reply.** Her reply is recorded, not matched. "Expected words"
  below are **her screen's words** (her store's message, a card's line), which her code writes, not her model.
- **Each case is shown able to fail:** a CONTROL in the case, and one mutation run once and named in the report.
- **No account, no real device, no house data, no web** (the marketplace's own downloads aside). Invented values only.
- **Quiet hours:** no sound 22:00–08:00. No restart of any Nina 03:00–08:00, and installs and uninstalls restart her,
  so Q1, Q4 and Q6 skip then, saying why. On the AVD, the app's restart counts as a Nina's restart.
- **Clean up and prove it:** every plugin installed is uninstalled. On T2 the marketplace added is removed. Her own
  plugins (her config's; on T2 google-services and nina-android) and their settings are as before, and the test
  asserts it. A setting changed is restored.

## The six steps (Q1–Q6), on her screens

Her plugins card is on her Settings page (the gear, then Settings; on T2 her settings open in the gear's iframe,
`side.html?page=settings`). One round per plugin, in the marketplace's order. Between plugins, the round ends with
her store as it began.

| step | what is tapped | judged by (the screen) | judged by (the world) | CONTROL |
|---|---|---|---|---|
| **Q1 install** | the marketplace's field, its address, Add; then the plugin's **Install** | her card shows the plugin as installed, at the marketplace's version; its store message is shown | `market.installed` has it; a module plugin is in her `plugins` with a state (or `started: false` and the premises' words) | a plugin whose `needs` the target lacks: Install refused, its message names what is missing, nothing kept (T1: nina-android; T2: host) |
| **Q2 settings** | its settings card (only where it has one): each field typed, Save | each field shown back; a secret only as "set"; the card's own words for a field it refuses | `market.settings` holds each value; a secret's text nowhere in her state (or her log, on T1) | a field left out of the save is not shown back (the mutation) |
| **Q3 Test** | its **Test** button | within 30 s her card shows an answer: the expected words below | — | a wrong setting (where it has settings) gives a reason, never green |
| **Q4 restart, off, on** | its **Restart** on its card (her card's control, not her action; shown while it runs); then its **Off**, then **On** | Restart: its state goes down, then back to ready. Off: shown off, with On offered. On: ready again | Restart: its generation is higher, every other plugin keeps its own. Off: its tools are gone from her tasks; On: back | a plugin that is not running (feeds on office premises) shows no Restart, and nothing restarts |
| **Q5 one call** | typed words to her (chat box: her voice; or her task's typed goal, as R5's P5) | — | the stand-in's trace, or her call in her log: the call and what it read or did | per plugin, below: a question asks nothing of it, or a request her rules refuse leaves the trace as it was |
| **Q6 uninstall** | its **Uninstall** | its entry, its settings card and its card's page parts are gone | gone from `market.installed`, `plugins` and her tasks' tools | the other plugins and her own are untouched |

Q5 on T1 uses her tasks on the local model (`typedTask`, as P5), so it needs no key and reaches no web. On T2 the app
has only her cloud models. Q5 there runs only where the app is set up with its keys, and is skipped and said otherwise.

## Each plugin

The expected words marked † were read on the office harness, 2026-12-19 02:44: nina-live 38abab7, nina-plugins
origin/main, `STORE=1`, `RELEASE-DESIGN`'s P1/P3 run, which passed. Words not yet seen are marked "to read", and the
first run records them as the expected words. A test fails if its answer is empty, a timeout, a crash, or the same as
before the tap.

| plugin | T1: install | settings card (Q2) | Test (Q3) | Q5: one simple call, typed | judged by | CONTROL | T2 (Pocket) |
|---|---|---|---|---|---|---|---|
| **home-assistant** 0.6.0 | office and house (on T1 with FAKEHA her config lists it: it is installed from the store on T2 and the VM only) | url, token (secret) | unset: "Home Assistant's address and token are not set (her Settings: Home Assistant)" †; on fakeha's address and token: green (to read) | "Turn on the hallway light." | fakeha's `/fake/log`: `light.turn_on` on the hallway light, and its state on | "Is the hallway light on?" calls nothing in `/fake/log` | installs; Test with nothing set gives the same words †; Q5 skipped (no Home Assistant reachable from the AVD) |
| **tuya** 0.6.2 | office and house † | none † | G1: on office "not started: …", on house "working: its N tools are hers." | "What Tuya devices do I have?" | its tool's answer in her log: no account, in words; nothing invented | "What is 17 plus 25?" calls none of tuya's tools | install and uninstall; Test: G1's words |
| **prana** 0.4.1 | office and house † | units † (fakeprana's invented unit) | G1: without fakeprana's unit, "waiting for its settings: …"; set, "working: …" | "Boost the ventilation in the kitchen." | fakeprana's state: that unit's speed is boost | "Is the ventilation on?" changes no speed | install or refuse (G2: its own process on a phone) |
| **host** 0.4.0 | hers by config on the harness; refused on a target that lacks `machine` | none | none | "How warm is this machine right now?" (P5 host, written) | her `host_temperature` call and the °C it read | arithmetic: calls nothing of host's | **refused: needs machine** (the CONTROL of Q1 on T2) |
| **google-services** | hers by config (the harness and the app) | youtube_key (secret), playlists, calendar, list (read on the Pocket, 2026-12-19) | G1's words: "*Name* is working: …" where its premises admit it, else "not started: …" | T1 `DESK=fake`: "What's on my calendar tomorrow?" | fakedesk's trace: `nina_agenda_events`; the answer has "Water the plants" (the desk's invented event) | "Remove the dentist." (the person's own event, no mark): refused in words ("That event on my calendar is yours, not one I put there"), the desk unchanged (S5e) | its settings card drawn; Q5 only with the tester's sign-in (skipped here) |
| **communication** 0.6.0 | office and house † | none on the plugins card † (its own card: owner, link) | G1's words; its own card says "not linked" (to read) | "Send 'hello' to the group." | her log: its tool refused, not linked; fakewa's or WhatsApp's trace: nothing sent | — (nothing can be sent unlinked: the refusal is the case) | install and uninstall only; never linked on an AVD here (the lab's two devices are by hand) |
| **search** 0.2.0 | office and house † | none † | G1's words: "*Name* is working: …" where its premises admit it, else "not started: …" | — (no stand-in: G3) | — | — | install and uninstall |
| **travel** 0.3.0 | house; office: "not started: the office premises (office-worker) do not admit it" † | none † | G1's words: "*Name* is working: …" where its premises admit it, else "not started: …" | "When is the next train from here to the city?" (P5 travel, written) | faketravel's calls: a departure with its time | arithmetic: no call of travel's | install; Q5 skipped (faketravel is on the host) |
| **feeds** 0.3.0 | house; office: "not started: the office premises (office-worker) do not admit it" † | feeds † | G1's words: "*Name* is working: …" where its premises admit it, else "not started: …" | "What's new in my feed?" with its feed at the test's 127.0.0.1 feed (P5 feeds, written) | the feed's access log and the invented headline in `feeds_read`'s answer | arithmetic: no feed read | install; its settings card; Q5 skipped |
| **kitchen** 0.4.0 | house; office: "not started: the office premises (office-worker) do not admit it" † | mealie_url, mealie_token (secret), grocy_url, grocy_key (secret) † | G1's words: "*Name* is working: …" where its premises admit it, else "not started: …" | "What do we have in the pantry?" (P5 kitchen, written) | its "not set up" answer, nothing invented | arithmetic: no call of kitchen's | install or refuse (G2) |
| **household** 0.2.0 | office and house † | none | none | house: "Which rooms are in this home?" | her home's map read (her log: the home question and the rooms of fakehome) | "What is 17 plus 25?" reads no map | install and uninstall |
| **office-worker** 0.5.0 | office (the harness's own premises) and house † | none | none | office: "Do I have unread mail?" (`DESK=fake`) | fakedesk's trace: `nina_mail_search` | arithmetic: no mail read | install and uninstall |
| **persona-elio** 0.2.2, **-juliette**, **-silas**, **-solenne**, **-teodor** 0.1.1 | office and house † | none | none | switch to it on her persona card, then "What's your name?" typed | her card: its name and its face (its frames load); her settings' persona is it | after switching back to Nina, her card is Nina's | install, switch, switch back, uninstall: the testers will try exactly this |
| **nina-android** | **refused: needs android, android-actions/1** † (the CONTROL of Q1 on T1) | — | — | T2 only: "Open the map." | the `android` tool's call in her log, and the resumed activity (`adb -s SERIAL shell dumpsys activity activities`, its `mResumedActivity`) is a maps app | "What time is it?" opens nothing (the resumed activity stays Nina Pocket) | the app's own; after Q5 the test brings Nina Pocket back to the front |

## Gaps found while designing (for nina-controller: Nina's side)

- **G1. Every plugin answers Test (built 2026-12-19, nina-live 409776c and e5efced, nina-kiosk 2f420c2;
  nina-controller's go).** Before it, of the 17 plugins only home-assistant's card had a Test. Now every installed
  plugin's row on her Plugins card has **Test** when its settings card has none of its own. Her host answers it from
  what it knows, with no word of any one plugin's:
  - "*Name* is working: its *N* tools are hers." / "…: its one tool is hers." / "…: it offers her tasks no tools of
    its own." (it runs, and its tools are offered);
  - "*Name* is working: it brings her rules, her premises or a persona, and no tools of its own." (no process);
  - "*Name* is not started: the *P* premises (*plugin*) do not admit it." (her premises' words, whole);
  - "*Name* is waiting for its settings: *labels*." (its required settings not set);
  - "*Name* is off: On turns it back on." / "*Name* is not working: it is *state* (*error*)."

  A plugin's own check still answers for it (home-assistant's). Read on the office harness, 02:55:
  host "host is working: its one tool is hers."; tuya "tuya is not started: the office premises (office-worker) do not
  admit it."; home-assistant (CONTROL) "Home Assistant's address and token are not set (her Settings: Home
  Assistant)". Q3 applies to every plugin; its CONTROLs are a plugin turned off by Q4 (its Test says off, never
  working) and home-assistant's own words unchanged.
- **G2. Which plugins run on a phone is not known.** On the Pocket, a plugin that runs as its own process
  (home-assistant, prana, and maybe others), or reads a machine (host), may not run. host declares `needs: [machine]`
  and the store refuses it in words. Any other that cannot run should declare its needs the same way. The first T2 run
  makes the list: a plugin installed and then silent (never started, no reason on her screen) is a failure, as on T1.
- **G3. search has no stand-in.** fakeweb answers no search. If the plugin's search address can be set, fakeweb gains
  that route with an invented result, and search's Q5 becomes "Search the web for the invented thing", judged by
  fakeweb's log. Otherwise search stays at install and uninstall.
- **G4. The Pocket starts with no marketplace.** A tester has to add one by its address. Where would they get it? The
  Play build should probably come with the release's marketplace already added. That is for the user to decide.

## Order of writing

1. **T1, Q1/Q3/Q6 on her screens** for every plugin (the plugins card's buttons). This is R5's P1/P3 through taps,
   about a minute. Mutation: Uninstall's tap skipped for one plugin (its card stays: caught).
2. **T1, Q2 and Q4 on her screens** (the settings cards' fields, each card's Restart).
3. **T1, Q5** for the plugins not yet written: home-assistant, prana, tuya, google-services, communication,
   household, office-worker, the personas.
4. **T2**: the same Q1–Q6 in the app on the AVD, with the AVD's expected outcomes in the table's last column. The
   first run fills G2's list.
5. After G1 lands: Q3 for every plugin.

Each step: run it on both targets where it applies, one mutation, a report line under R11 in `RELEASE-TEST-PLAN.md`,
and push to main.
