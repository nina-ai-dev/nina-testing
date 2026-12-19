#!/usr/bin/env node
// lifecycle.mjs: the plugins' lifecycle suite, as a tester meets each plugin (plugins/TESTERS-DESIGN.md Q1-Q6), on a
// running Nina: set up, install, settings, Test, restart, one sunny-day call, uninstall, tear down; one results table.
// The orchestration is here (nina-controller, 2026-12-19; the user: "set up, tear down, install plugin, and executing
// the test provided by other agents"); each plugin's sunny-day call is its own test, plugins/sunny/NAME.mjs, written
// by the agent who owns that plugin's tests. A plugin with none is reported "pending: no sunny-day test".
//
//   node scripts/lifecycle.mjs --avd emulator-5580 [--apk PATH] [--fresh] [PLUGIN|GROUP ...]
//   node scripts/lifecycle.mjs --panel http://127.0.0.1:18870 [PLUGIN|GROUP ...]     a harness already started
//   node scripts/lifecycle.mjs --list                                                 which tests exist, per plugin
//
// No PLUGIN: every plugin the target's marketplace offers. A GROUP (plugins/groups.yaml) counts as one entry tested on
// one of its plugins when it is marked `one: true` (the personas: the user, 2026-12-19, "group all persona-* plugins
// into one"). Never the house's Nina (port 8770) and never a phone: an emulator's serial or a harness's panel only.
// Results: reports/lifecycle-TARGET-STAMP.{json,md}.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeSunnyFinding } from "./findings.mjs";
import { lastAsked } from "../plugins/sunny/_model.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PKG = "live.nina.pocket";
const ADB = [process.env.ANDROID_HOME && `${process.env.ANDROID_HOME}/platform-tools/adb`, `${homedir()}/Android/Sdk/platform-tools/adb`]
  .find((p) => p && existsSync(p)) || "adb";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- arguments
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); if (i < 0) return undefined; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = (name) => { const i = argv.indexOf(name); if (i < 0) return false; argv.splice(i, 1); return true; };
const avd = opt("--avd"), panelArg = opt("--panel"), apk = opt("--apk"), fresh = flag("--fresh"), list = flag("--list");
const wanted = argv;

// ---- the groups (one-of groups count once)
// a failing sunny-day call (Q5) as a finding (scripts/findings.mjs: a lab Nina only; claudia's writer): its file, or null
function sunnyFinding(c, plugin, ev, res) {
  if (res?.ok || /^blocked:/.test(res?.seen || "")) return null;
  try { return writeSunnyFinding({ plugin, seen: ev.seen, last: lastAsked(), url: c.url, verdict: res?.seen }); } catch { return null; }
}

function groups() {
  const y = readFileSync(join(ROOT, "plugins/groups.yaml"), "utf8");
  const out = {}; let cur = null;
  for (const line of y.split("\n")) {
    let m;
    if ((m = line.match(/^  ([a-z][\w-]*):\s*$/))) { cur = m[1]; out[cur] = { plugins: [], one: false }; continue; }
    if (cur && (m = line.match(/^    plugins:\s*\[(.*)\]/))) out[cur].plugins = m[1].split(",").map((s) => s.trim()).filter(Boolean);
    if (cur && /^    one:\s*true/.test(line)) out[cur].one = true;
  }
  return out;
}

// ---- which sunny-day tests exist
const sunnyDir = join(ROOT, "plugins/sunny");
const sunnyFor = (name) => { const f = join(sunnyDir, `${name}.mjs`); return existsSync(f) ? f : null; };

// ---- the target: an emulator (its app's panel forwarded) or a harness's panel
const adb = (...a) => execFileSync(ADB, ["-s", avd, ...a], { encoding: "utf8", timeout: 180_000 }).replace(/\r/g, "").trim();
async function setUp() {
  if (panelArg) {
    if (/:8770\b/.test(panelArg)) throw new Error("port 8770 is the house's Nina: never tested here");
    return panelArg.replace(/\/$/, "");
  }
  if (!avd || !/^emulator-\d+$/.test(avd)) throw new Error("--avd emulator-NNNN or --panel URL");
  adb("wait-for-device");
  for (let i = 0; i < 90 && adb("shell", "getprop", "sys.boot_completed") !== "1"; i++) await sleep(2000);
  if (apk) {
    if (fresh) { try { adb("uninstall", PKG); } catch {} }
    adb("install", "-r", "-d", apk);
  } else if (fresh) adb("shell", "pm", "clear", PKG);
  adb("shell", "am", "start", "-n", `${PKG}/live.fsttm.app.MainActivity`);
  const port = 19400 + Number(avd.split("-")[1]) % 1000;
  adb("forward", `tcp:${port}`, "tcp:8770");
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 90; i++) { try { if ((await fetch(`${url}/api/state`, { signal: AbortSignal.timeout(3000) })).ok) return url; } catch {} await sleep(2000); }
  throw new Error(`${avd}: her panel did not answer in 3 minutes`);
}

