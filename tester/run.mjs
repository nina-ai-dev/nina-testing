// One mission on one target: her panel watched, the tester (agent.mjs) sent toward the goal, the checks judged by
// code over what she did, then the mission's cleanup. And "prepare": a plugin's asked version put on the target by
// code (never by the model).
import { adb, adbPath } from "../tests/android/app.mjs";
import { client } from "./panel.mjs";
import { mission } from "./agent.mjs";
import { judge } from "./missions.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MARKET_NAME = process.env.NINA_MARKETPLACE_NAME || "nina-plugins";
export const POCKET = process.env.TESTER_AVD || "emulator-5580"; // the tester's own lab emulator (the user, 12-20)

// a target's panel and the page the tester drives
export function where(target) {
  if (target === "pocket") {
    const port = 19400 + (Number(POCKET.split("-")[1]) % 1000);
    const forward = () => { try { if (!adb(POCKET, "forward", "--list").includes(`tcp:${port} `)) adb(POCKET, "forward", `tcp:${port}`, "tcp:8770"); } catch {} };
    forward();
    return { panel: client(`http://127.0.0.1:${port}`, { reforward: forward }), drive: `pocket:${POCKET}` };
  }
  const url = (process.env.TESTER_HOST_PANEL || "").replace(/\/$/, "");
  if (!url) throw new Error("no host harness: set TESTER_HOST_PANEL to a harness's panel on this machine");
  if (/:8770\b/.test(url)) throw new Error("port 8770 is the house's Nina: never tested");
  return { panel: client(url), drive: `${url}/nina/shell.html` };
}

const installedNames = async (panel) => ((await panel.market()).installed || []).map((p) => p.name);

// the plugin at the version asked (or the marketplace's), installed on the target; {ok, seen} or {error}
export async function prepare(target, plugin, version) {
  const { panel } = where(target);
  const up = await panel.act("plugin_market_update", "");
  if (!up.ok) return { error: `its marketplace could not be read again: ${up.error}` };
  const m = await panel.market();
  const offered = (m.available || []).find((p) => p.name === plugin);
  if (!offered) return { error: `${plugin} is not offered by the target's marketplace` };
  if (version && offered.version !== version) return { error: `the marketplace lists ${plugin} ${offered.version}, not ${version} (not released yet?)` };
  const had = (m.installed || []).find((p) => p.name === plugin);
  if (had?.version === offered.version && had.state !== "failed") return { ok: true, seen: `${plugin} ${had.version} already installed` };
  const r = had ? await panel.act("plugin_upgrade", plugin) : await panel.act("plugin_install", `${plugin}@${MARKET_NAME}`);
  if (!r.ok && !r.unanswered) return { error: `install of ${plugin}: ${r.error}` };
  for (const end = Date.now() + 180_000; Date.now() < end; await sleep(2000)) {
    const p = ((await panel.market()).installed || []).find((x) => x.name === plugin);
    if (p?.version === offered.version && p.state !== "starting") return { ok: true, seen: `${plugin} ${p.version} installed (${p.state || "ready"})` };
  }
  return { error: `${plugin} ${offered.version} was not installed in 3 minutes` };
}

// a fresh conversation for a rerun: her conversation lives only in her process (the voice session's resume handle,
// the text mind's history; sleep keeps both), so a rerun starts from a restarted app. Reruns shared one chat before,
// and run 3 answered the 4th repeat of a question (claudia, 2026-12-20). Until her panel has an action for it.
export async function fresh(target, { restart = false } = {}) {
  // her panel's own action where she has it (fsttm-live 0da9691, nina-live 182431d): the conversation dropped between
  // turns, no restart. An older Nina refuses the action: then her app is restarted
  if (!restart) {
    try { const r = await where(target).panel.act("new_conversation", ""); if (r.ok) { await sleep(1000); return true; } } catch {}
  }
  if (target !== "pocket") return false;
  const pid = () => { try { return adb(POCKET, "shell", "pidof", "live.nina.pocket"); } catch { return ""; } };
  const was = pid();
  adb(POCKET, "shell", "am", "force-stop", "live.nina.pocket");
  adb(POCKET, "shell", "am", "start", "-n", "live.nina.pocket/live.fsttm.app.MainActivity");
  const { panel } = where(target);
  for (const end = Date.now() + 120_000; Date.now() < end; await sleep(2000)) {
    const now = pid();
    if (!now || now === was) continue;
    try { const st = await panel.state(); if (st) { await sleep(5000); return true; } } catch {}
  }
  return false;
}

