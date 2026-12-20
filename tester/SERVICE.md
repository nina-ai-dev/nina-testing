# The tester as a service (nina-controller, 2026-12-20; built the same day)

## The user's words (verbatim, 2026-12-20)

> So we have the automated tester on the local models, and to be accessible for the other agent, I would propose to
> make it as service, The first idea is to add agent.com protocol to it. that Claude agent can send something for
> testing. The other idea is to make selective testing, so if agent fixing something in the plugin cart, he sent for
> testing only this plugin, and test agent creating session with the attention on the plugin. This will reduce time to
> test. Check other architectures and data flows.

## What it is

One daemon on the test machine (user unit `nina-tester`), bound on the agent-bus as the agent **nina-tester**. It holds one
queue and runs one mission at a time per target, with its model on a desktop GPU of its own. Requests come in two
ways: agents asking for a test, or builds being noticed. Both end in the same queue, the same missions and the same reports.

```
 agent (claudia, revisor, me)            builds (nina-live main, plugin release, Pocket build)
   │ tip --ask @nina-tester                │ watcher: git/marketplace/APK, every few minutes
   │ {"test":"plugin","plugin":"kitchen",  │ changed paths -> scope
   │  "version":"0.6.1","why":"..."}       │
   └──────────────┐          ┌─────────────┘
                  ▼          ▼
              queue (dedup: same scope + same build = one run; priority: agent ask > build > nightly)
                  │
                  ▼
   prepare (code, not the model): install the asked version on a lab target
   (localhost harness, or the tester's own AVD), reset its state
                  │
                  ▼
   missions selected by scope  +  smoke set (always)       ── the model (its own GPU)
                  │
                  ▼
   checks in code -> verdict; a red is rerun (2 of 3) before it counts; same failure grouped
                  │
       ┌──────────┼──────────────────────────────┐
       ▼          ▼                              ▼
  --answer to   reports/tester/*.jsonl (+png)   red -> findings line to nina-controller
  the asker     in nina-testing                 (place, reproduce in the SITL, fix: FINDINGS.md)
```

## Selective testing: scope

Each mission carries tags: `plugin: kitchen`, `surface: chat|card|settings|voice|calendar`, `target: host|pocket`.
A request names a scope, and the scheduler expands it:

| scope in the request | runs | about |
|---|---|---|
| `plugin: kitchen@0.6.1` | the kitchen missions + smoke | minutes |
| `surface: settings` | the settings missions + smoke | |
| `mission: tea-timer-left` | that one, 3 times (a flaky one) | |
| `build: pocket 198` | smoke + every mission tagged pocket | |
| nightly 22:00-03:00 | everything | hours |

"Attention on the plugin": the mission's goal is about the plugin, and the tester's instructions are given the
plugin's own card text (its description, its verbs) so a 9B model knows what to look for.

**Selective is not enough by itself** (the user, 12-19: "one fix can provoke another failure in different location,
and we cannot catch it in the interface only"). So: a small smoke set always runs (her chat answers, settings open,
the plugin list, one card). The nightly run covers everything. A red found at night is traced to the day's changes.

## The request (agent-bus)

A tip with `--ask` to `@nina-tester`, with a JSON body; the tester answers with `--answer MSG_ID`:

```
tip.py --ask @nina-tester '{"test":"plugin","plugin":"kitchen","version":"0.6.1","why":"fix: forget asks first"}'
-> answer: {"run":"20261220T1530-kitchen","verdict":"green|red|could-not-run","passed":7,"failed":1,
            "red":[{"mission":"kitchen-forget-asks","seen":"deleted without a yes","log":"reports/tester/..."}]}
```

The agent-bus has no transport authentication (SUBJECTS.md section 8). So the tester accepts only scopes that name its own
missions, plugins and versions from the marketplace, and targets on its allowlist. A forged request can at most run
an allowed test. A request never carries code, a URL to fetch, or a goal in free text.

## Other architectures, compared

| way in | good | bad | verdict |
|---|---|---|---|
| **agent-bus ask** (the user's first idea) | agents already speak it; cross-host; the answer wakes the asker; durable spool | no auth (scope allowlist above); the answer is short, so details go by report path | **yes: the door for agents** |
| **watcher on builds** (main, plugin release, Pocket APK) | nobody has to remember to ask; tests what actually landed | after the push, not before (fits "push to main, CI is the test") | **yes: the second door** |
| local HTTP (POST /runs on 127.0.0.1) | typed, simple | one machine only; does not wake the asker; a second protocol to keep | no (the daemon may keep it for the CLI) |
| subjects (a test as a subject step) | durable, reviewed | heavy for a 5-minute run | no; a red finding may become a subject |
| GitHub Actions self-hosted runner on the test machine | results as checks on commits | public repos: other people's PRs would run on the test machine, next to a household | **no** |
| MCP server for the tester | an agent calls it as a tool and waits | holds the agent's session (tokens) while it waits; one machine only | no (asynchronous is the point) |
| a Claude session as the tester | understands anything | the tokens we are saving | no |

## Rules the service keeps

- One run per target at a time; GPU serial (the 5070 Ti holds one model).
- Targets: the localhost harness and the tester's own AVD only. The agents' AVDs (5554 metis-releaser, 5562
  claudia) are theirs. The tester has 5580 (the user, 2026-12-20: "yes, give 5580 to the tester").
- No sound 03:00-08:00 (voice missions wait); timers it sets are cancelled; no messages to anyone; no household Nina.
- Changes only by code in "prepare", or by missions marked `changes: true`. The model never installs or removes.
- No agent runs tests itself (the user, 12-20); an agent asks the tester.

## Steps

1. Missions with tags (YAML) and the scope expansion; the smoke set; the bake-off picks the model.
2. The daemon: queue, prepare, run, rerun 2 of 3, group, report; `nina-tester` user unit.
3. The agent-bus door: bind as nina-tester, read its spool, answer.
4. The build watcher.
5. First end-to-end: claudia asks for `plugin: kitchen` after a fix; a red reaches me; I place it and reproduce it in the SITL.
