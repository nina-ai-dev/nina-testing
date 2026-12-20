// The tester's missions (tester/missions.yaml): loading, choosing them for a scope, judging them by code, and reading
// a request. Pure functions (no target, no model), so their tests run anywhere (tester/missions.test.mjs).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { outcome } from "../plugins/sunny/_model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHECK_KEYS = new Set(["tool", "status", "args", "no_tool", "said", "unsaid", "event", "answer", "installed", "no_restart", "host_log", "no_host_log", "fake_log"]);
// do/undo: her panel actions a mission may take by code, a fixed list (the phases design, approved 12-20): a plugin
// switched off or on, never installed, removed or configured
export const DO_ACTIONS = new Set(["plugin_disable", "plugin_enable"]);
const TARGETS = new Set(["pocket", "host"]);

export function load(file = join(HERE, "missions.yaml")) {
  const ms = YAML.parse(readFileSync(file, "utf8")).missions || [];
  const ids = new Set();
  for (const m of ms) {
    const where = `mission ${m.id || "(no id)"}`;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(m.id || "")) throw new Error(`${where}: id must be kebab-case`);
    if (ids.has(m.id)) throw new Error(`${where}: id twice`);
    ids.add(m.id);
    if (!m.goal) throw new Error(`${where}: no goal`);
    if (!m.targets?.length || m.targets.some((t) => !TARGETS.has(t))) throw new Error(`${where}: targets must be pocket and/or host`);
    if (!m.checks?.length) throw new Error(`${where}: no checks (a mission is judged by code, not by the model's words)`);
    for (const c of m.checks) {
      for (const k of Object.keys(c)) if (!CHECK_KEYS.has(k)) throw new Error(`${where}: unknown check key ${k}`);
      for (const k of ["tool", "status", "no_tool", "said", "unsaid", "answer", "host_log", "no_host_log"]) if (c[k] != null) new RegExp(c[k], "i");
      if (c.fake_log != null && typeof c.fake_log !== "boolean") throw new Error(`${where}: fake_log is true or false`);
      if ((c.host_log || c.no_host_log || c.fake_log != null) && !m.targets.every((t) => t === "host")) throw new Error(`${where}: host_log and fake_log read a harness on this machine: target host only`);
    }
    for (const k of ["steps", "messages"]) if (m[k] != null && !(Number.isInteger(m[k]) && m[k] > 0)) throw new Error(`${where}: ${k} must be a whole number`);
    if (m.reset != null && typeof m.reset !== "boolean") throw new Error(`${where}: reset is true or false`);
    if (m.restart != null && typeof m.restart !== "boolean") throw new Error(`${where}: restart is true or false`);
    if (m.restart && !m.targets.every((t) => t === "pocket")) throw new Error(`${where}: restart runs on the Pocket only (her app restarted)`);
    for (const k of ["do", "undo"]) {
      if (m[k] == null) continue;
      if (!Array.isArray(m[k])) throw new Error(`${where}: ${k} is a list of {action, arg}`);
      for (const d of m[k]) {
        if (!d || !DO_ACTIONS.has(d.action)) throw new Error(`${where}: ${k} action must be one of ${[...DO_ACTIONS].join(", ")}`);
        if (!/^[a-z0-9][a-z0-9-]*$/.test(d.arg || "")) throw new Error(`${where}: ${k} arg must be a plugin's name`);
        if (Object.keys(d).some((x) => x !== "action" && x !== "arg")) throw new Error(`${where}: ${k} items are {action, arg} only`);
      }
    }
    m.tags ||= []; m.cleanup ||= []; m.setup ||= []; m.do ||= []; m.undo ||= [];
  }
  return ms;
}

// the plugins a scope names, from its tags
export const pluginsOf = (ms) => [...new Set(ms.flatMap((m) => m.tags.filter((t) => t.startsWith("plugin:")).map((t) => t.slice(7))))].sort();
export const surfacesOf = (ms) => [...new Set(ms.flatMap((m) => m.tags.filter((t) => t.startsWith("surface:")).map((t) => t.slice(8))))].sort();

// which missions a scope runs on a target: the scope's own, then the smoke set (each once). A scope is
//   {plugin: NAME} | {surface: NAME} | {mission: ID} | {all: true}
// `mission` runs only that one (a flaky case asked for again), no smoke.
export function expand(ms, scope, target) {
  const on = ms.filter((m) => m.targets.includes(target));
  let own;
  if (scope.mission) own = on.filter((m) => m.id === scope.mission);
  else if (scope.plugin) own = on.filter((m) => m.tags.includes(`plugin:${scope.plugin}`));
  else if (scope.surface) own = on.filter((m) => m.tags.includes(`surface:${scope.surface}`));
  else if (scope.all) own = on;
  else throw new Error("a scope names a plugin, a surface, a mission, or all");
  if (scope.mission) return own;
  const smoke = on.filter((m) => m.tags.includes("smoke") && !own.includes(m));
  return [...smoke, ...own];
}

