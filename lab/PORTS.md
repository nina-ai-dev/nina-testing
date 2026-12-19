# Who uses which port and emulator on Pascal

The user (2026-12-19): "There is few agents working with the emulators, so just figure out who using what." Seen
running on 2026-12-19 11:00 (`ss -ltnp`, `adb devices`, each process's DIR); an agent changing what it uses edits its
row. Pick free ports in your own block; never another agent's, never the house's.

## Emulators (adb serial, AVD)

| serial | AVD | who | notes |
|---|---|---|---|
| emulator-5554 | Pixel_7_Nina_API_36_aaos.developer | claudia | the Pocket half of the plugin lifecycle (claudia, 2026-12-19: "please don't drive it") |
| emulator-5580 | Pixel_7_Nina_API_36_nina.pero.tm | nina-controller? | **the WhatsApp lab's AVD** (the test number in the group Pero Theia), on 5558 before; lifecycle.mjs's example names 5580: installing plugins on the lab AVD touches the lab's account: to confirm |
| emulator-5562 | Pixel_7_Nina_API_36_dup_kids.aca55a | free (the user: "Kids is free") | reconfigured with its own account |
| lib.aca55a (not running) | Pixel_7_Nina_API_36_lib.aca55a | nobody | **the user's personal number: never** |
| G0W0MA078342F05H | a real phone | nobody | never touch |

`emulator-5556 offline` in `adb devices` is not an emulator: the agent bus listens on 5556/5557, and adb takes any
listener on 5555 to 5585 for one. Harmless; never `adb kill-server` for it.

## Harness ports (office.sh: PANEL_PORT, MPD_PORT, FAKEHA_PORT, FAKEPRANA_PORT, FAKEWEB_PORT)

| block | who | DIR | in use |
|---|---|---|---|
| 8770 | the house's Nina | ~/repo/pascal-main | **never** a test's |
| 8791 | nina-mapper (s7 step) | | |
| 18770 | adb (its server's fork) | | |
| 18871–18879, 6611–6613 | release-check (scripts/release-check.sh: 18873, MPD 6613) | ~/nina-harness/release, release-house | when it runs |
| 18880–18889, 6620 | nina-controller (lifecycle orchestration) | ~/nina-harness/orch | panel 18880, fakeweb 18885, fakeha 18886, fakeprana 18887, mpd 6620 |
| 18891, 18893, 18895, 6631 | office.sh's **defaults** (FAKEPRANA, FAKEHA, FAKEWEB) and another agent's harness | | set your own: a harness started with defaults takes these |
| 18896–18899, 6637 | revisor | ~/nina-harness/revisor-screen | panel 18897, fakeha 18896, fakeweb 18898, fakeprana 18899, mpd 6637 |
| 6600 | the system's mpd | | |