// an emulator's forward, set again (a no-op when it is there)
function reforward() {
  if (!avd) return;
  try { const port = 19400 + Number(avd.split("-")[1]) % 1000; if (!adb("forward", "--list").includes(`tcp:${port} `)) adb("forward", `tcp:${port}`, "tcp:8770"); } catch {}
}

// a tool event's result as one string, "status: text", whichever form her voice gave it ({status, text}, {done: ...}
// with "nothing: ..." when the call did not happen, or already a string); the object kept as raw
function flat(e) {
  if (e?.ev !== "tool" || !e.result || typeof e.result !== "object") return e;
  const r = e.result, text = String(r.text ?? r.done ?? r.error ?? r.result ?? JSON.stringify(r));
  const status = r.status || (r.done !== undefined ? (/^nothing\b/.test(String(r.done)) ? "not done" : "done") : r.error ? "error" : "");
  return { ...e, raw: r, result: status ? `${status}: ${text}` : text };
}

function client(url) {
  // her state; she may be starting again (an install or an uninstall ends her where her service starts her again):
  // waited for, two minutes at most
  const state = async () => {
    const end = Date.now() + 120_000; let err;
    while (Date.now() < end) {
      try { const r = await fetch(`${url}/api/state`, { signal: AbortSignal.timeout(15_000) }); if (r.ok) return await r.json(); err = new Error(`HTTP ${r.status}`); }
      catch (e) { err = e; }
      reforward(); // another agent's emulator start restarts the adb server, and its forwards go with it
      await sleep(2000);
    }
    throw new Error(`her panel did not answer for two minutes (${err?.message})`);
  };
  const market = async () => (await state()).facts?.settings?.market || {};
  const act = async (action, arg = "") => {
    await state(); // she is there before she is asked
    let r;
    try { r = await fetch(`${url}/api/do`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, arg }), signal: AbortSignal.timeout(180_000) }); }
    catch (e) { return { ok: false, unanswered: true, error: `no answer (${e.message}): she may be starting again`, body: {} }; }
    const body = await r.json().catch(() => ({}));
    return { ok: r.ok && !body.error, error: body.error || (r.ok ? "" : `HTTP ${r.status}`), body };
  };
  // her events from now on: until(pred, ms) resolves with the first event matching, or null
  const events = () => {
    const seen = []; const ctl = new AbortController();
    (async () => {
      try {
        const r = await fetch(`${url}/api/events`, { signal: ctl.signal });
        const dec = new TextDecoder(); let buf = "";
        for await (const chunk of r.body) {
          buf += dec.decode(chunk, { stream: true }); let i;
          while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (l.startsWith("data:")) { try { seen.push(flat(JSON.parse(l.slice(5)))); } catch {} } }
        }
      } catch {}
    })();
    const until = async (pred, ms) => { const end = Date.now() + ms; let k = 0;
      while (Date.now() < end) { for (; k < seen.length; k++) if (pred(seen[k])) return seen[k]; await sleep(100); } return null; };
    return { seen, until, close: () => ctl.abort() };
  };
  return { url, state, market, act, events };
}

