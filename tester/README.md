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

**It changes nothing unless the mission says `--changes`.** In code, not the prompt: a click on a control whose name
changes something (Add, Save, Remove, Restart, Check and keep, Next, Again, a switch…) is refused, and typing goes only
into her chat field. (2026-12-20: a look-only run typed the hint's example town into her weather setup and kept it.)

**The model.** Its own ollama, on one desktop GPU kept for it (16 GB; a user unit on port 11435, apart from any
other ollama there), reached from the test machine through an SSH tunnel to `127.0.0.1:11435` (`--ollama` or
`TESTER_OLLAMA`).
Candidates there: qwen3.5:9b, gemma4:12b, gpt-oss:20b; chosen by the bake-off on known findings, not by a card.
Thinking is off unless `TESTER_THINK=1` (slow: 300 s for two steps). The goal stays in the instructions and only the
latest screen is sent whole (a Pocket screen is ~10k characters).

Tests: `npx playwright test --project=fake tests/tester.spec.mjs` (its eyes, with CONTROLs).
