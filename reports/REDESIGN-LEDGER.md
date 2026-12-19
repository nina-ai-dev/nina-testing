# Personality in a plugin: the redesign under one test (ledger)

The user, 2026-12-19: "Okay, all attention on new design with split personality in plugin. Claude will be testing, and
you coordinate with revisor. Your test was committed just in time. So now we can change architecture and rerun the same
test."

The test: scripts/baseline.sh (npm run baseline): lifecycle Q1-Q6 per marketplace plugin (harness and emulator), then
the release screens on the phone. Design: nina-narratives methodology/PREMISES-AND-ROLES.md (revisor). Each step:
revisor lands it, claudia reruns, nina-controller diffs the tables (a red is routed back before the next step).

| step | what changed | commits | lifecycle | one call (Q5) | phone screens | diff vs the row before |
|---|---|---|---|---|---|---|
| 0 | after revisor's steps 1-7 (widest image, household image, personality 0.6.0, greeting, charter, no "not started", shipped + brings: most landed before this run), office-worker still listed | nina-live e7bf9b8, Pocket 174 | 14/14 | 8/14 (T1 x5, office-worker) | 9 pass, 12 FAIL, 32 skip | (BASELINE-2026-12-19-lifecycle.md) |
| 0a | T1: plugin reads to her voice | nina-live a86abd9; host bb986ee, tuya a715a13, kitchen 1b1813a, travel 6d56e1e | 3/3 (harness) | host pass; tuya, kitchen wait for releases | | host green |
| 0b | releases + marketplace (claudia, the user OK'd each): host v0.4.1, tuya v0.6.3, travel v0.3.1, kitchen v0.4.1 (release/0.4); personality 0.6.0 listed, office-worker retired, brings: household on tuya/prana/ha; T9 fix (kiosk fa4b291); T10 was the test (7 workers on one Nina; workers 1, cb1ec2d) | nina-plugins 7670217 | (row 1 measures it) | | | |
| 0c | household image renamed (office -> household; household_director; v-ded189e11a1f, golden line 'ded189e11a1f nina-core with nina-narratives 9a448f7'); core b25ce040072a and personality v-1fa01df01646 unmoved; household 0.3.0 to pin 83d7458 (the marketplace had 0.2.0 9c2f1f8: row 1's home regression) | nina-household-plugin ed32550 83d7458; nina-live d00c1ec | (row 1 rerun measures it) | | | |
| 0d | compat + follow (the user: older Ninas keep working; plugins upgrade with her): a refused image costs only its own rules (94fd801); versions-aware install, follow-at-start, replaced_by (b41527b; digest 645b50623250); shipped plugin on the store view (b41527b, kiosk f7d9083 3648535); prana fix in household's image (bb5f892, v-e10037190933); T1 live reads (2deae3b) | nina-live 6ba9400; household bb5f892; kiosk 3648535 | (next row) | | | |
| 0e | G3 the computer baseline on nina-live 6ba9400, listing a03960b (household 0.3.0 at bb5f892 under versions): household, home-assistant, host, prana, K4 (bring, her rules = household's image and day, CONTROL, home request), K8 (rules-only off/on, no restart asked), K7 personality: pass; tuya, kitchen blocked (no Smart Life, no Grocy on a harness); household's Q5 a suite regex (her honest 'no rooms' with no provider), fixed | reports/baseline (this run) | G3 PASS | | | |
| 0f | the user's requirement on a phone (emulator-5580): 175 (an older Nina) installs office-worker 0.5.0 from the listing's top level: installed, but 'The image office-worker brings is uncertified. Home controls are disabled.' (175's ~/catalog never expanded: metis-releaser's 0bdca99, so no older phone has certified plugin rules); then 180 installed over it: 'plugins: followed her: installed personality; installed household; uninstalled office-worker (retired)', she starts again by herself, 'her rules: household's image and day' | Pocket 180 (nina-live 3f1e384) | follow PASS; older phones: no certified home rules from any plugin (pre-existing) | | | |
| 0g | G5 the phone baseline on Pocket 180 (emulator-5580, after the follow): nina-android, communication, search, travel, persona-elio, personality (memory KEEP), K4 bring + CONTROL pass; REGRESSED vs 175: google-services (calendar question -> home_agenda refused), feeds (news handed on, refused) with household's image bound -> revisor; screens 16 pass 5 fail (S2/S4 photos stage, T2 search CONTROL; as on 175) -> claudia | Pocket 180 | G5 OPEN: 2 regressions | | | |
| 0h | 92b02f8: computer all green (household, ha, host, prana, personality, K4 all four parts; tuya/kitchen blocked by no account). Pocket 184: nina-android, google-services (calendar read first pick), communication, search, travel, persona-elio, personality pass; feeds FAIL (news handed on, refused; reads offered, no second call; no invention) -> revisor first-pick fix; screens 16 pass 3 fail (S4 x3: kiosk 757519e not in 184) | 92b02f8, Pocket 184 | G3 PASS; G5 1 open (news) | | | |
| 0i | Pocket 185 (7e3045d, kiosk 757519e): nina-android, google-services, communication, search, travel, persona-elio, K4 pass; feeds FAIL (escalate's new words absent on the phone: home_escalate 693 chars as on 180; 'the feeds plugin has stopped' said falsely); personality FAIL (keep_in_mind refused, then memory refused by the gate's clarify: same words, two deeds); screens 18 pass 1 fail (S2 tablet: 'Next one.' -> home_scenes NIGHT, invented evidence, rejected) -> revisor | Pocket 185 | G5 OPEN: news, keeping | | | |
| 0j | Pocket 193 (nina-live 8a0001b, kiosk 84ba74a) on emulator-5580, G5 (baseline.sh phone, cae42bf): lifecycle 9 of 9 with no FAIL, Q5 8 pass (search's one call passes: on 192 no call; feeds, personality pass); screens 28 pass 4 fail: S9 (realGuard: left changed, as on 192), S7 ('How long is left on the tea timer?': no home_timers call), S1 ('Close it.' with the weather shown: home_devices SHUT, not screen close), S3 (videos: a predicate timed out); S7, S1, S3 re-run alone on the same build: 8 pass (flaky, not failing twice); S8a, S8d, S2 of 192 pass | Pocket 193 | G5: no failure that repeats against 192; S9 open; S7, S1, S3 flaky | | | |

Revisor's steps (all nina-live unless named), and what a test should see:
1. 29efca2 widest installed image, no role/place gate: "her rules: X's image and day (the widest installed)"; no "not started: ... premises".
2. 12bffed + household afca123 (0.3.0): household carries the 20-member image: "her rules: household's image".
3. 06e26da + personality 60448e4/afe0122 (0.6.0): personality alone has timers and music, no devices card.
4. e3f7eea + kiosk ac1cac7 + personality 728aa43: Greeting switch on Settings, off by default; `greet` in her settings event.
5. 97d2ca7: her own charter names every card: with household she knows home_devices/home_air/home_scenes.
6. kiosk 04c1881: no "not started" pill on the Plugins card.
7. 3eb8c61 + 78ed323: personality shipped (store upgrade in its place, uninstall back to the shipped one, self-restart); brings: household.
8. 7c7df5d: the harness lists personality shipped (SKILLS).
Expected diffs: office-worker rows go; household Q4 a self-restart, no "restart to let it go"; no "not started" cells.
New cases (plugins/SKILLS-TEST-DESIGN.md, claudia): K1 one Nina with every plugin; K2 personality shipped; K3 its
upgrade; K4 brings household; K5 greeting; K6 the speaker's yes; K7 personality.mjs; K8 lifecycle without a manual restart.

Left for later (revisor, 2026-12-19): office_consent in her agency (moves her core golden: a core recertification);
the calendar adapter keys {home: HA, office: gcal} (an interface redesign); household's attention and commitments are
still the office's Volume II versions, not personality's (a design decision revisor takes to the user).

## The gate: "new architecture deployed" (revisor, 2026-12-19; the user's freeze: no Pixel, no Play testing until it holds)
Nothing of revisor's is moving (last: household 83d7458, narratives 5a43591, personality 55e5547, nina-live d00c1ec).

| # | condition | owner | state |
|---|---|---|---|
| G1 | marketplace: personality 0.6.0 (afe0122/55e5547); household 0.3.0 at 83d7458; brings: [household] on ha, tuya, prana; office-worker retired | claudia | **done** 2026-12-19 17:30: nina-plugins a03960b. An older Nina's set at the top level (household 0.2.0 9c2f1f8, office-worker 0.5.0 7f526ed, replaced_by [personality, household]); `versions` for a Nina that knows them: household 0.3.0 at bb5f892 (revisor's re-sync, image v-e10037190933), personality 0.6.0 at 55e5547, ontologies [645b50623250]; brings on ha, tuya, prana. check.py checks versions and replaced_by (3 controls) |
| G2 | Pascal's house Nina: nina-live >= d00c1ec, kiosk 04c1881, narratives >= 9a448f7, no role: line; store household 0.3.0 + personality, office-worker gone; log "her rules: household's image and day (the widest installed)"; one real light on and off | claudia (the user's order) | **done** 2026-12-19 17:32: nina-live 6ba9400, kiosk 3648535, narratives 9a448f7, household checkout bb5f892; no role: line, persona personas/nina; store: household 0.3.0 bb5f892 + personality 55e5547 (followed by her at start), office-worker gone; catalog image rebuilt (home v-1d6005b299a2 = its golden; the old one had another ontology); log: her rules: household's image and day (the widest installed), no uncertified, no disabled. Deed: the only light (Tuya, bedroom) is offline in Tuya's cloud and she said so truthfully; the lab's Prana unit on and off by typed turns, both sent (home_air). Backup + rollback: ~/.local/share/nina/backups/pre-baseline-20261219T1625, bin/nina.prev |
| G3 | computer baseline: row 1 rerun on that marketplace, with K1-K8 where implemented (K3 and K4 prove the design) | claudia | open |
| G4 | Pocket emulator APKs shipping personality (shipped: true), office-worker uninstalled on them | metis-releaser | open |
| G5 | the phone half of the baseline on that build | claudia | open |
| G6 | her screens and plugins baseline on Pascal | claudia | **done** 2026-12-19 21:50, reports/G6-PASCAL-2026-12-19.md: nina-live main (484b77f), household's image, every fitting plugin. Plugins: 11 of 11 Tests working, all 16 at the newest, one restarted alone. Screens: settings, cards, S4, S9, T2, P4 pass; S3 blocked by YouTube's refused key (the person's); S8c known (household cognition, waits for the user); voice routing on main (Close it / Next one to devices or kitchen, S7 cancel by subject, S8a/S8d memory) with revisor. Fixed: nina-live 2295df6 (chat switch); nina-testing d0d768e, e076565, b0884fd (DESK, real-nina-dir.sh, five suite bugs, two of which had changed Pascal: restored) |

After the gate, each its own ledger step with before/after rows (each moves goldens): phase 5 (office_consent, whose
yes, place_mode, workspaces office/home removed, multi-member packages); a core recertification (b25ce040072a unmoved on
purpose); the ha_* cleanup; household's attention/commitments made personality's; a tagged nina-core release with
personality shipped (green on main today), if the user wants it.
