#!/usr/bin/env node
// The tester as a service (tester/SERVICE.md): one queue, three ways in, one mission at a time.
//
//   node tester/service.mjs                    the daemon (user unit nina-tester): the agent-bus door, the watcher,
//                                              the nightly run, the queue
//   node tester/service.mjs once '{"test":"plugin","plugin":"kitchen"}'   one request now, in the foreground
//
// Ways in:
//   1. an agent's ask on the agent-bus, to the agent nina-tester: {"test":"plugin","plugin":"kitchen","version":"0.6.1",
//      "why":"..."} (or "surface", "mission", "all"; "target":"pocket"|"host"). Answered with the verdict.
//   2. the watcher: a plugin's new version in the target's marketplace, a new Pocket build on the tester's emulator.
//   3. nightly, 22:00: everything.
// Every run: prepare (code installs the asked plugin version), the scope's missions and the smoke set, each red run
// again until 2 of 3 decide, the same failure grouped, a report in reports/tester/service/, the asker answered, and a
// red sent to the owner (nina-controller) for triage.
//
// Environment: TESTER_OLLAMA (the model's ollama, required), TESTER_MODEL (qwen3.5:9b), TESTER_AVD (emulator-5580),
// TESTER_HOST_PANEL (a harness on this machine, for target host), TESTER_TARGETS (pocket), TESTER_ME (nina-tester),
// TESTER_OWNER (nina-controller), AGENT_COMM_SCRIPTS (agent-comm's scripts; found in the Claude plugin cache).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, utimesSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { load, expand, decide, request, scopeName } from "./missions.mjs";
import { prepare, runOnce, where, fresh, POCKET } from "./run.mjs";
import { adb } from "../tests/android/app.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STATE = join(ROOT, "reports/tester/service");
const ME = process.env.TESTER_ME || "nina-tester";
const OWNER = process.env.TESTER_OWNER || "nina-controller";
const MODEL = process.env.TESTER_MODEL || "qwen3.5:9b";
const OLLAMA = process.env.TESTER_OLLAMA || "";
const TARGETS = (process.env.TESTER_TARGETS || "pocket").split(",").map((s) => s.trim()).filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date();
const stamp = () => now().toISOString().replace(/[-:]/g, "").slice(0, 15);
const log = (...a) => console.log(now().toTimeString().slice(0, 8), ...a);
mkdirSync(join(STATE, "runs"), { recursive: true });

// ---- the agent-bus (agent-comm): a binding so @nina-tester resolves, rows taken by bus.py, answers by tip.py
function commScripts() {
  if (process.env.AGENT_COMM_SCRIPTS) return process.env.AGENT_COMM_SCRIPTS;
  const base = join(homedir(), ".claude/plugins/cache/aos-plugins/agent-comm");
  const vs = existsSync(base) ? readdirSync(base).filter((v) => /^\d+\.\d+\.\d+$/.test(v)) : [];
  vs.sort((a, b) => a.split(".").map(Number).reduce((x, n, i) => x || n - b.split(".").map(Number)[i], 0));
  return vs.length ? join(base, vs.at(-1), "scripts") : "";
}
const BUS = join(process.env.AGENT_BUS_HOME || join(homedir(), ".claude/bus"));
const BINDING = join(BUS, "agents", `${ME}-service`);
// the bus sweeps a binding whose session is not a live Claude session after 2 minutes: kept fresh every loop
function bind() {
  try { mkdirSync(dirname(BINDING), { recursive: true }); if (!existsSync(BINDING)) writeFileSync(BINDING, `${ME}\n`); const t = now(); utimesSync(BINDING, t, t); } catch {}
}
function takeRows() {
  try { return JSON.parse(execFileSync("python3", [join(ROOT, "tester/bus.py"), "take", ME], { encoding: "utf8", timeout: 30_000 }) || "[]"); }
  catch (e) { log("bus take failed:", e.message.split("\n")[0]); return []; }
}
function tip(args, body) {
  const s = commScripts();
  if (!s) { log("agent-comm not found: not sent:", body.slice(0, 120)); return; }
  try { execFileSync("python3", [join(s, "tip.py"), ...args, body], { encoding: "utf8", timeout: 30_000, env: { ...process.env, AGENT_BUS_AGENT: ME } }); }
  catch (e) { log("tip failed:", e.message.split("\n")[0]); }
}
const answer = (asker, body) => {
  const to = asker?.agent ? `${asker.agent}@${asker.host || ""}` : asker?.host;
  if (!to) return;
  tip(asker.msg ? ["--answer", asker.msg, to] : [to], body);
};

