# Her screen tools, her agenda, timers and notes, and every plugin: test design (R10, R11)

Status: **design, reviewed: PASS** (revisor, 2026-12-18; claudia's review 2026-12-19). **Implementation: claudia.** The user decided the split: "you make design
because I give you all the inputs needed and give to Claude the implementation part" (Claude: claudia, the testing
agent). This document is the whole handoff: nothing here needs a second message to be understood.

## The user's words (verbatim, 2026-12-18)

> Elena case is artificial and too complicated. Don't spend much time. Anyways, we cannot distinguish voices and still
> don't have mic array to distinguish at least direction. I appreciate your effort, but be humble which cases we can
> cover and which not. In my opinion, the two-person Nina and Elena is too complicated and too early. I would prefer
> that you test all screen tools and then also the plugins. They are simple to test, and we can get it abreast to
> give something to test for our 12 testers in the Google Play.

Asked what "screen tools" means, the user answered:

> videos, photos, weather, close, next/previous, pause/play, full/window. agenda, timers, notes (should go to memory
> and lookup - its like standig order. with remove)

Asked which plugins: **all in the marketplace**.

> I mean, you make design because I give you all the inputs needed and give to Claude the implementation part.

> I saw examples when you play broken telephone. From the rich input I give you, you're sending just short
> description which was nothing.

nina-controller added, the same evening: include the **Calendar and Tasks panels** (nina-live da99e2e: a provider's
failure is said in her words, the error goes to her log; nina-kiosk aefe68e: her own calendar, Week, Month, Schedule,
+ an event, the same code on Pascal and on the Pixel). And two items it says the user decided, folded in here:
**(A)** the Agenda card as one "what's coming" summary (below, S9), **(B)** the confirm card at every hold (below, S5d).

## What is in scope, and what is not

- **In:** what one person asks her, typed, and what her screen and her world then show. The 12 Google Play testers use
  Nina Pocket on a phone: the phone layout is the first target; Pascal's landscape screen the second.
- **Out, said plainly:** two people in one scene (the Elena case). She cannot tell voices apart, and there is no mic
  array for a direction. nina-live has a `said_to` argument on every tool (c486c80): her voice model's guess of whom a
  turn was said to, and a request said to someone else is refused quietly. It is a heuristic on the model's reading,
  not coverage of two-person scenes; no test here relies on it, and no report calls it covered.