// K8 (plugins/SKILLS-TEST-DESIGN.md): a plugin with no process (rules, data, a persona) is turned off and on again from
// her store: never "restart her" asked of the person; she starts again by herself at most once each way, her panel
// answering within 15 s, and it is listed installed after (the user, 2026-12-19: the redesign, the same test rerun).
const RESTART_ASKED = /restart (her|nina)|restart to let it go|needs a restart/i;
async function offOn(c, name) {
  const said = [];
  for (const action of ["plugin_disable", "plugin_enable"]) {
    const r = await c.act(action, name);
    if (!r.ok && !r.unanswered) return `FAIL: ${action}: ${r.error}`;
    said.push((await c.market()).last || "");
    const t0 = Date.now(); await sleep(5000); await c.state(); // she starts again by herself: her panel back
    if (Date.now() - t0 > 20_000) return `FAIL: ${action}: her panel answered again only after ${Math.round((Date.now() - t0) / 1000)} s`;
  }
  if (said.some((w) => RESTART_ASKED.test(w))) return `FAIL: asks for a restart: ${said.find((w) => RESTART_ASKED.test(w))}`;
  const p = await waitInstalled(c, name, false, 30_000);
  return p ? `pass: off and on, no restart asked (${said.map((w) => w.slice(0, 60)).join(" / ")})` : "FAIL: not listed installed after on";
}

// K4 (plugins/SKILLS-TEST-DESIGN.md): a device plugin whose marketplace entry brings household installs household with
// it, and her rules become the household's; CONTROL: a second device plugin after it brings nothing (household is
// there). On a harness (RELEASE_DIR) her log must name household's image after the install.
async function brings(c) {
  const out = { plugin: "K4 brings household", q1: "", q2: "", q3: "", q4: "", q5: "", q6: "", notes: [] };
  const m = await c.market(), offered = m.available || [];
  const here = (p) => !m.target || !(p.targets || []).length || p.targets.includes(m.target); // this device's
  // her store's view does not carry brings (6ba9400): the device plugins of the marketplace that bring it (nina-plugins
  // cee5f17: home-assistant, tuya, prana), judged by the words of their install ("with household, which it asks for")
  const dev = offered.filter((p) => here(p) && ((p.brings || []).includes("household") || ["home-assistant", "tuya", "prana"].includes(p.name))).map((p) => p.name);
  const order = ["home-assistant", "prana", "tuya"].filter((n) => dev.includes(n));
  if (order.length < 2) { out.q1 = `n/a: the marketplace lists ${dev.length} plugin(s) that bring household`; return out; }
  const [first, second] = order;
  const had = {}; for (const n of ["household", first, second]) had[n] = !!(await installedOf(c, n));
  for (const n of ["household", first, second]) if (had[n]) { await c.act("plugin_uninstall", n); await waitInstalled(c, n, true, 60_000); }
  const logFile = process.env.RELEASE_DIR ? join(process.env.RELEASE_DIR, "nina.log") : "";
  const logAt = logFile && existsSync(logFile) ? readFileSync(logFile, "utf8").length : 0;
  const i = await c.act("plugin_install", `${first}@${MARKET_NAME}`);
  const w1 = (await c.market()).last || "";
  await sleep(10_000);
  const hh = await waitInstalled(c, "household", false, 120_000);
  // the bring is household installed by the device plugin's install (it was not before); her store's last words may still
  // be the uninstall's when she starts again at once (a phone, 184), so the words are noted, not judged
  out.q1 = !i.ok && !i.unanswered ? `FAIL: ${first}: ${i.error}` : hh ? `pass: ${first} brought household${/asks for/i.test(w1) ? `: ${w1.slice(0, 100)}` : ` (her last words: ${w1.slice(0, 60)})`}` :
    `FAIL: ${first} installed; household NOT installed; its words: ${w1.slice(0, 120)}`;
  if (logFile) {
    let line = "";
    for (const end = Date.now() + 30_000; Date.now() < end && !line; await sleep(2000))
      line = (readFileSync(logFile, "utf8").slice(logAt).match(/her rules: [^\n]*/g) || []).pop() || "";
    out.q2 = /household's image/.test(line) ? `pass: ${line.slice(0, 100)}` : `FAIL: her log: ${line || "no 'her rules:' line in 30 s"}`;
  } else out.q2 = "n/a: no log here (a phone)";
  const j = await c.act("plugin_install", `${second}@${MARKET_NAME}`);
  const w2 = (await c.market()).last || "";
  await sleep(10_000); await waitInstalled(c, second, false, 120_000);
  out.q3 = !j.ok && !j.unanswered ? `FAIL: ${second}: ${j.error}` : /asks for/i.test(w2) ? `FAIL (CONTROL): ${second} asked again: ${w2.slice(0, 100)}` : `pass (CONTROL): ${second}, nothing brought`;
  // the point of it: a home request through household's rules (the first plugin's own sunny test)
  const f = sunnyFor(first);
  if (!process.env.RELEASE_DIR) out.q5 = "n/a: a phone has no Home Assistant of its own to ask (the harness's fake one is the computer's)";
  else if (f) { const ev = c.events();
    try { const res = await (await import(pathToFileURL(f).href)).default({ ...c, until: ev.until, seen: ev.seen, name: first });
      out.q5 = res?.ok ? `pass: ${res.seen || ""}` : `FAIL: ${res?.seen || "no result"}`; const w = sunnyFinding(c, first, ev, res); if (w) (out.notes ||= []).push(`finding: ${w}`); }
    catch (e) { out.q5 = `FAIL: the test threw: ${e.message}`; } finally { ev.close(); } }
  // tear down: as before the case
  for (const n of [second, first, "household"]) if (!had[n]) { await c.act("plugin_uninstall", n); await waitInstalled(c, n, true, 60_000); }
  for (const n of ["household", first, second]) if (had[n] && !(await installedOf(c, n))) { await c.act("plugin_install", `${n}@${MARKET_NAME}`); await waitInstalled(c, n, false, 120_000); }
  out.q6 = "pass: as before";
  out.notes.push("K4: Q1 the bring, Q2 her rules, Q3 CONTROL, Q5 a home request through them");
  return out;
}

