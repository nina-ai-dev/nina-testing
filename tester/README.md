# The local-model tester

A LangGraph agent on a local model (ollama) uses Nina's screen as a person does, toward one goal, and says what it
found. No Claude tokens: the model runs on our own GPU. Subject s-b5a0183b (local-model-tester); the path of a
finding after it is nina-narratives `sitl/FINDINGS.md`.

    node tester/agent.mjs --target URL|pocket[:emulator-NNNN] --goal "…" [--model qwen3.5:9b] [--ollama URL] [--changes]

| file | what |
|---|---|
| `agent.mjs` | the mission: LangGraph `createReactAgent` over `ChatOllama`, tools look/click/type, every step to `reports/tester/STAMP-ID.jsonl` (+ the last screenshot) |
| `page.mjs` | its eyes and hands: one page script (Chromium's page.evaluate and the WebView's Runtime.evaluate alike): visible text and numbered controls through shadow roots and same-origin frames, nothing folded in a closed `<details>` |
| `targets.mjs` | where it may look: a page on this machine (never the household Nina's panel) or a lab emulator (5580, 5554, 5562) |
| `missions.yaml` | the missions: a goal in a tester's words, tags (plugin, surface, smoke), targets, and checks done by code over her events, her state and the tester's answer; cleanup lines |
| `missions.mjs` | loading them, a scope's missions (+ the smoke set), judging a run by code, 2 of 3 for a red, reading a request (only the catalog's own names) |
| `run.mjs` | one mission on a target: her panel watched, the agent sent, the checks judged, the cleanup typed; `prepare` installs a plugin's asked version by code |
| `panel.mjs` | her panel's client (/api/state, /api/do, /api/events), shared with scripts/lifecycle.mjs |
| `service.mjs` | the service: the agent-bus door (agent nina-tester), the watcher, nightly at 22:00, the queue, reports in `reports/tester/service/runs/`, answers and reds by agent-comm |
| `bus.py` | takes the agent-bus rows addressed to the tester, under the spool's lock |
| `install-service.sh` | installs `nina-tester.service` (a user unit) from this checkout; settings in `~/.config/nina-tester/env` |

**As a service** (`SERVICE.md`). An agent asks; the tester runs the scope and answers:

    tip.py --ask @nina-tester '{"test":"plugin","plugin":"kitchen","version":"0.6.1","why":"fix: forget asks first"}'
    -> {"run":"…","scope":"pocket plugin:kitchen@0.6.1","verdict":"green|red|could-not-run","passed":4,"failed":1,
        "red":[{"failing":"no ^kitchen_forget","missions":["kitchen-forget-asks-first"],"seen":"…","log":"…"}],"report":"…"}

`test` is `plugin` (with an optional released `version`), `surface`, `mission` (that one alone: a flaky case) or
`all`; `target` is `pocket` (default) or `host`. Anything else is refused: a request names the catalog's missions,
plugins and surfaces, never code, a URL or a goal in free text (the agent-bus has no authentication). By hand, in the
foreground: `node tester/service.mjs once '{"test":"mission","mission":"smoke-chat"}'`. No run starts 03:00-08:00.

**It changes nothing unless the mission says `--changes`.** In code, not the prompt: a click on a control whose name
changes something (Add, Save, Remove, Restart, Check and keep, Next, Again, a switch…) is refused, and typing goes only
into her chat field. (2026-12-20: a look-only run typed the hint's example town into her weather setup and kept it.)

**The model.** Its own ollama, on one desktop GPU kept for it (16 GB; a user unit on port 11435, apart from any
other ollama there), reached from the test machine over a private network (`--ollama` or `TESTER_OLLAMA`).
Candidates there: qwen3.5:9b, gemma4:12b, gpt-oss:20b; chosen by the bake-off on known findings, not by a card.
Thinking is off unless `TESTER_THINK=1` (slow: 300 s for two steps). The goal stays in the instructions and only the
latest screen is sent whole (a Pocket screen is ~10k characters).

Tests: `npx playwright test --project=fake tests/tester.spec.mjs` (its eyes, with CONTROLs); `node --test
tester/missions.test.mjs` (scopes, judging, requests, with CONTROLs).