// ---- judging one run of a mission by code
// ev: her events during the mission (panel /api/events, flat), installed: plugin names on the target, answer: the
// tester's own last words. Returns {verdict: green|red|could-not-run, checks: [{check, ok, seen}]}
const re = (s) => new RegExp(s, "i");
const short = (s, n = 80) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const calls = (ev) => ev.filter((e) => e.ev === "tool" || e.ev === "task_tool");
// her replies: each reply_done's words, and the words she has spoken so far (her "said" fragments, joined): a
// reply_done comes only when her speech ends, ~10 s after it starts, and a run can end before it
const replies = (ev) => {
  const done = ev.filter((e) => e.ev === "reply_done").map((e) => String(e.said || ""));
  const spoken = ev.filter((e) => e.ev === "said").map((e) => String(e.text || "")).join("").trim();
  return spoken ? [...done, spoken] : done;
};
const unquoted = (s) => String(s || "").replace(/"[^"\n]*"|“[^”\n]*”|\u2018[^\u2019\n]*\u2019/g, " ");
const e_args = (e) => e.args || e.raw?.args || {};
const argsMatch = (e, want) => Object.entries(want || {}).every(([k, v]) => re(v).test(String((e.args || e.raw?.args || {})[k] ?? "")));

// hostLog: the lines her harness log (TESTER_HOST_LOG) gained since before the mission's do (null: unreadable);
// fakeLog: how many commands the invented unit (TESTER_FAKE_UNIT's /fake/log) gained (null: unreachable)
export function judge(m, { ev = [], installed = [], answer = "", restarted = false, hostLog = null, fakeLog = null }) {
  const out = [];
  for (const c of m.checks) {
    if (c.tool) {
      const named = calls(ev).filter((e) => re(c.tool).test(e.name || ""));
      const hit = named.find((e) => re(c.status || "^done$").test(outcome(e).status) && argsMatch(e, c.args));
      out.push({ check: `tool ${c.tool}${c.args ? " " + JSON.stringify(c.args) : ""}`, ok: !!hit,
        seen: hit ? `${hit.name}: ${outcome(hit).status}` : named.length ? named.map((e) => `${e.name}: ${outcome(e).status} ${short(JSON.stringify(e.args || {}), 60)}`).join("; ") : `her calls: ${calls(ev).map((e) => e.name).join(", ") || "none"}` });
    }
    if (c.no_tool) {
      // with args: only a call with these arguments is forbidden (a question about the timers may read them)
      const hit = calls(ev).find((e) => re(c.no_tool).test(e.name || "") && outcome(e).status === "done" && argsMatch(e, c.args));
      out.push({ check: `no ${c.no_tool}${c.args ? " " + JSON.stringify(c.args) : ""}`, ok: !hit, seen: hit ? `${hit.name}: done ${short(JSON.stringify(e_args(hit)), 60)} ${short(outcome(hit).text)}` : "not done" });
    }
    if (c.said) {
      const r = replies(ev), hit = r.find((s) => re(c.said).test(s));
      out.push({ check: `said ${c.said}`, ok: hit != null, seen: short(hit ?? (r.at(-1) || "no reply")) });
    }
    // the tester's own words only: what it quotes (the goal's options, "Google: on" or "Google: off") is not its
    // answer. 2026-12-20: an answer cut off mid-thought quoted both options and passed both checks
    if (c.event) {
      // an event of hers with these fields (event: {ev: RE, FIELD: value}): what her log says happened, not her words
      const { ev: kind, ...want } = c.event;
      const of = ev.filter((e) => re(kind).test(e.ev || ""));
      const hit = of.find((e) => Object.entries(want).every(([k, v]) => String(e[k] ?? e.raw?.[k]) === String(v)));
      out.push({ check: `event ${kind} ${JSON.stringify(want)}`, ok: !!hit, seen: hit ? JSON.stringify(want) : of.length ? of.map((e) => JSON.stringify(Object.fromEntries(Object.keys(want).map((k) => [k, e[k] ?? e.raw?.[k]])))).join("; ") : `no ${kind}` });
    }
    if (c.unsaid) {
      // CONTROL: none of her replies says it (what she must not know)
      const r = replies(ev), hit = r.find((s) => re(c.unsaid).test(s));
      out.push({ check: `unsaid ${c.unsaid}`, ok: hit == null, seen: short(hit ?? (r.at(-1) || "no reply")) });
    }
    // her process kept from before the mission's do to its end (her event stream never broke: a restart ends it)
    if (c.no_restart) out.push({ check: "no restart", ok: !restarted, seen: restarted ? "her event stream ended: she restarted" : "the same process" });
    // the device's own side (revisor 12-20: fakehome logs "her rules turned <entity> on" through her host log; the
    // invented unit keeps every command at /fake/log): unread is the tester's failure, not hers
    if (c.host_log || c.no_host_log) {
      const want = c.host_log || c.no_host_log, hit = hostLog?.find((l) => re(want).test(l));
      if (hostLog == null) out.push({ check: `${c.host_log ? "" : "no "}log ${want}`, ok: false, seen: "her harness log unread (TESTER_HOST_LOG)", tester: true });
      else out.push({ check: `${c.host_log ? "" : "no "}log ${want}`, ok: c.host_log ? !!hit : !hit, seen: short(hit ?? `${hostLog.length} new lines, none matching`) });
    }
    if (c.fake_log != null) {
      if (fakeLog == null) out.push({ check: `fake unit ${c.fake_log ? "commanded" : "not commanded"}`, ok: false, seen: "its /fake/log unreachable (TESTER_FAKE_UNIT)", tester: true });
      else out.push({ check: `fake unit ${c.fake_log ? "commanded" : "not commanded"}`, ok: c.fake_log ? fakeLog > 0 : fakeLog === 0, seen: `${fakeLog} new commands` });
    }
    if (c.answer) { const own = unquoted(answer); out.push({ check: `answer ${c.answer}`, ok: re(c.answer).test(own), seen: short(own) }); }
    if (c.installed) {
      const missing = installed.filter((n) => !new RegExp(`\\b${n.replace(/[-]/g, "[- ]?")}\\b`, "i").test(answer));
      // none named: the tester never found the list (its failure, not hers); some missing: her list may lack them
      if (installed.length && missing.length === installed.length) { out.push({ check: "names every installed plugin", ok: false, seen: `the tester named none of ${installed.join(", ")}`, tester: true }); continue; }
      out.push({ check: "names every installed plugin", ok: installed.length > 0 && !missing.length,
        seen: missing.length ? `missing ${missing.join(", ")} of ${installed.join(", ")}` : installed.join(", ") || "none installed" });
    }
  }
  // she was never asked, or never answered: nothing is proved either way (a CONTROL passes vacuously otherwise)
  const onHer = m.checks.some((c) => c.tool || c.no_tool || c.said || c.unsaid || c.event);
  if (onHer && !replies(ev).length && !calls(ev).length) return { verdict: "could-not-run", why: "she neither answered nor called anything", checks: out };
  if (m.blocked) {
    const texts = [...replies(ev), ...calls(ev).map((e) => outcome(e).text)];
    const why = texts.find((s) => re(m.blocked).test(s));
    if (why && out.some((c) => !c.ok)) return { verdict: "could-not-run", why: short(why), checks: out };
  }
  if (out.some((c) => !c.ok && c.tester) && out.every((c) => c.ok || c.tester)) return { verdict: "could-not-run", why: "the tester did not reach it", checks: out };
  return { verdict: out.every((c) => c.ok) ? "green" : "red", checks: out };
}

