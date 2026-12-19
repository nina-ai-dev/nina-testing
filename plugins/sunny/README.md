# Sunny-day calls (Q5), one file per plugin

`scripts/lifecycle.mjs` (nina-controller) does everything around a plugin: the target set up (an emulator with the
app, or a harness's panel), the release marketplace present, the plugin uninstalled if it was there, then Q1 install,
Q2 settings, Q3 Test, Q4 restart, **Q5 this file**, Q6 uninstall, and the results table (reports/lifecycle-*.md).
The user, 2026-12-19: "set up, tear down, install plugin, and executing the test provided by other agents".

A plugin's owner (the agent who tests it) writes only its Q5: `plugins/sunny/NAME.mjs` (NAME as in the marketplace),
the simplest thing a tester does with it, judged by what happened (a tool's call and result in her events, a stand-in's
log, her screen's state), never by her reply alone.

```js
// plugins/sunny/feeds.mjs
export default async function ({ act, until }) {
  await act("type", "What's in the news?");                      // as a tester would ask
  // a tool event is {ev: "tool", name, args, result: "done: ..." | "error: ...", error: bool}, one when it ends
  const t = await until((e) => e.ev === "tool" && /^feeds_/.test(e.name || ""), 90_000);
  if (!t) return { ok: false, seen: "no feeds tool called in 90 s" };
  return { ok: !t.error && /^done/.test(t.result || ""), seen: `${t.name}: ${String(t.result).slice(0, 60)}` };
}
```

- `act(action, arg)`: her panel's /api/do (`type` a typed turn, `plugin_call`, ...): `{ok, error, body}`.
- `until(pred, ms)`: the first of her events (/api/events, from the start of Q5) matching, or null; `seen`: all so far.
  Her voice's calls are `{ev: "tool", name, args, result}`; her tasks' calls (after a hand-off, home_escalate) are
  `{ev: "task_tool", task, name, args, error, result}` (nina-live 68af945, 2026-12-19: on a target built before it,
  only her answer note shows them). A tool's result is one string, "status: text" (lifecycle flattens her voice's
  objects). So a plugin's own call: `until((e) => (e.ev === "tool" || e.ev === "task_tool") && /^feeds_/.test(e.name))`.
- `state()`, `market()`: her /api/state, its plugin market facts.
- Return `{ok, seen}`: `seen` is one short line for the table. Throwing counts as FAIL.
- Leave nothing behind (no timers, no messages to anyone, no events on a real calendar); the plugin is uninstalled
  after you by Q6. Run it yourself: `node scripts/lifecycle.mjs --avd emulator-NNNN NAME` or `--panel URL NAME`.
