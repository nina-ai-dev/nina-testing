# Who uses which port and emulator on Pascal

The user (2026-12-19): "There is few agents working with the emulators, so just figure out who using what." Seen
running on 2026-12-19 11:00 (`ss -ltnp`, `adb devices`, each process's DIR); an agent changing what it uses edits its
row. Pick free ports in your own block; never another agent's, never the house's.

## Emulators (adb serial, AVD)

| serial | AVD | who | notes |
|---|---|---|---|
| emulator-5554 | Pixel_7_Nina_API_36_aaos.developer | metis-releaser | the user's split, 2026-12-19 (relayed by nina-controller): "metis-releaser use Pixel_7_Nina_API_36_aaos.developer" |
| emulator-5580 | Pixel_7_Nina_API_36_nina.pero.tm | nina-controller | the lifecycle suite (scripts/lifecycle.mjs); shown to the user in the split, 2026-12-19. **The WhatsApp lab's AVD** (Nina's test number, group Pero Theia): no test sends; a plugin installed before a run (its communication) is installed again after it, and its link survives (checked 2026-12-19: linked and connected after a reinstall) |
| emulator-5562 | Pixel_7_Nina_API_36_dup_kids.aca55a | claudia | the user's split, 2026-12-19: "Pixel_7_Nina_API_36_dup_kids.aca55a - assign to claudia"; its own account; started `-no-snapshot-load -feature -Vulkan -port 5562`, Pocket 172 |
| (deleted) | Pixel_7_Nina_API_36_claudia.baseline | nobody | deleted on the user's word, 2026-12-19 ("delete the baseline AVD"): use the four lab AVDs, make no new ones |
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
| 18971, 18991, 18993, 18995, 6711 | claudia | $SCRATCH/lh/vx (house), vxo (office) | panel 18971, fakeprana 18991, fakeha 18993, fakeweb 18995, mpd 6711; stopped now (always started with these set, never office.sh's defaults) |
| 18896–18899, 6637 | revisor | ~/nina-harness/revisor-screen | panel 18897, fakeha 18896, fakeweb 18898, fakeprana 18899, mpd 6637 |
| 6600 | the system's mpd | | |
