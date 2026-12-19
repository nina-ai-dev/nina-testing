# Her own agenda on a phone: to-dos, timers, notes, routines (R10 S6–S9), 2026-12-19

The user, 2026-12-19: "you covered calendar but not task timers routines notes (with recall into consequent dialogs).
everything Nina does without plugin extensions". `tests/release/agenda.spec.mjs` was changed so that S6–S9 run on a
phone with no invented desk. S5, her calendar, still needs the desk and skips on a phone. Turns are typed to her
(VOICE_TURNS=1). Her conversations are ended by her panel's own sleep (`/api/do sleep`), and the turns don't use her
name.

Two Ninas, both on Pocket 185 (nina-live 7e3045d, kiosk 757519e), plugins as installed:

| emulator | her rules | plugins |
|---|---|---|
| 5562 (dup_kids) | personality's image (the widest installed) | google-services (not signed in), nina-android; persona Juliette |
| 5580 (WhatsApp lab) | household's image and day | google-services (signed in: Nina's own account), nina-android, communication |

5562 is the final run, after the suite's fixes. 5580 is the first run, before them; its findings went to revisor and are
fixed in nina-live 3ddb4ff unless noted. Every invented to-do, timer, routine and note was taken off again. Nothing was
sent, and no plugin was uninstalled.

| case | 5562 (personality) | 5580 (household) | her calls | her words |
|---|---|---|---|---|
| S5 calendar (5 cases) | skip | skip | — | needs the invented desk (office.sh DESK=fake) |
| S6 to-do: added, read, taken off; another stays | skip: no to-do list here | fail (suite; since fixed) | 5562: home_escalate (handed on), lists "no such list". 5580: home_agenda TODO done, lists "My Tasks: buy invented batteries", REMOVE → doubted (consent) | 5580: "I've added "buy invented batteries" to your tasks." Fail: her Tasks panel was read within 5 s, and the removal waited for a yes. Both handled in the suite now |
| S7 timers: set, asked, cancelled, rung; another stays | **fail** | **fail** | 5562: home_timers SET {for_minutes: 2} → error "SET needs its when" (earlier: {minutes: 2, for_minutes: 2} → refused "asked for a while … no way to put it back"). 5580: set and query done; "Cancel the tea timer." → refused "That was their answer to your question" | 5580: the cancel refused after her own question. Fixed in 3ddb4ff. 5562: for_minutes on a countdown, sent to revisor |
| S8a notes: kept, in her Keep panel, looked up | **pass** | **pass** | memory KEEP ×2 done; the lookup from memory | "the spare key is under the invented blue pot" |
| S8b notes: forgotten by her words (F2) | known fail | known fail | — | F2, as before |
| S8c standing order: brought up next time, once; dropped | **fail** | **fail** | 5562: keep_in_mind {act: statement} → refused "Not done … is your memory's: call memory". 5580: keep_in_mind KEEP done (slot k1), but no cognition say at the next conversation | 5580: "Good morning, USER. How can I help?": the placeholder is fixed in 3ddb4ff. Household's image runs the office cognition (office_arrival/private_session), so nothing kept is brought up; the fix needs recertification and is with revisor and the user. 5562: the refusal sent to revisor |
| S8d notes: recalled in a later conversation; never-kept not placed | **pass** | fail (suite; since fixed) | 5562: memory KEEP; the panel's sleep; "Where is the invented ladder?" → memory/recall; "where is the invented red umbrella?" given no place | 5562: the ladder "behind the garage door". 5580's fail was a note S8a had already kept ("That surprises me"); S8d now keeps a fact of its own |
| S9 routines: set by voice at a moment, kept, listed, run at it, removed; hers stay | skip: no routines card | fail at the removal (fixed) | 5562: home_timers REPEAT (no routines without household: intended, revisor). 5580: home_routines PROPOSE → "Yes, keep it." armed → LIST names it → started at 19:44, its step home_timers SET "invented soup" done → FORGET doubted, then "Yes, delete it." → KEEP "I keep the routine, and it is on" (yet retired) | 5580: "Okay, I've deleted the "invented check" routine for you." The consent read as KEEP is fixed in 3ddb4ff; the case now answers its consent |

Other findings on the way:
- "Nina, go to sleep." went to home_scenes NIGHT on household's image. Fixed in nina-live f73acea (farewell).
- "That choice hasn't been processed" after a yes that had removed the entry. Fixed in nina-live 3ddb4ff.
- On a phone without household there are no routines, and a "what routines" question went to home_timers QUERY. Routines without household are intended; the misrouted question is revisor's next.
- 5562's Gemini key project had no free tier, so her voice did not start. With the user's OK, 5580's key files were copied into 5562's config, unprinted. 5562's own are kept as `files/.config/fsttm/*.orig-20261219`.
- lifecycle.mjs's `adb forward --remove-all` dropped other emulators' forwards mid-run. nina-controller has fixed it.
