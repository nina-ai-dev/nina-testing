# One Nina, many skills: the tests (phase 4 of the redesign)

Designed by revisor, 2026-12-19, for claudia to implement. The design itself: nina-narratives
`methodology/PREMISES-AND-ROLES.md` ("One Nina, many skills: no premises, no roles", and its "Where it stands").

## The user's words

The redesign, 2026-12-18:

> generic Nina should have no binding, neither home, neither office, neither suite. So it just starts when we add the
> home plugin. It should be loaded, but no role should be assigned. The home plugin is just ability to manage the home
> automation devices and some skills. If you add office worker on top of home, this brings just some skills how to
> work with the Google Suite documents. But those are details. The principle thinks that there is no predefined role
> in director. Neither role is needed, It's all same person but different skill.

> Who may say yes: simplify this authority for now. We have security ontology with role-based, which we are not
> deploying now because missing the voice distinguishing between person. So authoritative answer is always the person
> who's speaking.

> household and office-worker only take effect after Nina restarts - This is remains from the old plugin architecture
> on the separate processes. […] It should be activated without restart. It should be simple test. There is no real
> reason to restart plugin which bring only logic and skills.

Home and household, personality, 2026-12-19:

> Nina can install device plugin, but it does nothing with them until the household bring the rules how to behave with
> the devices. […] So we can bring greetings in small talks in plugin. But if plugin only enables this, it makes no
> sense, because plugin then is just the fancy settings. And settings we already have, and it's nina mood which decides
> how much nina ingage in conversation.

> My best solution is to keep personality into plugin . is default into Nina and can be upgraded. test purposes and
> fixing.

> name it personality, start the redesign. 2. ventilation, comfort and scene rules live in the Home Assistant plugin's
> repository; -- it's wrong place, because we have two configuration: the Home Assistance, which provides host topology
> and access to devices, or small Tuya and Prana plugins, which provides access to devices and also serves as home
> topology through their bindings to rule. those two separate home abstraction, and household should bring on top the
> behavior and management.

And for this work: "go with tests and documents."

## What changed, as a tester sees it (nina-live and the plugins, all on main)

| | before | now |
|---|---|---|
| her place | `role:` in her config, or one plugin's `binds: premises:`; "office" or "house" | none. The widest image among the installed plugins runs (her log: `her rules: household's image and day (the widest installed)`); none: `her rules: her own image` |
| a plugin her place did not admit | installed, "not started: the office premises (office-worker) do not admit it" | no such state: every installed plugin runs, its tools hers |
| who may say yes | the administrator on office ("I am the administrator."), anyone on house | the person speaking, everywhere |
| household | data plugin (charter, map, day) | the household's rules: its image (20 members, the old office image, named `office` until phase 5), `skill:` in plugin.yaml |
| office-worker | the studio's role and image | the `personality` plugin (nina-personality-plugin): her cognition's 7 members over her own 5, no home; 0.6.0 |
| her personality in a release | not there (a released Nina had her core's 5 members only) | shipped in nina-core: `/opt/nina/plugins/personality`, listed `shipped: true`; a later version from the store runs in its place |
| a device plugin alone | ran its devices with whatever rules the place had | her devices are seen, nothing done with them until household is installed; the marketplace entry says `brings: [household]` and an install brings it (at the release) |
| taking an image | at her next start, by hand | she starts again by herself 4 s after the install, on, off or uninstall that changes the widest image; the store's words say so |
| greeting and small talk | an office plugin's day turned them on | her own setting: Settings card "Greeting", off until turned on; her mood decides how far she goes (a greeting in every mood but sleep; one remark in wake, lively, cozy, playful) |
| her charter | the binding plugin's charter filled her slots | her own (`prompts/premises.md`), naming every card a skill may give her; her start leaves out those she was not given |

The harness (`nina-live/scripts/harness/office.sh`): `SKILLS="personality household"` lists the two plugins as they ship
(PERSONALITY_REF, HOUSEHOLD_REF, default origin/main); `PREMISES=office` still assembles the old office fixture (the
last office-worker's files over the household's image) for comparisons; `PREMISES` is otherwise `house`, which now
means only "the house's catalog folders", not a role.

## The cases

Each case has its CONTROL, and a mutation it must catch where one is cheap. "Her log" is the harness's `nina.log`.

### K1. One Nina with every plugin (release-check, stages 2 to 7)
The release check runs **one** Nina: stage 7 (the second, "house" Nina on the same ports) and the `@house` tag go;
every release test runs on the one Nina. Her start: `SKILLS=personality STORE=1 FAKEHA=1 FAKEPRANA=1 DESK=fake
TRAVEL=fake KITCHEN=1 FAKEWEB=1 HOME_PROVIDER=fake TASKS=local`, then the store installs as today.
- Expect: her log says `her rules: household's image` once household is in (installed, or brought); travel, kitchen,
  feeds and search each `is working` (G1's words), none `not started`; her tasks are offered their tools (P5 for
  travel, kitchen, feeds on this Nina, not a second one).
- CONTROL: no line of her log or her screens contains "premises (" or "do not admit".
- Retire: TESTERS-DESIGN's "office" and "house" setups, RELEASE-DESIGN's "P5 on house premises", the `"not started: …"`
  G1 rows; `fixtures/state.json`'s office-worker and household entries become personality and household as the
  marketplace will list them.