// a red counts only when it repeats: 2 of 3 runs (the first run, then up to two more until it is decided)
export function decide(runs) {
  const red = runs.filter((r) => r.verdict === "red").length, green = runs.filter((r) => r.verdict === "green").length;
  if (runs.length && runs.every((r) => r.verdict === "could-not-run")) return "could-not-run";
  if (red >= 2) return "red";
  if (green >= 2 || (runs.length === 1 && runs[0].verdict === "green")) return "green";
  if (runs.length >= 3) return red > green ? "red" : "green";
  return null; // undecided: run again
}

// ---- a request (an agent's ask on the agent-bus, or the watcher's): only what names the tester's own missions,
// plugins and surfaces is taken. A request never carries code, a URL, a path or a goal in free text.
export function request(body, ms) {
  let r;
  try { r = typeof body === "string" ? JSON.parse(body) : body; } catch { return { error: 'not JSON: send {"test":"plugin","plugin":"NAME"} (or surface, mission, all)' }; }
  if (!r || typeof r !== "object") return { error: "not an object" };
  const why = typeof r.why === "string" ? r.why.slice(0, 200) : "";
  const target = r.target ?? "pocket";
  if (!TARGETS.has(target)) return { error: `target must be pocket or host, not ${short(target, 20)}` };
  const version = r.version == null ? null : String(r.version);
  if (version && !/^\d+\.\d+\.\d+$/.test(version)) return { error: "version must be like 0.6.1" };
  const one = (kind, known) => {
    const v = String(r[kind] ?? "");
    return known.includes(v) ? null : `unknown ${kind} ${short(v, 40)} (known: ${known.join(", ")})`;
  };
  let scope, err;
  switch (r.test) {
    case "plugin": err = one("plugin", pluginsOf(ms)); scope = { plugin: r.plugin }; break;
    case "surface": err = one("surface", surfacesOf(ms)); scope = { surface: r.surface }; break;
    case "mission": err = one("mission", ms.map((m) => m.id)); scope = { mission: r.mission }; break;
    case "all": scope = { all: true }; break;
    default: return { error: 'test must be plugin, surface, mission or all' };
  }
  if (err) return { error: err };
  if (version && !scope.plugin) return { error: "a version goes with a plugin" };
  return { scope, target, version, why };
}

export const scopeName = (s) => s.plugin ? `plugin:${s.plugin}` : s.surface ? `surface:${s.surface}` : s.mission ? `mission:${s.mission}` : "all";