// ---- the queue (kept on disk: a restart loses nothing)
const QFILE = join(STATE, "queue.json");
const SEEN = join(STATE, "seen.json");
const readJ = (f, d) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
let queue = readJ(QFILE, []);
const saveQ = () => writeFileSync(QFILE, JSON.stringify(queue, null, 1));
const PRIORITY = { ask: 0, build: 1, nightly: 2 };

function enqueue({ scope, target, version = null, why = "", by, asker = null }) {
  const key = `${target} ${scopeName(scope)}${version ? "@" + version : ""}`;
  const same = queue.find((j) => j.key === key);
  if (same) { if (asker) same.askers.push(asker); same.prio = Math.min(same.prio, PRIORITY[by]); saveQ(); return { job: same, merged: true }; }
  const job = { id: `${stamp()}-${scopeName(scope).replace(/[^a-z0-9]+/gi, "-")}`, key, scope, target, version, why, by, prio: PRIORITY[by], askers: asker ? [asker] : [], at: now().toISOString() };
  queue.push(job); saveQ();
  return { job, merged: false };
}

// ---- way in 1: agents' asks
function door() {
  const ms = load();
  for (const row of takeRows()) {
    const asker = { agent: row.from_agent || "", host: row.from || "", msg: row.kind === "ask" ? row.id : null };
    const r = request(row.body, ms);
    if (r.error) { log(`refused from ${asker.agent}: ${r.error}`); answer(asker, JSON.stringify({ refused: r.error })); continue; }
    if (!TARGETS.includes(r.target)) { answer(asker, JSON.stringify({ refused: `target ${r.target} is not served here (${TARGETS.join(", ")})` })); continue; }
    const { job, merged } = enqueue({ ...r, by: "ask", asker });
    log(`asked by ${asker.agent}: ${job.key}${merged ? " (merged)" : ""}`);
    if (!asker.msg || !asker.agent) continue; // a plain tip gets the verdict only
    const pos = [...queue].sort((a, b) => a.prio - b.prio).indexOf(job);
    tip([`${asker.agent}@${asker.host || ""}`], JSON.stringify({ queued: job.id, scope: job.key, ahead: pos }));
  }
}

// ---- way in 2: the watcher (a plugin's new version where the target installs from; a new Pocket build)
async function watch() {
  const seen = readJ(SEEN, {});
  for (const target of TARGETS) {
    try {
      const { panel } = where(target);
      const up = await panel.act("plugin_market_update", "");
      if (!up.ok) continue;
      const avail = Object.fromEntries(((await panel.market()).available || []).map((p) => [p.name, p.version]));
      const known = load().flatMap((m) => m.tags).filter((t) => t.startsWith("plugin:")).map((t) => t.slice(7));
      const before = seen[`${target}:market`];
      if (before) for (const [n, v] of Object.entries(avail)) if (before[n] && before[n] !== v && known.includes(n)) {
        log(`watcher: ${n} ${before[n]} -> ${v} (${target})`);
        enqueue({ scope: { plugin: n }, target, version: v, why: `new version in the marketplace (was ${before[n]})`, by: "build" });
      }
      seen[`${target}:market`] = avail;
      if (target === "pocket") {
        const code = (adb(POCKET, "shell", "dumpsys", "package", "live.nina.pocket").match(/versionCode=(\d+)/) || [])[1];
        if (code && seen.pocketBuild && seen.pocketBuild !== code) {
          log(`watcher: Pocket build ${seen.pocketBuild} -> ${code}`);
          enqueue({ scope: { all: true }, target, why: `new Pocket build ${code} (was ${seen.pocketBuild})`, by: "build" });
        }
        if (code) seen.pocketBuild = code;
      }
    } catch (e) { log(`watcher (${target}): ${e.message.split("\n")[0]}`); }
  }
  writeFileSync(SEEN, JSON.stringify(seen, null, 1));
}