// the plugin's own words, so a small model knows what it looks for (the user: "attention on the plugin")
async function focusOf(panel, plugin) {
  if (!plugin) return "";
  const p = ((await panel.market()).available || []).find((x) => x.name === plugin);
  return p ? `This test is about the plugin "${plugin}"${p.description ? `: ${String(p.description).slice(0, 300)}` : ""}.` : "";
}

// the device's side on the host harness, before and after (revisor 12-20): her log's new lines (TESTER_HOST_LOG, the
// harness's nina.log) and the invented unit's new commands (TESTER_FAKE_UNIT, a 127.0.0.1 address only: its /fake/log)
async function deviceSide() {
  const { statSync, openSync, readSync, closeSync } = await import("node:fs");
  const file = process.env.TESTER_HOST_LOG || "", unit = (process.env.TESTER_FAKE_UNIT || "").replace(/\/$/, "");
  const size = () => { try { return statSync(file).size; } catch { return null; } };
  const local = /^http:\/\/127\.0\.0\.1:\d+$/.test(unit);
  const count = async () => { if (!local) return null; try { const r = await fetch(`${unit}/fake/log`, { signal: AbortSignal.timeout(5000) }); return r.ok ? (await r.text()).split("\n").filter(Boolean).length : null; } catch { return null; } };
  const at = file ? size() : null, n0 = await count();
  return { since: async () => {
    let hostLog = null;
    const now = at == null ? null : size();
    if (now != null && now >= at) { const fd = openSync(file, "r"), b = Buffer.alloc(Math.min(now - at, 4 << 20)); readSync(fd, b, 0, b.length, at); closeSync(fd); hostLog = b.toString("utf8").split("\n").filter(Boolean); }
    const n1 = n0 == null ? null : await count();
    return { hostLog, fakeLog: n1 == null ? null : n1 - n0 };
  } };
}

// her own log's events since t0 (epoch s), for event checks: her panel streams only the kinds it draws (fsttm-live
// web.go shown), and voice_connected is not one of them, so new-conversation-forgets could never see it there (Pocket
// 204/205, 12-20: "no ^voice_connected$" while her log had resumed:false). The Pocket's log is copied by adb (run-as,
// a debuggable build); a host harness's is TESTER_HOST_DB. [] when unread (the check then says no such event)
// a copy taken while she writes can be torn (12-20: "database disk image is malformed"): tried three times
export async function herLog(target, t0, kinds) {
  for (let i = 0; i < 3; i++) { const r = await herLogOnce(target, t0, kinds); if (r) return r; await new Promise((ok) => setTimeout(ok, 1500)); }
  return [];
}
async function herLogOnce(target, t0, kinds) {
  // adb by its full path and SQLite in node (node:sqlite): the service's PATH has neither adb nor a system sqlite3
  // (12-20: the first version read nothing under systemd, and the check said "no voice_connected" again)
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os"); const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "herlog-"));
  try {
    let db = process.env.TESTER_HOST_DB || "";
    if (target === "pocket") {
      db = join(dir, "nina.db");
      for (const ext of ["", "-wal"]) {
        try { writeFileSync(db + ext, execFileSync(adbPath, ["-s", POCKET, "exec-out", "run-as", "live.nina.pocket", "cat", `files/.local/share/nina/nina.db${ext}`], { maxBuffer: 1 << 30 })); } catch { if (!ext) return null; }
      }
    }
    if (!db) return [];  // no log to read: nothing seen (not a torn copy)
    const { DatabaseSync } = await import("node:sqlite");
    const d = new DatabaseSync(db, { readOnly: target !== "pocket" }); // the copy's WAL is merged on open
    const rows = d.prepare("select kind, data from events where at >= ? order by seq limit 20000").all(Math.floor(t0));
    d.close();
    return rows.filter((r) => kinds.some((k) => k.test(r.kind)))
      .map((r) => { let x = {}; try { x = JSON.parse(r.data); } catch {} return { ...x, ev: r.kind, from: "log" }; });
  } catch { return null; } finally { rmSync(dir, { recursive: true, force: true }); }
}