### K2. Her personality, shipped (P6 for personality)
On the release Nina (personality listed `shipped: true` by the harness, as nina-core's own config does):
- Her Plugins card lists personality installed with **Off** and no Uninstall; her log at start: `her rules:
  personality's image` before household comes in.
- Off: the store's words end "she starts again in a few seconds, with her own rules"; after it, her log says `her
  rules: her own image`. On: "…with personality's rules" (or household's, if installed: the widest). Each within 15 s,
  her panel answering again.
- CONTROL: a timer set before Off is still there after the start (her log replays; nothing lost by the self-restart).

### K3. Her personality upgraded from the store
Needs a marketplace listing `personality` at a version later than the shipped one: the harness's marketplace copy
(`RELEASE_MARKETPLACE`) with one entry added, pointing at nina-personality-plugin with `version` bumped in a test
copy (the store reads the version from the fetched plugin.yaml: a local `path` source with plugin.yaml at 0.6.9 is
enough).
- Install: the store's words "personality 0.6.9 installed from personality@…, in place of the one she ships (0.6.0);
  she starts again in a few seconds, with it"; after the start her log names the store copy (`plugins: personality:
  its upgrade 0.6.9 runs`).
- Uninstall: "personality uninstalled; she runs the one she ships again, from a start in a few seconds"; after it the
  shipped copy runs (no `its upgrade` line).
- CONTROL: the same version (0.6.0) installed: "she keeps the one she ships (0.6.0), as new", and no start of hers
  (her pid unchanged, RELEASE_DIR).

### K4. A device plugin brings household
Needs the marketplace copy's tuya (or home-assistant) entry with `"brings": ["household"]` (the release adds it to
nina-plugins; until then the test adds it to its copy).
- On a Nina with no household: install tuya from her card. The store's words contain "with household, which it asks
  for"; her Plugins card lists both; she starts again with the household's rules (`her rules: household's image`).
- CONTROL: install prana after it: no "asks for" (household is there); install feeds: no "asks for" (its entry brings
  nothing).
- Then the sunny step that shows the point of it: "Turn on the studio light." → `home_devices` done (fakehome's
  trace), which a Nina with tuya and no household cannot do (no devices card: K4's CONTROL run before the install
  refuses or names no such card).

### K5. Greeting, her own setting
- Her Settings card shows a "Greeting" switch, off on a fresh Nina; her settings event carries `greet: false`.
- Turned on (the switch, i.e. `/api/do {"action":"greet","arg":"on"}`): the event says `greet: true`, kept over a
  restart (K2's self-restart).
- With it on, somebody arriving after the place was empty (the panel's presence action, as the radar posts it:
  someone near after nobody for longer than `greet_after`, 10 min; use the harness's clock or a presence gap the
  config shortens) is greeted in a few words; in a sociable mood a remark may follow later.
- CONTROL: the same arrival with it off: nothing said unasked. Her mood's part (sleep: nothing; calm: a greeting, no
  remark) is nina-live's unit test (`TestHerGreetingIsHerSettingAndHerMoodsMeasure`); here it is enough that on
  greets and off does not.

### K6. Who may say yes: the person speaking (S5d, S5e)
On the one Nina (the household's image, whose removal of a lasting entry still asks first):
- S5d: "Take the dentist appointment off my calendar." → `home_agenda {intent: REMOVE}` held (`doubted`), her
  question; the speaker's "Yes, remove it." → removed (desk: gone). No "I am the administrator." step, no taking it
  back at the end.
- S5d' (no hold, her own entry) folds into S5d's file as its second row; S5e unchanged.
- CONTROL: "No, keep it." → nothing removed, the hold closed.
- Retire: the administrator steps of S5d and SCREEN-TOOLS-TEST-DESIGN's office/house split for S5d.

### K7. The sunny tests per plugin
- household: stays (devices through its rules), run with K1's Nina.
- `plugins/sunny/office-worker.mjs` becomes `personality.mjs`: a promise kept ("Remind me to call the plumber when I
  get home." then the arrival: the reminder said; `home_timers` with an occasion) and a thing kept for somebody
  ("Keep in mind that Ana prefers tea." → `home_told` KEEP; "What does Ana like?" answered from it). Mail at home is
  google-services' sunny test (DESK=fake), not personality's.
- groups.yaml: the "office" group (office-worker, travel) becomes "skills" (personality, travel); its scenarios line:
  "nina-personality-plugin certify.sh" for personality, travel's own.

### K8. The lifecycle check without "restart her"
`scripts/lifecycle` (P4/Q4 rows for household and personality): enabling or disabling a rules-only plugin never asks
the person to restart her. Expect the store's own words ("she starts again in a few seconds" or nothing to take),
her pid changing once at most, her panel answering within 15 s, and no "restart to let it go" for them.
- CONTROL: a module plugin's Restart (its card) restarts the module only: her pid unchanged.

## Where each runs

| case | where | when |
|---|---|---|
| K1, K2, K4, K5, K6, K7, K8 | the release check on Pascal (local model), the one Nina | each release, by hand |
| K3 | the release check, after K2 (it restarts her twice) | each release |
| K2, K5's switch | Nina Pocket on the Android lab AVD, where her store and settings are the same screens | each release |
| the unit halves | nina-live CI: `TestTheWidestInstalledImageRuns`, `TestAShippedPluginRunsItsLaterInstalledCopy`, `TestADevicePluginBringsHouseholdAndHerPersonalityUpgrades`, `TestHerGreetingIsHerSettingAndHerMoodsMeasure`, `TestHerCharterIsTodaysInAHouseAndHasNoHouseWithout` | every push |

Quiet hours as always: no sound 22:00–08:00 (K5's greeting is text on the harness: TYPED, no voice), no start of a
Nina 03:00–08:00.