// ---- way in 3: nightly, at 22:00 (runs until done or 03:00)
function nightly() {
  const seen = readJ(SEEN, {});
  const day = now().toISOString().slice(0, 10);
  if (now().getHours() >= 22 && seen.nightly !== day) {
    for (const target of TARGETS) enqueue({ scope: { all: true }, target, why: "nightly", by: "nightly" });
    seen.nightly = day; writeFileSync(SEEN, JSON.stringify(seen, null, 1));
  }
}

// no run starts 03:00-08:00 (the house sleeps: no Nina turns, no sound)
const quiet = () => { const h = now().getHours(); return h >= 3 && h < 8; };

// ---- a job
async function modelUp() {
  try { return (await fetch(`${OLLAMA}/api/version`, { signal: AbortSignal.timeout(10_000) })).ok; } catch { return false; }
}

export async function runJob(job) {
  const t0 = Date.now();
  const report = { id: job.id, scope: job.key, why: job.why, by: job.by, model: MODEL, started: now().toISOString(), missions: [] };
  const done = (verdict, extra = {}) => Object.assign(report, { verdict, seconds: Math.round((Date.now() - t0) / 1000), ...extra });
  if (!OLLAMA) return done("could-not-run", { failed_why: "TESTER_OLLAMA is not set" });
  if (!(await modelUp())) return done("could-not-run", { failed_why: "the model's ollama does not answer" });
  if (job.scope.plugin) {
    const p = await prepare(job.target, job.scope.plugin, job.version);
    report.prepared = p.ok ? p.seen : p.error;
    if (!p.ok) return done("could-not-run", { failed_why: p.error });
  }
  const ms = expand(load(), job.scope, job.target);
  for (const m of ms) {
    if (quiet()) { report.missions.push({ id: m.id, verdict: "could-not-run", why: "held: 03:00-08:00" }); continue; }
    const runs = [];
    let verdict = null;
    while (verdict == null && runs.length < 3) {
      if (runs.length && !(await fresh(job.target))) log(`  ${m.id}: her app did not come back fresh; rerun in the same conversation`);
      const r = await runOnce(m, job.target, { model: MODEL, ollama: OLLAMA, plugin: job.scope.plugin });
      runs.push(r);
      verdict = decide(runs);
      log(`  ${m.id} run ${runs.length}: ${r.verdict}${r.why ? ` (${r.why})` : ""}`);
    }
    report.missions.push({ id: m.id, verdict: verdict || "could-not-run", runs: runs.map((r) => ({ verdict: r.verdict, why: r.why, checks: r.checks, answer: r.answer, log: r.log, seconds: r.seconds })) });
  }
  // grouped: one line per distinct failure (the same checks failing in the same way)
  const groups = {};
  for (const m of report.missions.filter((x) => x.verdict === "red")) {
    const bad = (m.runs.find((r) => r.verdict === "red")?.checks || []).filter((c) => !c.ok);
    const sig = bad.map((c) => c.check).join(" + ") || "red";
    (groups[sig] ||= { failing: sig, missions: [], seen: bad.map((c) => c.seen).join("; "), log: m.runs.find((r) => r.verdict === "red")?.log }).missions.push(m.id);
  }
  const count = (v) => report.missions.filter((m) => m.verdict === v).length;
  return done(count("red") ? "red" : count("green") ? "green" : "could-not-run",
    { passed: count("green"), failed: count("red"), could_not_run: count("could-not-run"), red: Object.values(groups) });
}