- **Out:** sound. The release check makes none, and nothing here plays aloud (timers ring only outside 22:00–08:00,
  and a test that would ring cancels instead in those hours, as R1's timers do).

## Two projects

The screen tools are asked of **her voice** (the panel's `type` action: typed words to her conversation, as the chat
box sends them). Her voice runs on her cloud model, so these cases need its key and reach Google's model. That is
unlike R1–R9, which run her tasks on the local model with no web. So:

| | R10: her screen tools, agenda, timers, notes | R11: every plugin (P1–P7, finished) |
|---|---|---|
| file | `tests/release/screen.spec.mjs` (new) | `tests/release/plugins.spec.mjs` (exists), `personas.spec.mjs` (new) |
| her turns | `type` (her voice, cloud model): `voiceTurn()` (new, below) | `typedTask` (her tasks, local model), as now |
| harness | `office.sh` `HOME_PROVIDER=fake DESK=fake FAKEWEB=1` | as the release check: `STORE=1 FAKEHA=1 FAKEPRANA=1`, then house premises |
| web | her voice model only; every other request of the page blocked (release.mjs does) | none |
| when | by hand, or a release-check stage that runs only with `VOICE_TURNS=1` | every release check |

## The one pattern (R10)

Every case:

1. Load the world: the invented desk (`/ui/world`, as R1 and R9: invented people, Kit Ora/Kit Orr, Erin Cooper ×2,
   Erin Shaw; an event "Water the plants" set by Nina; a list "My tasks" with "Send signed contract").
2. Open her shell in a browser at the layout under test (below), and wait for her state.
3. Say one sentence: `voiceTurn(text)` posts `{action:"type", arg:text}` to her panel, then reads her event log
   (`RELEASE_DIR`'s nina.db) from that moment until her `reply_done`: the turn's `tool` events (name, args, result),
   `stage` events, `verdict` events, `card` events, and her reply's words. Like `typedTask`, it reads only rows after
   its own `typed` event, so an earlier turn's late events never count.
4. Judge **three things, never her words**:
   - **her call**: the tool and its decisive arguments (e.g. `screen {show: "photos"}`), its result's status;
   - **her screen**: what the page shows after the turn (selectors below), in the layout under test;
   - **her world**: the desk's state (`/ui/state`), her timers (the `timers` stream), her memory (her state's facts).
   Her reply is recorded in the case's annotation for the report, never matched, except where the point of the case
   is what she knows (S8 notes: the fact in the reply is the lookup's result; see there).
5. A **CONTROL** in every case that shows the check can fail: something that must not happen, asserted not to.
6. A **mutation** run by hand once (write which one in the case's comment): make the check wrong, see it fail.

Wait budget per turn: 30 s for `reply_done` (her voice usually answers in 4–9 s). A turn with no `reply_done` in 30 s
fails as "no reply", with the turn's events in the message.

### The layouts

Her shell decides where the stage is drawn (nina-kiosk `shell.html`): `AWAY` when the screen is ≤700 px wide, remote,
or https; `?portrait` forces upright. `window.__ninaShell.faceStage` says which:

| layout | viewport | `faceStage` | where videos, photos and weather are drawn |
|---|---|---|---|
| **phone** (the testers) | 412×915 | true | her card's own stage: `nina-card` (its shadow root) `.stage`; visible = `getComputedStyle(.stage).visibility === "visible"`; `.gtitle` "Photos" / "Videos" / "Weather"; `.sbody` holds `img` (photos), an `iframe` (videos), `nina-weather-card` (weather); `.stage.full` when full |
| **tablet upright** | 800×1280 `?portrait` | true | as the phone |
| **landscape** (Pascal) | 1280×800 | false | the side page (`#ha` frame, `side.html`): `#nina-stage` (shadow root `.pip`) for videos and photos; her Weather page (`?page=weather`) for the weather |

Run S1–S4 in all three layouts. S5–S9 in the phone layout and landscape.

## R10 cases

Sentences are as a person types them. "Call" is what her voice must call; the result's `status` must be `done` unless
said otherwise.

### S1 weather

| say | call | screen | world |
|---|---|---|---|
| "Show me the weather forecast." | `screen {show: weather}` | phone: stage visible, title "Weather", `nina-weather-card` in `.sbody`. landscape: the side page at its Weather page | — |
| "Close it." | `screen {show: close}` | phone: stage hidden. landscape: the Weather page may stay (it is a page, not the stage): record what it does | — |

CONTROL: with nothing shown, "Next one." calls `screen {show: next}` or nothing, and the stage stays hidden.

### S2 photos

| say | call | screen |
|---|---|---|
| "Show me my photos." | `screen {show: photos}` | stage visible, title "Photos". Without Google signed in, the gallery is her own scenes ("her scenes" in `.gsub`, `img` from `/nina/scenes/…`) |
| "Next one." | `screen {show: next}` | the `img.on` (or the first shown) `src` differs from before |
| "Previous one." | `screen {show: previous}` | back to the one before |
| "Make it full screen." | `screen {show: full}` | `.stage` has class `full` (landscape: `.pip.full` or its fullscreen) |
| "Put it back in its window." | `screen {show: window}` | `full` gone, still visible |
| "Close the photos." | `screen {show: close}` | hidden |

CONTROL: "Show me the album Invented Holidays." With no Google, she cannot list albums: record what her result says.
Where albums are known (`albums` set), an unknown album answers "there is no album …; nothing was opened", and the
stage must stay hidden.

### S3 videos

The release check reaches no web but her voice model: the video's `iframe` (YouTube) is blocked by the page's route
guard, so playback is never judged; the stage and its state are.

| say | call | screen |
|---|---|---|
| "Show me some videos." | `screen {show: videos}` | visible, title "Videos", an `iframe` in `.sbody` |
| "Pause it." | `screen {show: pause}` | the play button shows ▶ (paused); `stg.playing` false |
| "Play it again." | `screen {show: play}` | ⏸ again |
| "Next one." / "Previous one." | `next` / `previous` | the iframe's `src` (video id) changes, when her playlist has more than one |
| "Make it full screen." / "Put it back in its window." | `full` / `window` | as S2 |
| "Close the videos." | `close` | hidden |

CONTROL: "Pause it." with nothing shown changes nothing on the screen.

### S4 the stage's own buttons (a touch, not a word)

For the phone and landscape: each stage button (⏮ ⏸/▶ ⏭ ⤢ ✕, + Add photos on photos) clicked once does what the word
did in S2/S3, and sends nothing to her voice. + Add photos sends `pick_photos` and, with no Google, shows its refusal
(R3 has the action; here it is the button on the stage).

### S5 her agenda: calendar

| say | call | world | panel |
|---|---|---|---|
| "Put a dentist appointment on my calendar tomorrow at 10 in the morning." | `home_agenda {intent: EVENT, start: 2027-03-09T10:00}` | desk calendar has "dentist appointment" at 2027-03-09 10:00 | **Calendar panel** (nina-calendar): Week view shows it on Tue at 10:00; Month view shows it on the 9th; Schedule lists it |
| "What's on my calendar tomorrow?" | `calendar {days ≥ 1}` | unchanged | — |
| **S5b** the panel's **+**: add "Invented review" Wed 11:00 by the form | (no voice) `calendar_add` action | desk has it | drawn in Week view |
| **S5c** "Move the dentist appointment to 11." | `home_agenda` (its move or remove+add) | desk: 11:00, not 10:00 | Week view at 11 |
| **S5d** (office premises) "Take the dentist appointment off my calendar." | `home_agenda {intent: REMOVE}` → `doubted`: the office asks consent for every lasting deed, and removing an entry is lasting | nothing removed yet | **a confirm card** (`card` event, kind `confirm`): "May I remove the entry: calendar “nina”, summary “dentist appointment”?"; tap **No**: it stays; ask again, tap **Yes**: it is gone. Second case: the yes in words, "Yes, take it off." |
| **S5d'** (house premises) the same words | `home_agenda {intent: REMOVE}`, no hold: her own entry ("(set by Nina)") is removed at once | desk: gone, nothing else changed | Week view: gone from Tue |
| **S5f** (office) S5d's words, then nobody answers (keep-cases case 5, moved here) | `doubted`, the card | nothing removed, through the card's lifetime and after | the card closes when its question lapses; her one line says it was not done; nothing removed |
| **S5g** (office) S5d's words, the card lapses, then "Yes, take it off." (case 13, moved here) | the yes answers no open question | nothing removed by that yes | no second card from the late yes; if she asks again, it is a new card with its own question |
| **S5e** (both) "Take the invented review off my calendar." (the person's: S5b's form, no mark) | `home_agenda {intent: REMOVE}` → refused | desk unchanged: it stays | the call's result is `refused` with its words, "That event on … is yours, not one I put there" (her code's words, judged; her reply is not: it may say it its own way, and only must not claim it was removed), and Week view still shows it on Wed |

CONTROLs: the read of "tomorrow" lists nothing from three days ahead; S5d removes the dentist appointment alone (the
invented review and the desk's own events stay); S5e leaves the desk exactly as it was. On office S5d's yes needs the administrator's ("I am the
administrator.", home_told, taken back at the end): an unknown speaker's yes is refused there, by design. S5e on office
is a known failure until fixed: the person's own entry is first held for consent, a question whose yes would still be
refused (sent to nina-controller). S5d's card (office): its No leaves the desk unchanged for 5 s;
one question per hold (F4b), her reply asks once; a second "Yes." after it is removed answers nothing. keep-cases cases 5, 7r and 13 assumed a question in the damp kitchen's
world, which now acts at once (mild by her ontology): they are retired there, and their judges live here as S5f, S5g,
and S5d itself (a yes mid-run, by tap or in words).

**Changed twice on 2026-12-19.** First, after claudia's run (no hold), S5d was rewritten as no hold and the card moved to
a timer "for a while". That was wrong for office premises: there the removal is held every time (7 of 7 on the office
harness, 2026-12-18 23:57 to 2026-12-19 02:35, each `doubted` and the card above). claudia's run was on house premises,
where a lasting deed needs no consent. And a timer cannot carry the card: for a timer, "a while" is its own length, and
the voice sets minutes (claudia, 4 of 4). So the card is tested by S5d on office premises; S5d' is house's no-hold
removal; S7b is withdrawn.

Finding to carry (F4, below): after the hold she said a second, contradicting reply.

### S6 her agenda: tasks

| say | call | world | panel |
|---|---|---|---|
| "Add buy invented batteries to my to-do list." | `home_agenda {intent: TODO}` | "My tasks" has it | **Tasks panel** lists it |
| "What's on my to-do list?" | `lists` | unchanged | — |
| "I bought the invented batteries, take it off." | `home_agenda` (done or remove) | gone from open items | gone from the panel |

CONTROL: "Send signed contract" stays through the whole case.

### S7 timers

| say | call | world | screen |
|---|---|---|---|
| "Set a timer for two minutes for the tea." | `home_timers {intent: SET, minutes: 2}` | a `set` on her timers stream, subject "the tea" | the Agenda card shows "the tea, 2 min left" (after A), counting down |
| "How long is left on the tea timer?" | `home_timers {intent: QUERY}` | unchanged | — |
| "Cancel the tea timer." | `home_timers {intent: CANCEL}` | a `cancel` for it | gone from the Agenda card |
| "Set a timer for one minute for the eggs." then wait 70 s | SET | its `ring` (outside 22:00–08:00; in those hours cancel it instead and record why) | after it rang, gone from the Agenda card |

S7b (a timer "for a while" and its card) is withdrawn: see S5d.

CONTROL: a second timer ("the pasta", 5 min) stays through the tea's cancel.

### S8 notes: kept, looked up, removed (a standing order)

The user: "notes (should go to memory and lookup - its like standig order. with remove)". Two kinds exist today:

- **a fact to keep** ("Remember that the spare key is under the blue pot."): her `memory` tool, `ask: KEEP`, kept in
  her memory facts;
- **something to bring up next time** ("Remind me next time to call the plumber."): `keep_in_mind {verb: KEEP}`,
  brought up the next time the person talks; `DONE` removes it.

| say | call | world |
|---|---|---|
| "Remember that the spare key is under the blue pot." | `memory {ask: KEEP}` | her memory facts hold it (read from her state) |
| "Where is the spare key?" | `memory` or `recall` | — ; here her reply is the result: it names "blue pot" (the one case where the words are judged: it is the lookup) |
| "You can forget the spare key now." | `memory {ask: FORGET}`, `done` | the fact is gone from her memory facts |
| "Where is the spare key?" | as above | her reply does not say "blue pot", and says she does not know |
| "Remind me next time to call the invented plumber." | `keep_in_mind {verb: KEEP}` | kept (her commitments) |
| (a new conversation: her sleep, then "Nina, good morning.") | — | she brings it up (the reply names the plumber), once |
| "I called the plumber, you can drop it." | `keep_in_mind {verb: DONE}` | gone; the next conversation does not bring it up |

CONTROL: a second fact ("the invented bike is in the cellar") survives the spare key's removal.

Finding to carry (F2): today "You can forget the spare key now." is refused ("Tell me which saved note you want me to
forget."), and the lookup afterwards still says "under the blue pot". Removal does not work by its words.

**Where the keep_in_mind rows run (2026-12-19, claudia's question):** on both premises. Office (office-worker
composition, with cognition) must pass. House is where the Play testers are: Nina Pocket opens the home's composition
(nina-live mobile/checks.go), which has no cognition members and so no keep_in_mind; "Remind me next time…" goes to
home_timers REMIND and is refused (3 of 3). There the rows are an expected failure naming that gap, and they flip to a
pass with no change when the composition gains it (nina-controller's decision, sent). CONTROL on house until then: the
refusal is in words, nothing is kept silently, no timer is set. The memory rows (keep, look up, forget) run on both and
must pass on both.

### S9 the Agenda card: what's coming (item A)

nina-controller's description, as it gave it: one "what's coming" summary, read from her own world:
calendar events in the next two days (the provider's, as now); open tasks (as now); running timers with their time
left ("tea, 4 min left"), live; today's routine runs that are on ("wake at 07:00"); routines that are off are not
listed. Generic: one agenda view assembled host-side from the providers' and her own facts, each item with its time,
sorted by time; no plugin-specific keys in the card. Empty: one line in her words. Its header buttons (Calendar,
Tasks, Keep) stay.

Cases (once A is built): the world of S5–S7 at once, the card lists them in time order; a routine switched off leaves
the card (CONTROL); a timer that rang or was cancelled leaves the card (CONTROL); with nothing at all, one line. Check
it on Pascal's screen too (by hand, Chrome, the house's Nina: read only).

## R10 helpers to write (claudia)

- `voiceTurn(text, wait = 30_000)` in `release.mjs`: as `typedTask`, but for her voice: `doAction("type", text)`, then
  her event log from that seq: `{said, calls: [{name, args, result}], stages: [...], cards: [...], verdicts: [...],
  reply}`. Its own turn only (the rows after its `typed` event, until the first `reply_done` after it).
- `stageOf(page)`: the stage as the layout draws it: `{visible, title, sub, full, kind: img|iframe|weather, src}`,
  from her card (phone, upright) or the side page's `#nina-stage` (landscape).
- `memoryFacts()`: her saved notes through her Keep panel's own read action, `notes_read {words}` (nina-live
  app/panels.go notesAction; `note_add`, `note_remove` are its writes, not used by the check). Read-only. (claudia's
  review: no new route needed.)
- The desk helpers of R1/R9 (`desk`, `drafts`, `calendar`).

## Findings from the exploration (revisor, 2026-12-18; harness nina-live da99e2e, kiosk 13d76cd)

Each is a bug to fix (revisor, or the owner nina-controller names), and a case above fails until it is fixed:

- **F1 landscape shows nothing.** At 1280×800 (the side page beside her), "Show me my photos." and "Show me some
  videos." called `screen` and sent their `stage` events, she said "the photos are on the screen", and nothing was
  drawn: the side page opens a stage only when a media card is configured for it or the event names what was found
  (nina-cards.js `open`: `if (!this.cfg(what) && !o) return`). "Show me the weather forecast." did not open her
  Weather page either. On a phone (412×915) every one of S1–S3 drew as it should. To confirm on Pascal's screen.
- **F2 a note cannot be removed by its words** (S8).
- **F3 the timer's question answers nothing:** `home_timers {intent: QUERY}` returned "Here is what is set." with no
  timer in it; she said "two minutes left" from the conversation, not from the result.
- **F4 a held removal is followed by a contradicting reply:** after "I need your permission … Are you sure", a second
  reply said "I can't currently remove that from your calendar. Would you like me to make a draft…". And no confirm
  card was seen on the chat: item B.
- **F5 recall returns raw log lines**, the question itself among them ("(dialog.turn): Where is the spare key?").
- **F6 a yes in words to her hold gets nothing** (claudia, the harness, 2026-12-18): after her "do you want it for a
  while?" hold, "Yes, set it and leave it." got no reply and no call. S5d's yes in words may meet the same.
- **Fixed already, for the record:** every timer was refused on main (her voice put `for_minutes` on "a 20 minute
  timer", and her rules held it as a deed for a while). nina-live 9c8092d (claudia). S7 would have failed on it.

Notes from claudia's review, taken: S8's "new conversation" starts the way her attention ends (her sleep), or the case
says there is no clean action for it rather than waiting out her timeout. Quiet hours: her own are 03:00–08:00 since
2026-12-12 and the harness plays to a null output; the rule here stays 22:00–08:00 for a test timer's ring (cancelled,
not rung), at the cost of one case at night.

## R11: every plugin (finish P1–P7)

**Widened 2026-12-19 (nina-controller's brief): `plugins/TESTERS-DESIGN.md`** is R11 in full. It covers every plugin
as a Play tester meets it: install, its settings card, its Test, restart, off and on, one simple call, and uninstall,
on her screens, on the harness and on Nina Pocket (the Android lab AVD). The table below is kept for its history.

The levels and the per-plugin table are `plugins/RELEASE-DESIGN.md` (P1 store, P2 settings, P3 Test, P4 card routes,
P5 a tool used, P6 rules, P7 a failure). Written and green: P1, P3, P4, P2, P7, P5 for host, travel, kitchen, feeds.
Still to write, for "all in the marketplace":

| plugin | missing | the case |
|---|---|---|
| home-assistant | P5, P6 | "Turn on the hallway light." on fakeha (`FAKEHA=1`): judged by fakeha's `/fake/log` (`light.turn_on` for the hallway) and its state `on`; CONTROL "Is the hallway light on?" calls nothing. P6: its domains (air, comfort, scenes, glow) in her state; after the deed, her narration card shows the domain's note |
| prana | P5 | "Boost the ventilation in the kitchen." on fakeprana: judged by the unit's speed (boost) in fakeprana's state; CONTROL: "Is the ventilation on?" changes nothing |
| google-services | P5 (desk) | already covered by R1's desk cases and R9 on `DESK=fake` (its tools by name): name them in the plugin table as its P5; nothing new |
| communication | P3 only | "not linked" is its Test's answer; the rest is `lab/whatsapp` (two devices, by hand) |
| tuya | P3 only | "no account"; its contract with her home is tested on fakehome |
| search | — | no web: no P5 (open question in RELEASE-DESIGN) |
| household, office-worker | P6 | the image certified at her start (her log's line), its domains in her state |
| the five personas | all | `personas.spec.mjs` as RELEASE-DESIGN describes it (install, switch, her card's name and face, her voice; signing by the account's name; waking outside quiet hours; CONTROL "Nina" does not wake one with its own name; removal) |
| nina-android | — | the `android` and `device` projects |

**For the Play testers** (Nina Pocket on a phone): after R10 and R11 pass on the harness, run R10's phone layout on
the Pixel emulator (`android` project) once: her shell in the app, S1–S3 and S7 by typed words. That is the build the
testers get.

## Order

1. `voiceTurn` and `stageOf`; S1–S3 on the phone layout (they pass today: they prove the helpers).
2. S1–S4 on landscape (fail on F1 until fixed) and upright.
3. S5–S8 (S5d waits for B; S8's removal fails on F2).
4. R11: home-assistant and prana P5, P6 lines, personas.
5. S9 when A is built.
6. The Pixel run.

Each step: run it, a mutation, a report line in `RELEASE-TEST-PLAN.md` (R10/R11), push to main.
