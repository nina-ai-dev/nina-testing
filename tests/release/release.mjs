// release.mjs: the release check's fixture (npm run release-check, scripts/release-check.sh): a throwaway Nina built
// from the release (nina-live scripts/harness/office.sh on this machine, her tasks on a local model; or a VM's
// install), driven through her own interface. Unlike live/, these tests change her (her settings, a turn, every
// action her screens send), so they run only against a Nina made for them: RELEASE_PANEL names her, and
// RELEASE_THROWAWAY=1 says she may be changed. The house's Nina (port 8770) is refused whatever is said.
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { test as base, expect } from "@playwright/test";
import { Findings, findingFor, failing, lab, whatRan, stamp } from "../../scripts/findings.mjs";

export { expect };
export const PANEL = (process.env.RELEASE_PANEL || "").replace(/\/$/, "");
export const THROWAWAY = process.env.RELEASE_THROWAWAY === "1" && PANEL !== "" && !/:8770$/.test(PANEL);
export const why = PANEL === "" ? "no RELEASE_PANEL: the release check's own Nina (npm run release-check)"
  : /:8770$/.test(PANEL) ? `${PANEL} is a house's Nina: the release check changes her` : "RELEASE_THROWAWAY=1 not given";

export const state = async () => (await fetch(PANEL + "/api/state")).json();
export const doAction = async (action, arg = "") =>
  (await fetch(PANEL + "/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, arg }) })).json();
export const settings = async () => (await state()).facts?.settings || {};
// RELEASE_DIR: the harness's folder of a local target (office.sh's DIR), for what her interface does not show: her
// pid (nina.pid) and her log (nina.log). "" on a VM: the checks that need it use her interface alone.
export const DIR = process.env.RELEASE_DIR || "";
// RELEASE_ADB: an emulator (its adb serial) whose app is her, Nina Pocket's emulator build (debuggable: run-as), its
// panel forwarded to RELEASE_PANEL (adb forward tcp:PORT tcp:8770). Her event log is read from the app's own folder: a
// fresh copy of nina.db and its WAL for each read (the WAL first: a checkpoint between the two copies then loses
// nothing). A lab AVD only: RELEASE_THROWAWAY=1 says she may be changed. What a phone has no harness for (the invented
// desk, fakeweb, her pid and log files) the cases skip, saying so.
export const ADB = process.env.RELEASE_ADB || "";
const POCKET = "live.nina.pocket";
// LOG: her event log can be read (a local harness's DIR, or an emulator's app)
export const LOG = !!(DIR || ADB);
export const noLog = "no RELEASE_DIR or RELEASE_ADB: her event log, a local target's or an emulator's";
// adbApp: a command run as her app, in its folder (run-as); its stdout
export const adbApp = (args) => execFileSync("adb", ["-s", ADB, "exec-out", "run-as", POCKET, ...args],
  { maxBuffer: 1 << 28, timeout: 30_000, stdio: ["ignore", "pipe", "pipe"] });
// herDb: her event log (nina.db), read only; close() it after
export function herDb() {
  if (DIR) return new DatabaseSync(`${DIR}/.local/share/nina/nina.db`, { readOnly: true });
  if (!ADB) throw new Error(noLog);
  const tmp = fs.mkdtempSync(`${os.tmpdir()}/nina-log-`);
  fs.writeFileSync(`${tmp}/nina.db-wal`, adbApp(["cat", "files/.local/share/nina/nina.db-wal"]));
  fs.writeFileSync(`${tmp}/nina.db`, adbApp(["cat", "files/.local/share/nina/nina.db"]));
  const db = new DatabaseSync(`${tmp}/nina.db`);
  return { prepare: (sql) => db.prepare(sql), close: () => { db.close(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}
// reread: her event log again for the next poll (an emulator's is a copy, taken afresh; a harness's is live)
const reread = (db) => { if (!ADB) return db; db.close(); return herDb(); };
// her workspace's files (DIR/.local/share/nina/PATH, or the app's), written and removed
export function herWrite(path, text) {
  if (DIR) return fs.writeFileSync(`${DIR}/.local/share/nina/${path}`, text);
  // its text in the command itself (base64): exec-out forwards no stdin, and a write that waited for one never ended
  adbApp(["sh", "-c", `echo ${Buffer.from(text).toString("base64")} | base64 -d > 'files/.local/share/nina/${path}'`]);
}
export function herRemove(path) {
  if (DIR) return fs.rmSync(`${DIR}/.local/share/nina/${path}`, { force: true });
  adbApp(["rm", "-f", `files/.local/share/nina/${path}`]);
}
// endsSoon: her event stream (/api/events) opened now; resolves true when it ends (she went down), false after ms
export function endsSoon(ms = 60_000) {
  const ac = new AbortController();
  return new Promise((resolve) => {
    const timer = setTimeout(() => { ac.abort(); resolve(false); }, ms);
    fetch(PANEL + "/api/events", { signal: ac.signal }).then(async (r) => {
      const rd = r.body.getReader();
      while (!(await rd.read()).done);
      clearTimeout(timer); resolve(true);
    }).catch(() => { if (!ac.signal.aborted) { clearTimeout(timer); resolve(true); } });
  });
}

// the turns of the case running (voiceTurn's, in its body), and this run's findings file (scripts/findings.mjs)
const TURNS = [];
let FINDINGS = null;
function findingsFile() {
  if (FINDINGS) return FINDINGS;
  const ran = whatRan({ adb: ADB, dir: DIR });
  const target = { kind: ADB ? "phone" : "computer", serial: ADB || null, panel: PANEL, lab: lab({ adb: ADB, desk: DESK }) };
  const about = ADB ? `${ADB}: ${ran.build} on an Android emulator (a lab Nina: no person's account on it)`
    : DESK ? `a throwaway harness Nina at ${PANEL} with the invented desk` : `a lab Nina at ${PANEL} (RELEASE_LAB=1)`;
  const dir = process.env.RELEASE_FINDINGS || path.resolve(import.meta.dirname, "../../reports/findings");
  FINDINGS = new Findings({ dir, stamp: process.env.RELEASE_FINDINGS_STAMP || stamp(), nina: { about, target, build: ran.build, image: ran.image } });
  return FINDINGS;
}
export const test = base.extend({
  // realGuard: on a real Nina (no invented desk: Pascal's house, a phone with a person's account) every case takes a
  // snapshot before of what a case may touch, and puts it back after, passed or not (nina-controller's rule, after G6:
  // a clean-up wiped Pascal's do-not-disturb span, another left twelve invented tasks on Nina's account). What cannot
  // be put back fails the case, naming it.
  realGuard: [async ({}, use, testInfo) => {
    if (!REAL || !THROWAWAY) return use();
    const before = await snapshot();
    await use();
    const left = await restore(before, testInfo);
    if (left.length) throw new Error("left changed on a real Nina (realGuard):\n" + left.join("\n"));
  }, { auto: true }],
  // findings: a failing case's failing turn (the last turn it made before it failed) as one record in
  // reports/findings/STAMP.jsonl, for her rules' own tests (scripts/findings.mjs); a passing case writes nothing
  findings: [async ({}, use, testInfo) => {
    TURNS.length = 0;
    await use();
    if (!failing(testInfo.status, testInfo.expectedStatus) || !TURNS.length || !LOG) return;
    const f = findingsFile();
    if (!f.nina.target.lab) {
      testInfo.annotations.push({ type: "findings", description: "not written: the house's Nina (household data)" });
      return;
    }
    const rowsOf = (t) => {
      const db = herDb();
      try { return db.prepare("select seq, stream, kind, data from events where seq >= ? and seq <= ? and stream in ('dialog', 'gate') order by seq").all(t.from, t.to); }
      finally { db.close(); }
    };
    const rec = findingFor({ info: testInfo, turns: TURNS, rowsOf, nina: f.nina });
    if (rec) { f.write(rec); testInfo.annotations.push({ type: "findings", description: f.file }); }
  }, { auto: true }],
  page: async ({ page }, use) => {
    test.skip(!THROWAWAY, why);
    await page.route((u) => !u.href.startsWith(PANEL), (r) => r.abort("blockedbyclient"));
    const errors = [];
    page.on("pageerror", (e) => errors.push(`${e.name}: ${e.message}`));
    await use(page);
    if (errors.length) throw new Error("errors in her pages:\n" + errors.join("\n"));
  },
});

// her screen opened, her side page's frame and tabs (each tab's data-path)
export async function open(page) {
  await page.goto(PANEL + "/nina/shell.html?parallax=0");
  await expect(page.locator("nina-card .top .state")).toHaveText(/^(asleep|here|listening|thinking|speaking)/);
  const nav = page.frameLocator("#ha").locator("nav button[data-path]");
  await expect(nav.first()).toBeVisible();
  const side = () => page.frames().find((f) => f.url().includes("/nina/side.html"));
  await expect.poll(() => !!side()).toBe(true);
  return { nav, side, tabs: await nav.evaluateAll((bs) => bs.map((b) => b.dataset.path)) };
}

// typedTask: a goal typed to her task runner (her panel's "task" action, office.sh TYPED=1), as a person's request, and
// what her task did: its calls (name, args, result) and how it ended, read from her event log (DIR's nina.db; a local
// target). Only this goal's task is read: its id from her typed_task event for this goal (that event names the task),
// then only the rows keyed by it, so a task of hers running meanwhile is never counted as this one. Judged by what was
// done, never by her words: her answer is kept (result) for the report, not matched.
export async function typedTask(goal, wait = 300_000) {
  if (!LOG) throw new Error("typedTask: " + noLog);
  let db = herDb();
  const json = (t) => { try { return JSON.parse(t || "{}"); } catch { return {}; } };
  try {
    const since = db.prepare("select coalesce(max(seq), 0) m from events").get().m;
    const r = await doAction("task", goal);
    // her panel's typed goals are a harness's (tasks.typed: office.sh); a real Nina (Pascal's house) has none: the case
    // that needs one skips, saying so (G6, 2026-12-19: three P5 cases and R1's timer failed on it)
    if (/no action "task"/.test(r.error || "")) test.skip(true, `no typed goals on this Nina (tasks.typed, a harness's): ${r.error}`);
    if (r.error) return { error: r.error, end: "not started: " + r.error, calls: [] };
    let id = "", seen = since;
    const calls = [];
    for (const t0 = Date.now(); Date.now() - t0 < wait; await new Promise((r) => setTimeout(r, 1000))) {
      db = reread(db);
      if (!id) {
        for (const row of db.prepare("select data from events where seq > ? and kind = 'typed_task' order by seq").all(since)) {
          const d = json(row.data);
          if (d.goal === goal && d.task) { id = d.task; break; }
        }
        if (!id) continue;
      }
      for (const row of db.prepare("select seq, kind, data from events where seq > ? and stream = 'task' and key = ? order by seq").all(seen, id)) {
        seen = row.seq;
        const d = json(row.data);
        if (row.kind === "tool") calls.push({ name: d.name || d.tool, args: d.args, result: typeof d.result === "string" ? d.result : JSON.stringify(d.result) });
        if (["done", "failed", "stopped", "limit"].includes(row.kind)) return { id, end: row.kind, result: d.result || d.error || "", calls };
      }
    }
    return { id, end: (id ? "" : "never started: ") + "no end within " + wait / 1000 + " s", calls };
  } finally { db.close(); }
}

// ready: her log says the plugin is ready since it last loaded (asked before, a task is offered none of its tools:
// the first P5 travel after her start, 2026-12-18, ran 10 s before travel was ready and was told of no travel tool).
export async function ready(name, wait = 120_000) {
  for (const end = Date.now() + wait; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) {
    const log = fs.readFileSync(`${DIR}/nina.log`, "utf8");
    if (log.lastIndexOf(`plugin ${name}: ready`) > log.lastIndexOf(`plugin ${name}: loaded`)) return;
  }
  throw new Error(`plugin ${name} not ready in her log within ${wait / 1000} s`);
}

// voiceTurn: one sentence typed to her voice (her panel's "type" action, as her chat box sends it; her voice's cloud
// model answers), and what that turn did, read from her event log (DIR's nina.db): her calls (name, args, result
// {status, text}), her stage events, cards and verdicts, and her reply's words. Its own turn only: the "turn" event
// right after its "typed" one gives its number, and the turn ends at that number's voice_turn_closed and the
// reply_done after it; so a turn before it that answers late is never counted (SCREEN-TOOLS-TEST-DESIGN.md).
export async function voiceTurn(text, wait = 30_000) {
  if (!LOG) throw new Error("voiceTurn: " + noLog);
  let db = herDb();
  const json = (t) => { try { return JSON.parse(t || "{}"); } catch { return {}; } };
  const out = { said: text, turn: 0, calls: [], stages: [], cards: [], verdicts: [], reply: null, events: [] };
  try {
    let seen = db.prepare("select coalesce(max(seq), 0) m from events").get().m;
    // a turn made while the case still passes is the one a failure after it is about (findings); the clean-up's turns
    // after a failure are not
    const mine = { words: text, from: seen + 1, to: seen, reply: null };
    let inBody = false;
    try { inBody = test.info().status === "passed"; } catch { /* outside a test */ }
    if (inBody) TURNS.push(mine);
    const end = (o) => { mine.to = seen; mine.reply = o.reply; return o; };
    // her panel takes a typed turn at once; one that never answers is her voice stuck (2026-12-19: her engine's loop
    // deadlocked in her speaker, fsttm-live 3a8b85c), said as that rather than waited on until the test's own timeout
    const r = await Promise.race([doAction("type", text), new Promise((ok) => setTimeout(() => ok({ hung: true }), 20_000))]);
    if (r.hung) return end({ ...out, error: "her panel did not take the typed turn within 20 s: her voice is stuck" });
    if (r.error) return end({ ...out, error: r.error });
    // her own follow-up: a reply silent after a tool is followed by a turn of hers (silent_after_tool, then a "turn"
    // with no typed one) that says what became of it; the turn is over when that one is too, and its words are the
    // reply. A turn typed during it is lost today (2026-12-19: its call "cancelled: This turn has ended", no reply).
    let typed = false, closed = false, done = 0, follow = false;
    for (const t0 = Date.now(); Date.now() - t0 < wait; await new Promise((r) => setTimeout(r, 300))) {
      db = reread(db);
      for (const row of db.prepare("select seq, kind, data from events where seq > ? and stream = 'dialog' order by seq").all(seen)) {
        seen = row.seq;
        const d = json(row.data);
        if (!typed) { typed = row.kind === "typed" && d.text === text; continue; }
        if (row.kind === "voice_warm_failed" && !out.turn) // her voice's model refused to start (its key, its project)
          return end({ ...out, error: `her voice did not start: ${String(d.err || "").replace(/\s+/g, " ").slice(0, 200)}` });
        if (!out.turn || follow) { if (row.kind === "turn") { out.turn = d.turn; follow = false; } continue; }
        out.events.push(row.kind);
        if (row.kind === "tool") out.calls.push({ name: d.name, args: d.args || {}, result: d.result || {} });
        else if (row.kind === "stage") out.stages.push(d);
        else if (row.kind === "card") out.cards.push(d);
        else if (row.kind === "verdict") out.verdicts.push(d);
        else if (row.kind === "voice_turn_closed" && d.turn === out.turn) closed = true;
        else if (row.kind === "reply_done" && closed) { out.reply = d.said || ""; done = Date.now(); }
        else if (row.kind === "silent_after_tool" && done) { follow = true; closed = false; done = 0; }
        else if (row.kind === "typed") return end({ ...out, error: "another turn was typed before this one ended" });
      }
      if (done && Date.now() - done > 1500) return end(out);
    }
    return end({ ...out, error: `no reply within ${wait / 1000} s (typed: ${typed}, turn: ${out.turn}, events: ${out.events.join(" ")})` });
  } finally { db.close(); }
}

// stageOf: her stage as the layout draws it. Upright (a phone, a tablet ?portrait: her card's own stage, faceStage):
// nina-card's .stage; landscape: the side page's #nina-stage (.pip), and the side page open (page: its Weather page shows
// the forecast there). {visible, title, sub, full, playing, kind
// (img | iframe | weather | ""), src (the picture shown or the video's address)}.
export async function stageOf(page) {
  return page.evaluate(() => {
    const kindOf = (body) => !body ? "" : body.querySelector("nina-weather-card") ? "weather" : body.querySelector("iframe") ? "iframe" : body.querySelector("img") ? "img" : "";
    const srcOf = (body) => { if (!body) return ""; const f = body.querySelector("iframe"); if (f) return f.src;
      const i = body.querySelector("img.on") || body.querySelector("img"); return i ? i.src : ""; };
    const card = document.querySelector("nina-card");
    if (window.__ninaShell?.faceStage !== false && card?.shadowRoot) {
      const st = card.shadowRoot.querySelector(".stage"), body = st?.querySelector(".sbody");
      const visible = !!st && !st.hidden && getComputedStyle(st).visibility === "visible" && st.getBoundingClientRect().width > 0;
      return { layout: "card", visible, title: st?.querySelector(".gtitle")?.textContent || "", sub: st?.querySelector(".gsub")?.textContent || "",
        full: !!st?.classList.contains("full"), playing: card.stg ? !!card.stg.playing : null, kind: visible ? kindOf(body) : "", src: visible ? srcOf(body) : "" };
    }
    const side = document.querySelector("#ha")?.contentDocument, host = side?.querySelector("#nina-stage"), pip = host?.shadowRoot?.querySelector(".pip"), body = pip?.querySelector(".body");
    const visible = !!pip && getComputedStyle(pip).display !== "none" && pip.getBoundingClientRect().width > 0;
    const page = side?.querySelector("section.page.on")?.dataset.path || "";
    return { layout: "side", page, visible, title: "", sub: "", full: !!pip?.classList.contains("full"), playing: null, kind: visible ? kindOf(body) : "", src: visible ? srcOf(body) : "" };
  });
}

// logSeq: her event log's last row now; turnsSince: her voice's turns (typed or heard) after it. A touch on her screen
// that is no word to her makes none (R10 S4).
async function readLog(sql, ...args) {
  const db = herDb();
  try { return db.prepare(sql).all(...args); } finally { db.close(); }
}
export const logSeq = async () => (await readLog("select coalesce(max(seq), 0) m from events"))[0].m;
export const turnsSince = async (seq) => (await readLog("select data from events where seq > ? and stream = 'dialog' and kind in ('typed', 'turn') order by seq", seq)).map((r) => JSON.parse(r.data).text);

// the invented desk (office.sh DESK=fake), through her panel (plugin_call), read back from its data folder (as R1's)
// DESK: the invented desk is here (office.sh DESK=fake: its fakedesk in the harness's sources.txt). A local target that
// is a real Nina (Pascal's house, RELEASE_DIR for her log) has the person's Google in its place: no world is ever loaded
// into it (2026-12-19)
export const DESK = !!DIR && (() => { try { return fs.readFileSync(`${DIR}/sources.txt`, "utf8").includes("fakedesk"); } catch { return false; } })();
export const noDesk = !DESK && DIR ? "no invented desk here (office.sh DESK=fake): this Nina's Google is a person's real account"
  : ADB ? "a phone's desk is the person's real Google account: these cases need the invented desk (office.sh DESK=fake) to load a world, change it and judge it"
  : "no RELEASE_DIR: the invented desk's data folder, a local target's";
export async function desk(path, body, file) {
  if (!DESK) throw new Error(noDesk);
  const data = `${DIR}/.local/share/nina/plugins-data/google-services`;
  fs.rmSync(`${data}/${file}`, { force: true });
  await doAction("plugin_call", JSON.stringify({ plugin: "google-services", path, body }));
  return JSON.parse(fs.readFileSync(`${data}/${file}`, "utf8"));
}
export const deskState = () => desk("/ui/state", {}, "state.json");
// loadWorld: the desk's world, her clock its "now" (-simulated-clock: her core's, her modules' and her voice's turns',
// nina-live 0c54a29)
export async function loadWorld(world) {
  const said = await desk("/ui/world", world, "said.json");
  if (!said.her_clock) throw new Error(`the desk's world: her clock not set (${JSON.stringify(said)})`);
  return said;
}
// shownEvents: the events a calendar view draws (each one's data-ev: title, date, time, end)
export const shownEvents = (cal) => cal.locator("[data-ev]").evaluateAll((es) => es.map((e) => JSON.parse(e.dataset.ev)));
// tasksIdle: no task of hers still running (the newest "created" of each key with a "done" after it): a task a case
// before handed her finishes before the next case loads its world (a move from a case before landed in the next's).
// At most `wait`; false when one is still running then (a task of a start before that never ended counts as running)
export async function tasksIdle(wait = 300_000) {
  const sql = `select count(*) n from events c where c.stream = 'task' and c.kind = 'created'
    and c.seq = (select max(seq) from events x where x.stream = 'task' and x.kind = 'created' and x.key = c.key)
    and not exists (select 1 from events d where d.stream = 'task' and d.kind = 'done' and d.key = c.key and d.seq > c.seq)`;
  for (const end = Date.now() + wait; Date.now() < end; await new Promise((r) => setTimeout(r, 2000)))
    if ((await readLog(sql))[0].n === 0) return true;
  return false;
}

// ---- realGuard: a real Nina's things, before and after a case ----
// REAL: a Nina that is no invented desk's: her tasks, notes, timers and settings are a person's
export const REAL = !DESK && !!(DIR || ADB);
// herEvent: her panel's action, and the first event `ev` it answers with on her event stream (null after ms)
export async function herEvent(action, arg, ev, ms = 25_000) {
  const ac = new AbortController();
  let opened;
  const isOpen = new Promise((r) => { opened = r; });
  const got = (async () => {
    const timer = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(PANEL + "/api/events", { signal: ac.signal });
      const rd = r.body.getReader(), dec = new TextDecoder();
      let buf = "";
      opened();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) return null;
        buf += dec.decode(value, { stream: true });
        for (let i; (i = buf.indexOf("\n")) >= 0;) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          if (!line.startsWith("data: ")) continue;
          try { const d = JSON.parse(line.slice(6)); if (d.ev === ev) return d; } catch {}
        }
      }
    } catch { return null; } finally { clearTimeout(timer); ac.abort(); opened(); }
  })();
  await Promise.race([isOpen, new Promise((r) => setTimeout(r, 3000))]);
  await doAction(action, arg).catch(() => {});
  return got;
}
// her timers that are still set (her log's timers stream: a slot's last word is set or rang_every), {slot: subject}
function liveTimers() {
  if (!LOG) return {};
  const db = herDb();
  try {
    const live = {};
    for (const r of db.prepare("select data from events where stream = 'timers' order by seq").all()) {
      const e = JSON.parse(r.data), slot = e.slot || e.Slot;
      if (!slot) continue;
      if (e.kind === "set" || e.kind === "rang_every") live[slot] = e.subject || e.Subject || ""; else delete live[slot];
    }
    return live;
  } finally { db.close(); }
}
// her routines that are armed (her log's routines stream), {id: name}
function armedRoutines() {
  if (!LOG) return {};
  const db = herDb();
  try {
    const on = {};
    for (const r of db.prepare("select data from events where stream = 'routines' order by seq").all()) {
      const e = JSON.parse(r.data);
      if (!e.id) continue;
      if (e.kind === "armed") on[e.id] = e.def?.name || e.id; else if (e.kind === "retired" || e.kind === "disarmed") delete on[e.id];
    }
    return on;
  } finally { db.close(); }
}
const chatSwitches = (s) => Object.values(s.facts || {}).filter((f) => f && typeof f === "object" && f.channel && typeof f.answering === "boolean")
  .map((f) => ({ channel: f.channel, answering: f.answering }));
async function snapshot() {
  const s = await state(), st = s.facts?.settings || {};
  const notes = await herEvent("notes_read", "", "notes"), tasks = await herEvent("tasks_read", "", "tasks");
  return { dnd: st.dnd ? { on: !!st.dnd.on, spans: st.dnd.spans || [] } : null, bubble: s.prefs?.bubble, chats: chatSwitches(s),
    notes: notes?.items || null, tasks: tasks ? { list: tasks.list, items: (tasks.items || []).filter((t) => !t.done) } : null,
    timers: liveTimers(), routines: armedRoutines() };
}
// her voice may be used to put back what only her voice changes (timers, routines): a Nina that sounds in the room (a
// local target: Pascal's house) never in quiet hours, 03:00 to 08:00 (the user, 2026-12-10); an emulator (silent,
// -no-audio) at any hour
const quietSound = (h = new Date().getHours()) => !ADB && h >= 3 && h < 8;
async function restore(b, testInfo) {
  const done = [], left = [];
  const s = await state(), st = s.facts?.settings || {};
  if (b.dnd && st.dnd && (JSON.stringify(st.dnd.spans || []) !== JSON.stringify(b.dnd.spans) || !!st.dnd.on !== b.dnd.on)) {
    await doAction("dnd_spans", JSON.stringify(b.dnd.spans)); await doAction("dnd", b.dnd.on ? "on" : "off"); done.push("do-not-disturb");
  }
  if (typeof b.bubble === "number" && Math.abs((s.prefs?.bubble ?? b.bubble) - b.bubble) > 0.01) {
    await fetch(PANEL + "/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bubble: b.bubble }) });
    done.push("the bubble");
  }
  for (const c of b.chats) {
    const now = chatSwitches(s).find((x) => x.channel === c.channel);
    if (now && now.answering !== c.answering) { await doAction("chat_set", JSON.stringify(c)); done.push(`${c.channel}'s answering`); }
  }
  if (b.notes) {
    const now = (await herEvent("notes_read", "", "notes"))?.items || [];
    for (const n of now) if (!b.notes.some((x) => x.id === n.id)) { await doAction("note_remove", JSON.stringify({ id: n.id })); done.push(`note "${n.text}" removed`); }
    for (const n of b.notes) if (!now.some((x) => x.id === n.id)) { await doAction("note_add", JSON.stringify({ text: n.text })); done.push(`note "${n.text}" kept again`); }
  }
  if (b.tasks) {
    const t = await herEvent("tasks_read", JSON.stringify({ list: b.tasks.list }), "tasks"), now = (t?.items || []).filter((x) => !x.done);
    for (const x of now) if (!b.tasks.items.some((y) => y.id === x.id)) { await doAction("task_done", JSON.stringify({ list: b.tasks.list, id: x.id })); done.push(`task "${x.title}" ticked off`); }
    for (const y of b.tasks.items) if (!now.some((x) => x.id === y.id)) { await doAction("task_add", JSON.stringify({ list: b.tasks.list, title: y.title, due: y.due || "" })); done.push(`task "${y.title}" added again`); }
  }
  const timersNow = liveTimers(), routinesNow = armedRoutines();
  const newTimers = Object.entries(timersNow).filter(([k]) => !(k in b.timers)), newRoutines = Object.entries(routinesNow).filter(([k]) => !(k in b.routines));
  if (newTimers.length || newRoutines.length) {
    if (quietSound()) left.push(`quiet hours (03:00–08:00, a Nina in the room): by her voice only, left for a person: timers ${JSON.stringify(newTimers)}, routines ${JSON.stringify(newRoutines)}`);
    else {
      await doAction("sleep").catch(() => {});
      for (const [, subject] of newTimers) await voiceTurn(`Cancel the ${subject} timer.`, 60_000).catch(() => {});
      for (const [, name] of newRoutines) {
        const t = await voiceTurn(`Delete the routine called ${name}.`, 60_000).catch(() => null);
        if (t?.calls?.some((c) => c.result?.status === "doubted")) await voiceTurn("Yes.", 60_000).catch(() => {});
      }
      const tl = liveTimers(), rl = armedRoutines();
      for (const [k, v] of newTimers) if (k in tl) left.push(`timer ${k} (${v}) still set`); else done.push(`timer ${v} cancelled`);
      for (const [k, v] of newRoutines) if (k in rl) left.push(`routine ${v} still armed`); else done.push(`routine ${v} deleted`);
    }
  }
  for (const [k, v] of Object.entries(b.timers)) if (!(k in timersNow)) done.push(`the person's timer ${k} (${v}) ended meanwhile (rung or cancelled)`);
  for (const [k, v] of Object.entries(b.routines)) if (!(k in routinesNow)) left.push(`the person's routine ${v} is gone`);
  if (done.length) testInfo.annotations.push({ type: "realGuard: put back", description: done.join("; ") });
  return left;
}
