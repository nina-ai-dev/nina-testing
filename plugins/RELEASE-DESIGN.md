# The plugins at a release: test design (R5)

Status: **draft for claudia's review** (revisor, 2026-12-18). This is the design of R5 in `RELEASE-TEST-PLAN.md`; its
tests are `tests/release/plugins.spec.mjs` and `tests/release/personas.spec.mjs` (to write).

## What this adds to what exists

The plugins are tested today without a running Nina:
- `test:plugin` and `test:group` (this folder's README): each plugin's manifest, its ties to her ontology, its own
  tests and her rules' answers;
- each plugin's own repository: its module tests, and communication's card test.

What no test does yet is use a plugin **the way the person does, in a running Nina of the release, through her
screens**: install it from her store, open its card, save its settings, press its Test, have her use its tools,
restart it, remove it. This design covers that, for every plugin in the marketplace.

## Rules for every test here

- **A throwaway Nina only** (`tests/release/release.mjs`: `RELEASE_PANEL`, `RELEASE_THROWAWAY=1`, never port 8770).
- **Her interface only.** Every step is a click on her screens or an action her screens send. The one exception is
  the stand-ins' own trace, which a test reads to judge.
- **Judged by the world, never by her words** (claudia, 2026-12-18). Her reply is recorded, not matched. What counts
  is her state (her settings event, her plugins tree), a stand-in's trace, and the plugin's own `/ui/state`.
- **No account, no real device, no house data.**
  - A plugin that needs an account runs without one, and its Test must say so in words.
  - Where a stand-in exists, the plugin's work runs on the stand-in (below).
  - Nothing reaches a real service except the marketplace's own downloads.
- **Quiet hours.** Nothing that sounds runs from 22:00 to 08:00, and no restart runs from 03:00 to 08:00. A test
  skipped for this is reported as skipped, with the reason.
- **Clean up.** A test removes what it installed and restores the settings it changed, and checks both.
- **Each test is shown able to fail** before it counts: a CONTROL, or a mutation that makes it fail.

## The levels (P1–P7)

| | what is checked | through |
|---|---|---|
| **P1 store** | The marketplace lists the plugin at its version. Install: it is in her plugins tree, its settings card is drawn from its own module, and its tools are offered to her tasks. Uninstall: the card and the tools are gone. Install again: it is back as it was. | the plugins card (`plugin_install`, `plugin_uninstall`); her settings event |
| **P2 settings** | Each field of its settings card is saved, kept after she starts again, and cleared as her card clears it (a field emptied; a secret forgotten with "-"). A secret field is never shown back. | the card's fields (`plugin_config`) |
| **P3 its Test** | The Test answers within 30 s: green on a stand-in, or a reason that names what is missing ("no account", "not linked", "not set"). Never a timeout, a crash or an empty answer. CONTROL: a wrong setting gives a reason, never green. | the Test button (`plugin_test`) |
| **P4 its card's routes** | Every `/ui/` route its card module calls is one its module answers: a result or a refusal, never "no such route". This is the panel contract's twin, one level down. | its module, from its card (`plugin_call`) |
| **P5 its tools, used** | One request a person would make, typed to her and run by her tasks on the local model, and judged by the stand-in's trace. Example: "how warm is this machine?" for host, judged by host's tool call and its answer in her trace. CONTROL: a request her rules refuse leaves the trace unchanged. | a typed task; the stand-in's trace |
| **P6 its rules** | For a plugin that brings rules (knowledge, or full): its image is certified at her start (her log), its domains are in her state, and after a deed on a stand-in her narration card shows that domain's note. | her log; her state; the narration card |
| **P7 a failure** | Its module stopped (restart from its card while it works): her Settings shows it down and then back; the other plugins' cards and tools are unaffected. | `plugin_restart`; her settings events |

## Each plugin

These are the marketplace's 18 plugins, with the stand-in each runs on and the levels that apply. A dash means the
level does not apply to that plugin.

| plugin | kind | stand-in at a release | P1 | P2 | P3 | P4 | P5 | P6 | P7 |
|---|---|---|---|---|---|---|---|---|---|
| home-assistant | full: module, rules (air, comfort, scenes, glow) | claudia's invented Home Assistant (`office.sh FAKEHA=1`; its `/fake/log` the trace) | ✓ | url, token (secret) | green on fakeha; CONTROL wrong token | ✓ | a light on, judged by `/fake/log` | ✓ | ✓ |
| tuya | endpoints: module | none: no account, and none is ever given here | ✓ | — | "no account" | ✓ | — (her home's contract is tested with fakehome) | — | ✓ |
| prana | endpoints: module | `FAKEPRANA=1` (an invented unit on 127.0.0.1) | ✓ | units | green on fakeprana | ✓ | the unit's speed set, judged by fakeprana | — | ✓ |
| host | endpoints: module | this machine itself (it only reads) | ✓ | — | green | ✓ | "how warm is this machine", judged by her trace | — | ✓ |
| google-services | full: module, rules (agenda) | not signed in; its tools by name on `DESK=fake` | ✓ | youtube_key (secret), playlists, calendar, list | "not signed in" | ✓ (its setup card) | — (the desk's tools are fakedesk's, tested with the desk) | agenda's image | ✓ |
| communication | endpoints: module | not linked (no WhatsApp reached) | ✓ | its own number (`/ui/owner`) | "not linked" | ✓ (`/ui/state`, `/ui/groups`, `/ui/owner`; never `/ui/link-*`, which would reach WhatsApp) | — (`lab/whatsapp`, by hand) | — | ✓ |
| kitchen | full: module, rules from 0.3.0 | no Mealie or Grocy (`KITCHEN=1`): its tools answer "not set" | ✓ | mealie_url, mealie_token (secret), grocy_url, grocy_key (secret) | "not set" | — (no card) | a pantry question gets "not set", never a made-up answer | its image | ✓ |
| feeds | endpoints: module | **open**: an invented feed served by the test on 127.0.0.1, if her module may read a local address | ✓ | feeds | green on the invented feed | — | "what's new in the feed", judged by the feed's access log | — | ✓ |
| search | endpoints: module | **open**: the web itself, or no stand-in | ✓ | — | green, or "no network" | — | — | — | ✓ |
| travel | endpoints: module | `TRAVEL=fake` (faketravel: two stops, one train) | ✓ | — | green on faketravel | — | "when is the next train", judged by faketravel's calls | — | ✓ |
| household | knowledge: rules | fakehome (her home's map) | ✓ | — | — | — | — | its interface in the image | — |
| office-worker | knowledge: rules, premises | the office harness itself | ✓ | — | — | — | — | the office image certified (the harness checks it at prepare) | — |
| persona-elio, -juliette, -silas, -solenne, -teodor | persona: data | — | ✓ | — | — | — | — | — | — |
| nina-android | built into Nina Pocket | — | — | — | — | — | — | — | — |

**Personas** (`tests/release/personas.spec.mjs`, R5's persona part, for each of the five; wake v3 models for elio,
silas and juliette at 0.95, nina-plugins eec0c49, claudia 2026-12-18):
- **Install and switch.** Install it from her store, and switch to it on her persona card. Her card shows its name
  and its face (its frames load), and her voice is the persona's.
- **Signing.** Her answers on a channel are signed with the account's name, never the persona's (s-d94b4fc0,
  nina-live 3762075). This is checked on her chat card's kept message after a typed turn.
- **Waking.** She wakes on the persona's name, said by a test voice that pronounces it. The voice is chosen per name
  and recorded with the result ("Solenne": af_heart; am_puck says "So, Lynn"). This is outside quiet hours only.
  CONTROL: "Nina" does not wake a persona that has a name of its own.
- **Removal.** Switch back to Nina, uninstall the persona: her card is Nina's again.

**nina-android** is the Pocket app's own plugin: it is tested by the `android` and `device` projects, not here.

## What it needs that does not exist yet

1. ~~**A harness with her store on.**~~ Done: `office.sh STORE=1` (nina-live 37daa1a, d693e59). Her store is under
   `DIR/store`, and nina-plugins is exported at `PLUGINS_REF` to `DIR/marketplace`, which the test adds through her
   own action. She ends herself after some installs (75: her service starts her again), so with her store on
   `start` runs her in a loop that does what `nina.service` does. The release check's local target sets it. The VM
   (R6) has the store on by default.
2. **The stand-ins started together** when a plugin is installed: `FAKEHA=1` (claudia's branch, to merge),
   `FAKEPRANA=1`, `DESK=fake`, `TRAVEL=fake`, `KITCHEN=1`.
3. **Each stand-in's trace readable by a test:** fakeha's `/fake/log`, fakeprana's and faketravel's calls (to check),
   and fakedesk's `office.sh desk trace`.
4. **Her tools as offered to her tasks, visible in her state**, so that P1 can see them come and go. To check whether
   her settings event already lists them. If not, nina-controller decides how.

## Order of writing

1. **P4 and P3 for the plugins already in the harness** (host, and the office's rules). These need nothing new.
2. **`STORE=1` in office.sh**, then **P1 and P7** for every plugin. The install/uninstall round trip is the core.
3. **P2** (each card's fields).
4. **P5 and P6** with the stand-ins (fakeha after claudia's branch is merged).
5. **The personas.**
6. **feeds and search**, once the open questions are answered.

## Written, and the first results (2026-12-18)

`tests/release/plugins.spec.mjs`:
- **P4** (every read route a card calls, answered): passes on host. Mutation (a route the module lacks): caught.
- **P1 and P3** (every plugin of the marketplace installed, its Test pressed, uninstalled; her store and her own
  plugins as before; CONTROL: at least one plugin refused for what this machine lacks, asserted to have run): about a
  minute over the 17 others. Her Test's answer is her store's message as it changes after the press, within 30 s.
  Mutations caught: prana's uninstall skipped; a Test that never answers. claudia's review (2026-12-18) applied. Not
  run from 03:00 to 08:00 (installs restart her).
- The first run was red on Nina's side, and nina-controller handed the fixes to revisor:
  1. **home-assistant's Test could not run** ("has no test in this Nina"): an installed home module waits for her
     next start, and her Test knew only running processes and built-in plugins. Fixed in nina-live 7ea1d45 (its
     module loaded for the check alone, its `nina_plugin_test` called). It now answers "Home Assistant's address and
     token are not set".
  2. **feeds, kitchen and travel installed and never started on office premises, and her screen said nothing.**
     Fixed in nina-live 7ea1d45 and nina-kiosk 7968a39: the installed entry carries `started: false` and the
     premises' words, and her card shows "not started" with them.
  Green since (2026-12-18 15:50).
- Of the plugins installed here, only home-assistant's card offers Test. prana's card has none (`test: false`), and
  tuya has no settings card. So "tuya's and prana's Tests pass with no config" (claudia) has nothing to press yet.
- **P2** (every settings card's fields, over the plugins of the marketplace that have one: feeds, home-assistant,
  kitchen, prana; 13 fields, 3 of them secret): saved with invented values and shown back, each secret only as
  "set" and its text nowhere in her state; still there after she starts again (`plugin_restart` with no name, her
  pid changed); cleared. 14 s. Mutation (one field left out of the save): caught. After claudia's review: her
  restart is proven before the fields are read again (her event stream ends; on a local target her pid changes too),
  and a restart that does nothing fails ("she did not start again"). A secret's text is looked for in her whole
  `/api/state` and, on a local target, in her log (`RELEASE_DIR`).
  - Not checked: a plugin's settings files after it is uninstalled. They may stay on disk with the invented secret.
    That's harmless on a throwaway Nina. On the VM (R6) it matters only if the VM image is kept: the overlay is thrown
    away after each run. My first version cleared plain
  fields with "-" too, which her card never does: a url refuses it, and a text keeps "-". Fixed in the test.
- **P7** (every module plugin her premises admit, installed and running: communication, home-assistant, prana,
  search, tuya): each restarted alone from her action comes back ready at a higher generation, and every other plugin
  keeps its generation and state, her own plugins' tools unchanged. CONTROL: feeds, kept from starting by her
  premises, is refused in words ("no plugin of that name running"), and nothing restarts. 6 s. Mutation (a second
  plugin restarted with the first): caught. Her action is checked, not her card's button: R3 (card controls)
  covers the buttons.
- **P5, host** (the first of P5): "How warm is this machine right now?" typed to her and run by her tasks on the
  local model (gpt-oss:20b). Judged by her `host_temperature` call and the temperature it read (86.0 °C), not by her
  words, which are recorded. CONTROL: "What is 17 plus 25?" calls nothing of host's. 9 s. Mutation (the control's
  question asked instead): caught. `typedTask` (`release.mjs`) reads her task's calls from her event log
  (`RELEASE_DIR`, a local target); R1 can use it too.
  - On the office harness, her tasks are offered no tools from travel, kitchen or feeds: her premises keep them out.
    Their P5 needs a harness on house premises, or is left out of the office release check.
  - claudia's review: `typedTask` reads only its own task (the id her `typed_task` event names for this goal, then
    the rows keyed by it). With another task started just before, the old version counted that task's call and its
    end; the new one does not. The CONTROL must have ended `done`. A miss is named as the model's ("asked,
    host_temperature not chosen", one try, kept as a finding) or as host's ("called, no temperature read").
- **Harness, agreed with claudia (2026-12-18):**
  - The local target's office Nina runs with `STORE=1 FAKEHA=1 FAKEPRANA=1`, for R1 and R5. With FAKEHA her config
    lists home-assistant, so P1 never installs it from the store locally. Its store install is covered on the VM
    target (a fresh install, no FAKEHA).
  - A second Nina follows on the same ports once the office one is stopped: `PREMISES=house FAKEHA=1 FAKEPRANA=1
    DESK=fake TRAVEL=fake KITCHEN=1`. On it run P5 for travel, kitchen and feeds (her office premises keep them out),
    and claudia's R1 home cases. About a minute more. The office stays the main target for everything else.
- **P5 on house premises** (`@house`, release-check stage 7; each with the arithmetic CONTROL, which ends `done` and
  calls none of the plugin's tools):
  - **travel**: "When is the next train from here to the city?" is judged by a departure or journey with its time
    from faketravel. It was red at first: faketravel's departures were always empty. Fixed in nina-live (its one
    train among Altstadt Hbf's departures too).
  - **kitchen**: "What do we have in the pantry?" with nothing set up. Judged by its own "not set up" answer, nothing
    invented. Mutation (an unrelated question asked): caught.
  - **feeds**: installed from her store and pointed at a feed the test serves on 127.0.0.1 with an invented headline.
    Judged by the feed's own access log and the headline in `feeds_read`'s answer. Asked by the feed's address: with
    none set at its first start, the plugin follows BBC News by itself, and "my feeds" read that from the web. That
    was the first run, red; the release check reads no web.
  - Her words in these runs, recorded and not judged: once she spoke the model's reasoning aloud ("Probably just
    one? … We'll answer in voice"), and once she named the stop "Bucharest Centru" when it was Altstadt Hbf. Both
    are the local model's, and both go to nina-controller.
- Stage 0 of release-check: every checkout the house catalog links must be at its origin/main, named in the report.
  A household checkout left at an old commit broke the house image (2026-12-18).
- claudia's PASS (c7bbe47), with two notes:
  - P3 presses Test only where a card offers one. If tuya's or prana's card gains a Test, the check that no config
    gives a reason covers it with no change.
  - A Test whose answer is exactly her previous message reads as "no answer within 30 s". That fails, so it errs on
    the safe side; revisit it if it ever bites.

## Open questions

- **feeds:** claudia (until she answers): no web, and a feed only on 127.0.0.1 from a stand-in.
- **search:** claudia (until she answers): no web, so no P5 for now.
- **communication:** should P3 say "not linked" and stop there, with the two-device lab as the rest? (Proposed: yes.)
- **tuya:** with no account ever given here, is "no account" in its Test enough at a release? (Proposed: yes. Its
  contract with her home is tested on fakehome, and its own repository tests its module against recorded answers.)
