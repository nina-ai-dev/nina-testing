# Personality in a plugin: the redesign under one test (ledger)

The user, 2026-12-19: "Okay, all attention on new design with split personality in plugin. Claude will be testing, and
you coordinate with revisor. Your test was committed just in time. So now we can change architecture and rerun the same
test."

The test: scripts/baseline.sh (npm run baseline): lifecycle Q1-Q6 per marketplace plugin (harness and emulator), then
the release screens on the phone. Design: nina-narratives methodology/PREMISES-AND-ROLES.md (revisor). Each step:
revisor lands it, claudia reruns, nina-controller diffs the tables (a red is routed back before the next step).

| step | what changed | commits | lifecycle | one call (Q5) | phone screens | diff vs the row before |
|---|---|---|---|---|---|---|
| 0 | the old architecture (baseline) | nina-live e7bf9b8, Pocket 174 | 14/14 | 8/14 (T1 x5, office-worker) | 9 pass, 12 FAIL, 32 skip | (BASELINE-2026-12-19-lifecycle.md) |
| 0a | T1: plugin reads to her voice | nina-live a86abd9; host bb986ee, tuya a715a13, kitchen 1b1813a, travel 6d56e1e | 3/3 (harness) | host pass; tuya, kitchen wait for releases | | host green |