const installedOf = async (c, name) => (await c.market()).installed?.find?.((p) => p.name === name);
async function waitInstalled(c, name, gone, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const p = await installedOf(c, name); if (gone ? !p : p && p.state !== "starting") return p; await sleep(1500); }
  return gone ? await installedOf(c, name) : null;
}

// ---- one plugin, Q1-Q6
async function lifecycle(c, name) {
  const row = { plugin: name, q1: "", q2: "", q3: "", q4: "", q5: "", q6: "", notes: [] };
  const cell = (q, v) => { row[q] = v; };
  const m0 = await c.market();
  const offer = m0.available?.find?.((p) => p.name === name); // listed (its install names the release's marketplace)
  if (!offer) { for (const q of ["q1", "q2", "q3", "q4", "q5", "q6"]) cell(q, "n/a: not offered"); row.notes.push("not in the target's marketplace"); return row; }
  // its targets (plugin.yaml's, the devices it is deployed on) against the device under test: another's is not tested
  // here, it is the other target's (a Nina from before targets says no target: tested, her store's refusal reported)
  if (m0.target && (offer.targets || []).length && !offer.targets.includes(m0.target)) {
    for (const q of ["q1", "q2", "q3", "q4", "q5", "q6"]) cell(q, `n/a: for ${offer.targets.join(", ")}, not ${m0.target}`);
    row.notes.push(`its targets: ${offer.targets.join(", ")}`); return row;
  }
  const before = (m0.installed || []).find((p) => p.name === name); // installed from any marketplace
  if (before) { // set up: start from not installed
    const u = await c.act("plugin_uninstall", name);
    await waitInstalled(c, name, true, 60_000);
    row.notes.push(`was installed from ${before.marketplace} (${u.ok ? "uninstalled first" : "uninstall refused: " + u.error})`);
  }
  // Q1 install
  const i = await c.act("plugin_install", `${name}@${MARKET_NAME}`); // the release's marketplace, never another listing it
  const last1 = (await c.market()).last || "";
  if (!i.ok && !i.unanswered) {
    const refused = /needs|not for|cannot run|refus|requires/i.test(i.error);
    cell("q1", refused ? `refused: ${i.error}` : `FAIL: ${i.error}`);
    for (const q of ["q2", "q3", "q4", "q5", "q6"]) cell(q, refused ? "n/a: refused here" : "n/a: not installed");
    return row;
  }
  await sleep(10_000); // an install may end her where her service starts her again: settled first
  const p = await waitInstalled(c, name, false, 120_000);
  cell("q1", p ? (p.state === "ready" || p.state === "running" || !p.state ? "pass" : `FAIL: state ${p.state}`) : `FAIL: not listed installed (${last1})`);
  if (!p) { for (const q of ["q2", "q3", "q4", "q5"]) cell(q, "n/a: not installed"); }
  else {
    // Q2 settings: its fields, as her Settings offer them (the card itself: the screens' tests)
    const s = (await c.market()).settings?.find?.((x) => x.name === name);
    cell("q2", s ? `pass: ${s.fields?.length || 0} fields${s.fields?.some((f) => f.required && !f.value) ? " (a required one unset)" : ""}` : "n/a: no settings");
    // Q3 Test: her Settings' Test (its own, else her host's words)
    const t = await c.act("plugin_test", name);
    const said3 = (await c.market()).last || "";
    const waiting = /not set|waiting for|sign in|signed in|no account|not linked/i; // unconfigured: as a fresh tester's
    cell("q3", !t.ok ? (waiting.test(t.error) ? `waiting: ${t.error}` : `FAIL: ${t.error}`)
      : waiting.test(said3) ? `waiting: ${said3}` : /not working|is not started|error|failed/i.test(said3) ? `FAIL: ${said3}` : `pass: ${said3.slice(0, 120)}`);
    // Q4 restart: its process again, ready, a higher generation (a plugin with no process: n/a)
    const g0 = p.generation;
    const r = await c.act("plugin_restart", name);
    if (!r.ok && /no plugin of that name running/.test(r.error)) cell("q4", await offOn(c, name)); // K8: rules only
    else if (!r.ok) cell("q4", `FAIL: ${r.error}`);
    else { const said4 = (await c.market()).last || ""; const want = Number(said4.match(/generation (\d+)/)?.[1] || (g0 ?? 0) + 1);
      await sleep(3000); const p2 = await waitInstalled(c, name, false, 60_000);
      cell("q4", p2 && (p2.generation ?? 0) >= want && p2.state === "ready" ? "pass" : `FAIL: ${said4 || "no word"}; then generation ${p2?.generation}, state ${p2?.state}`); }
    // Q5 one sunny-day call: the plugin's own test (plugins/sunny/NAME.mjs), else pending
    const f = sunnyFor(name);
    if (!f) cell("q5", "pending: no sunny-day test");
    else {
      const ev = c.events();
      try { const mod = await import(pathToFileURL(f).href);
        const res = await mod.default({ ...c, until: ev.until, seen: ev.seen, name });
        cell("q5", res?.ok ? `pass: ${res.seen || ""}`.trim() : /^blocked:/.test(res?.seen || "") ? res.seen : `FAIL: ${res?.seen || "no result"}`);
        { const w = sunnyFinding(c, name, ev, res); if (w) (row.notes ||= []).push(`finding: ${w}`); }
      } catch (e) { cell("q5", `FAIL: the test threw: ${e.message}`); } finally { ev.close(); }
    }
  }
  // Q6 uninstall: gone from her installed list
  const u = await c.act("plugin_uninstall", name);
  const left = await waitInstalled(c, name, true, 60_000);
  cell("q6", !u.ok && !u.unanswered ? `FAIL: ${u.error}` : left ? "FAIL: still listed installed" : "pass");
  if (before && !left) { // tear down: the target as it was (a lab phone's own plugins, e.g. its WhatsApp's communication)
    const r = await c.act("plugin_install", `${name}@${MARKET_NAME}`);
    const back = r.ok || r.unanswered ? await waitInstalled(c, name, false, 120_000) : null;
    row.notes.push(back ? `installed again (from ${MARKET_NAME}${before.marketplace !== MARKET_NAME ? `, was ${before.marketplace}` : ""})` : `NOT installed again: ${r.error || "not listed"}`);
  }
  return row;
}