function write(report) {
  const f = join(STATE, "runs", report.id);
  writeFileSync(`${f}.json`, JSON.stringify(report, null, 1));
  const md = [`# ${report.id}: ${report.verdict}`, "", `scope ${report.scope}; ${report.why || ""}; model ${report.model}; ${report.seconds} s`,
    report.prepared ? `prepared: ${report.prepared}` : "", report.failed_why ? `could not run: ${report.failed_why}` : "", "",
    "| mission | verdict | runs | seen |", "|---|---|---|---|",
    ...report.missions.map((m) => `| ${m.id} | ${m.verdict} | ${(m.runs || []).map((r) => r.verdict[0]).join("")} | ${(m.why || (m.runs || []).flatMap((r) => r.checks || []).filter((c) => !c.ok).map((c) => `${c.check}: ${c.seen}`)[0] || "").replace(/\|/g, "/").slice(0, 140)} |`)].filter((l) => l !== "");
  writeFileSync(`${f}.md`, md.join("\n") + "\n");
  return `${f}.md`;
}

function summary(report, file) {
  return JSON.stringify({ run: report.id, scope: report.scope, verdict: report.verdict, passed: report.passed ?? 0, failed: report.failed ?? 0,
    could_not_run: report.could_not_run ?? 0, ...(report.verdict === "could-not-run" ? { why: report.failed_why || report.missions.find((m) => m.verdict === "could-not-run")?.runs?.at(-1)?.why || report.missions.find((m) => m.why)?.why || "" } : {}), asked_why: report.why || "",
    red: (report.red || []).map((g) => ({ failing: g.failing, missions: g.missions, seen: String(g.seen).slice(0, 160), log: g.log })), report: file.replace(ROOT + "/", "") });
}

// ---- main
const [mode, arg] = process.argv.slice(2);
if (mode === "once") {
  const r = request(arg || "", load());
  if (r.error) { console.error(r.error); process.exit(2); }
  const { job } = enqueue({ ...r, by: "ask" });
  queue = queue.filter((j) => j !== job); saveQ();
  const report = await runJob(job);
  const file = write(report);
  console.log(summary(report, file));
  process.exit(report.verdict === "green" ? 0 : 1);
} else if (!mode) {
  log(`${ME}: targets ${TARGETS.join(", ")}, model ${MODEL} at ${OLLAMA || "(TESTER_OLLAMA not set)"}`);
  let lastWatch = 0;
  for (;;) {
    bind();
    door();
    nightly();
    if (Date.now() - lastWatch > 10 * 60_000 && !quiet()) { lastWatch = Date.now(); await watch(); }
    if (!quiet() && queue.length) {
      queue.sort((a, b) => a.prio - b.prio || a.at.localeCompare(b.at));
      const job = queue[0];
      log(`run ${job.id}: ${job.key} (${job.by}${job.askers.length ? ", asked by " + job.askers.map((a) => a.agent).join(", ") : ""})`);
      let report;
      try { report = await runJob(job); } catch (e) { report = { id: job.id, scope: job.key, why: job.why, failed_why: `the run broke: ${e.message.split("\n")[0]}`, verdict: "could-not-run", missions: [], seconds: 0 }; }
      queue = queue.filter((j) => j.id !== job.id); saveQ();
      const file = write(report), text = summary(report, file);
      log(`done ${job.id}: ${report.verdict}`);
      for (const a of job.askers) answer(a, text);
      // a run that could not run is told as a red is: ten nights in a row were not (21-30 December 2026, no emulator)
      if (report.verdict !== "green" && !job.askers.some((a) => a.agent === OWNER)) tip([`@${OWNER}`], `tester ${report.verdict}: ${text}`);
      continue;
    }
    await sleep(30_000);
  }
} else {
  console.error("usage: node tester/service.mjs [once REQUEST_JSON]");
  process.exit(2);
}