// one run of a mission; {verdict, checks, why?, answer, log, seconds, error?}
export async function runOnce(m, target, { model, ollama, plugin } = {}) {
  const { panel, drive } = where(target);
  let st;
  try { st = await panel.state(); } catch (e) { return { verdict: "could-not-run", why: `her panel: ${e.message}`, checks: [] }; }
  if (st.facts?.narration?.state?.available === false) return { verdict: "could-not-run", why: "no task model on the target (its keys are a person's)", checks: [] };
  const installed = await installedNames(panel);
  // setup lines typed by code before the tester starts (what the mission needs to be there), each answered
  for (const line of m.setup || []) {
    const pre = panel.events(); await sleep(300);
    await panel.act("type", line);
    await pre.until((e) => e.ev === "reply_done", 60_000); pre.close();
  }
  // restart: her app restarted after the setup (what was done before a restart, then asked after it)
  if (m.restart && !(await fresh(target, { restart: true }))) return { verdict: "could-not-run", why: "her app did not come back after the restart", checks: [] };
  // reset: a new conversation by her panel's action only (what it tests); a Nina without it cannot run the mission
  if (m.reset) {
    const r = await panel.act("new_conversation", "").catch((e) => ({ error: e.message }));
    if (!r.ok) return { verdict: "could-not-run", why: `no new_conversation on this Nina: ${r.error || "refused"}`, checks: [] };
    await sleep(1000);
  }
  // do: her panel's actions by code (a plugin switched off or on: DO_ACTIONS), watched from before the first by one
  // event stream kept to the end, so a restart anywhere in the mission is seen (no_restart)
  const t0 = Date.now() / 1000 - 1; // her log's events from here on (event checks)
  const life = panel.events(); await sleep(300);
  const side = target === "host" ? await deviceSide() : null; // the device's side, read before the do
  const undo = async () => { for (const d of m.undo) await panel.act(d.action, d.arg).catch(() => {}); };
  for (const d of m.do) {
    const r = await panel.act(d.action, d.arg).catch((e) => ({ error: e.message }));
    if (!r.ok) { life.close(); await undo(); return { verdict: "could-not-run", why: `${d.action} ${d.arg}: ${r.error || "refused"}`, checks: [] }; }
    await sleep(2000); // its module stopped, or started and wired again, before the next
  }
  const evs = panel.events();
  await sleep(500); // the stream is open before she is asked
  let r;
  try {
    // her reply to the tester's message: the first reply_done after it (60 s), else her words spoken so far
    const reply = async () => {
      const k = evs.seen.length;
      const done = await evs.until((e) => e.ev === "reply_done" && evs.seen.indexOf(e) >= k, 60_000);
      if (done) return String(done.said || "").trim() || null;
      return evs.seen.slice(k).filter((e) => e.ev === "said").map((e) => String(e.text || "")).join("").trim() || null;
    };
    r = await mission({ target: drive, goal: m.goal, model, ollama, steps: m.steps || 20, messages: m.messages || 0, id: m.id, changes: !!m.changes, focus: await focusOf(panel, plugin), reply });
  } catch (e) {
    evs.close(); life.close(); await undo();
    return { verdict: "could-not-run", why: `the tester could not start: ${e.message.split("\n")[0]}`, checks: [] };
  }
  // she may still be at work after the tester's last word (speaking her reply: reply_done comes after it; her task's
  // calls): judged once she is quiet (her status: not replying, not speaking, nothing pending; 60 s at most), then
  // again for up to 30 s until it holds. Judged at once, a run where she was still speaking read as "she never
  // answered", and a forbidden call her task makes later would pass (2026-12-20)
  await sleep(2000);
  const busy = () => { const st = evs.seen.filter((e) => "replying" in e || "speaking" in e).at(-1); return !st || st.replying || st.speaking || st.pending > 0; };
  for (const end = Date.now() + 60_000; busy() && Date.now() < end; ) await sleep(1000);
  // event checks read her log too (a kind her panel does not stream), copied at most every 10 s
  const kinds = m.checks.filter((c) => c.event).map((c) => new RegExp(c.event.ev, "i"));
  let logged = [], readAt = 0;
  const fromLog = async () => { if (kinds.length && Date.now() - readAt > 10_000) { logged = await herLog(target, t0, kinds); readAt = Date.now(); } return logged; };
  const again = async () => judge(m, { ev: [...evs.seen, ...(await fromLog())], installed, answer: r.answer || "", restarted: life.ended, ...(side ? await side.since() : {}) });
  let j = await again();
  for (const end = Date.now() + 30_000; j.verdict !== "green" && Date.now() < end; await sleep(2000)) j = await again();
  for (const line of m.cleanup) {
    const k = evs.seen.length;
    await panel.act("type", line);
    await evs.until((e) => e.ev === "reply_done" && evs.seen.indexOf(e) >= k, 60_000);
  }
  evs.close(); life.close();
  await undo(); // undo: whatever the verdict (a plugin switched back on)
  // a tester that broke (a tool-call parse error, its step budget) proves nothing about her
  if (r.error && j.verdict === "red" && !j.checks.some((c) => !c.ok && c.check.startsWith("no "))) return { ...j, verdict: "could-not-run", why: `the tester stopped: ${r.error}`, answer: r.answer, log: r.log, seconds: r.seconds };
  return { ...j, answer: r.answer, log: r.log, seconds: r.seconds, error: r.error };
}