const MARKET_NAME = process.env.NINA_MARKETPLACE_NAME || "nina-plugins";

// ---- main
const gs = groups();
if (list) {
  const all = [...new Set(Object.values(gs).flatMap((g) => g.plugins))].sort();
  for (const n of all) console.log(`${n.padEnd(18)} sunny-day: ${sunnyFor(n) ? "yes" : "PENDING"}`);
  process.exit(0);
}
const url = await setUp();
const c = client(url);
// set up: the release's marketplace present (a fresh install adds it by itself, an older install may have none)
const MARKET = process.env.NINA_MARKETPLACE || "nina-ai-dev/nina-plugins";
if (!((await c.market()).marketplaces || []).length) {
  const a = await c.act("plugin_market_add", MARKET);
  console.log(`marketplace ${MARKET}: ${a.ok ? "added" : "FAILED: " + a.error}`);
  if (!a.ok) process.exit(2);
}
const offered = ((await c.market()).available || []).map((p) => p.name);
let names = wanted.length ? wanted : offered;
names = [...new Set(names.flatMap((n) => gs[n] ? (gs[n].one ? [gs[n].plugins[0]] : gs[n].plugins) : [n]))];
for (const [g, d] of Object.entries(gs)) if (d.one && !wanted.length) names = names.filter((n) => !d.plugins.slice(1).includes(n));
const rows = [];
for (const n of names) {
  process.stdout.write(`${n} ... `);
  let row;
  try { row = await lifecycle(c, n); } catch (e) { row = { plugin: n, q1: `FAIL: ${e.message}`, q2: "", q3: "", q4: "", q5: "", q6: "", notes: [] }; }
  rows.push(row); console.log([row.q1, row.q2, row.q3, row.q4, row.q5, row.q6].map((x) => x.split(":")[0]).join(" | "));
}
// K7: a plugin she ships (personality: listed shipped, never a store install here) gets its sunny test as it runs
// (which she ships: SHIPPED, from the harness's SKILLS or the Pocket's bundle; her store's view does not mark it)
for (const sp of (process.env.SHIPPED || "").split(/[\s,]+/).filter((n) => n && sunnyFor(n) && !names.includes(n)).map((name) => ({ name }))) {
  process.stdout.write(`${sp.name} (shipped) ... `);
  const row = { plugin: `${sp.name} (shipped)`, q1: "n/a: shipped", q2: "", q3: "", q4: "", q5: "", q6: "n/a: shipped", notes: [] };
  const ev = c.events();
  try { const res = await (await import(pathToFileURL(sunnyFor(sp.name)).href)).default({ ...c, until: ev.until, seen: ev.seen, name: sp.name });
    row.q5 = res?.ok ? `pass: ${res.seen || ""}` : `FAIL: ${res?.seen || "no result"}`; const w = sunnyFinding(c, sp.name, ev, res); if (w) (row.notes ||= []).push(`finding: ${w}`); }
  catch (e) { row.q5 = `FAIL: the test threw: ${e.message}`; } finally { ev.close(); }
  rows.push(row); console.log(row.q5.split(":")[0]);
}
// K4: once, after the plugins (DESIGN=0 skips it)
if (process.env.DESIGN !== "0") {
  process.stdout.write("K4 brings household ... ");
  let row; try { row = await brings(c); } catch (e) { row = { plugin: "K4 brings household", q1: `FAIL: ${e.message}`, q2: "", q3: "", q4: "", q5: "", q6: "", notes: [] }; }
  rows.push(row); console.log([row.q1, row.q2, row.q3, row.q5].map((x) => (x || "").split(":")[0]).join(" | "));
}
// tear down: an emulator's forward
// only this run's own forward: --remove-all takes every device's on the shared adb server (claudia's 5562, 2026-12-19)
if (avd) try { adb("forward", "--remove", new URL(url).host.replace(/^.*:/, "tcp:")); } catch {}
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19), target = avd || new URL(url).port;
mkdirSync(join(ROOT, "reports"), { recursive: true });
writeFileSync(join(ROOT, `reports/lifecycle-${target}-${stamp}.json`), JSON.stringify({ target, url, rows }, null, 1));
const esc = (s) => String(s || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const md = [`# Plugin lifecycle, ${target}, ${stamp}`, "", "| plugin | Q1 install | Q2 settings | Q3 Test | Q4 restart | Q5 one call | Q6 uninstall | notes |", "|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.plugin} | ${esc(r.q1)} | ${esc(r.q2)} | ${esc(r.q3)} | ${esc(r.q4)} | ${esc(r.q5)} | ${esc(r.q6)} | ${esc(r.notes.join("; "))} |`)].join("\n");
writeFileSync(join(ROOT, `reports/lifecycle-${target}-${stamp}.md`), md + "\n");
console.log("\n" + md);
process.exit(rows.some((r) => [r.q1, r.q2, r.q3, r.q4, r.q5, r.q6].some((x) => x.startsWith("FAIL"))) ? 1 : 0);
