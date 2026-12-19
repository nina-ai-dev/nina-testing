// findings.mjs: every failing turn of the suite (tests/release, plugins/sunny, lifecycle) as one record, for her rules'
// own tests (the user, 2026-12-19: "combine finding error on the interface test and then add them in rule test and
// work on fix in rules, not on interface ... one fix can provoke another failure in different location, and we cannot
// catch it in the interface only"). nina-controller turns each record into a SITL scenario in nina-narratives (her
// image, the local model); revisor fixes the rules there.
//
// One file a run: reports/findings/STAMP.jsonl. Its first line says which Nina it came from (kind "nina"); each line
// after is one failing turn (kind "finding"):
//   case       {id: "spec:line", title, project}            the case, as Playwright or lifecycle names it
//   target     {kind: phone|computer, serial, panel, lab}   where she ran
//   build      Pocket's versionName, or nina-live's rev     what ran
//   image      {plugin, version, golden}                    her rules' image (the bound plugin's image.golden line)
//   words      the person's words, exactly as typed
//   calls      [{name, args, status, text, gate}]           every tool call of that turn, args verbatim; gate: her
//                                                           gate's verdict on it ({outcome, reason, quote}) or null
//   reply      her reply, as said
//   expected   what the case wanted, in words (its failed expectation: message, expected, received)
//   known      the case's known failure (test.fail's reason), or null
// A passing case writes nothing. Only throwaway or lab Ninas: never the house's own (a real Nina with no emulator and
// no invented desk: the person's words and hers there are household data), so the writer refuses one (lab()).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ANSI = /\u001b\[[0-9;]*m/g;

// expectationOf: a failed case's errors in words: the expect's own message, then Expected/Received
export function expectationOf(errors = []) {
  return errors.map((e) => String(e.message || e).replace(ANSI, "").split("\n").map((l) => l.trim())
    .filter((l) => l && !/^(at |Call log:|- |>?\s*\d+ \||\||\^)/.test(l) && !/^expect\(/.test(l)).slice(0, 4).join(" | ")).join(" || ");
}

// failing: a case whose turns are written: it ran and failed (a known failure too, marked); not a pass, a skip, or a
// known failure that passed (Playwright's "expected to fail" is the pass flagged, not a turn of hers gone wrong)
export function failing(status, expectedStatus) {
  return (status === "failed" || status === "timedOut") && expectedStatus !== "skipped";
}

// callsOf: the tool calls her log holds between two seqs, each with her gate's verdict (the verdict of that tool just
// before it): rows are {seq, stream, kind, data} of streams dialog and gate
export function callsOf(rows) {
  const json = (t) => { try { return typeof t === "string" ? JSON.parse(t) : t || {}; } catch { return {}; } };
  const verdicts = [];
  const calls = [];
  for (const r of rows) {
    const d = json(r.data);
    if (r.stream === "gate" && r.kind === "verdict") verdicts.push(d);
    else if (r.stream === "dialog" && (r.kind === "tool" || r.kind === "task_tool")) {
      const i = verdicts.findIndex((v) => v.tool === d.name);
      const v = i >= 0 ? verdicts.splice(i, 1)[0] : null;
      const res = d.result || {};
      calls.push({ name: d.name, by: r.kind === "task_tool" ? "task" : "voice", args: d.args || {}, status: res.status ?? null,
        text: res.text ?? res.error ?? null, gate: v ? { outcome: v.outcome, reason: v.reason || "", quote: v.quote || "" } : null });
    }
  }
  return calls;
}

// record: one failing turn's line
export function record({ id, title, project, target, build, image, turn, errors, known }) {
  return { kind: "finding", case: { id, title, project: project || "" }, target, build, image,
    words: turn.words, calls: turn.calls, reply: turn.reply ?? null, expected: expectationOf(errors), known: known || null };
}

// findingFor: a case's record when it failed (its last turn in its body: the one the failure is about), else null.
// info: Playwright's testInfo (status, expectedStatus, annotations, errors, file, line, titlePath, project); turns:
// the case's turns [{words, from, to, reply}]; rowsOf(turn): her log's dialog and gate rows of that turn
export function findingFor({ info, turns, rowsOf, nina }) {
  if (!failing(info.status, info.expectedStatus) || !turns.length) return null;
  const t = turns[turns.length - 1];
  const known = info.expectedStatus === "failed" ? ((info.annotations || []).find((a) => a.type === "fail")?.description || "known failure") : null;
  return record({ id: `${path.basename(info.file)}:${info.line}`, title: (info.titlePath || []).slice(1).join(" › "),
    project: info.project?.name, target: nina.target, build: nina.build, image: nina.image,
    turn: { words: t.words, calls: callsOf(rowsOf(t)), reply: t.reply }, errors: info.errors, known });
}

// lab: may this target's turns be written? An emulator, a Nina with the invented desk, or one said to be a lab
// (RELEASE_LAB=1: a throwaway harness of her own); never the house's
export function lab({ adb, desk, env = process.env }) {
  return !!adb || !!desk || env.RELEASE_LAB === "1";
}

// Findings: one run's file, opened at the first finding (a run with none leaves no file)
export class Findings {
  constructor({ dir, stamp, nina }) { this.file = path.join(dir, `${stamp}.jsonl`); this.nina = nina; this.n = 0; }
  write(rec) {
    if (!this.nina.target.lab) throw new Error("findings: not a lab or throwaway Nina: the house's turns are household data, never written");
    if (!fs.existsSync(this.file)) {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify({ kind: "nina", ...this.nina }) + "\n");
    }
    fs.appendFileSync(this.file, JSON.stringify(rec) + "\n");
    this.n++;
  }
}

// ---- what ran, read from the target (best effort: "unknown" rather than a guess)
const POCKET = "live.nina.pocket";
const BOUND = ["household", "office-worker", "personality"]; // the plugins that bind her rules, widest first
const goldenLine = (text) => (text || "").split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("#")) || "";

export function whatRan({ adb, dir, env = process.env }) {
  const out = { build: env.RELEASE_BUILD || "unknown", image: { plugin: "built-in", version: "", golden: "unknown" } };
  try {
    if (adb) {
      const sh = (cmd) => execFileSync("adb", ["-s", adb, "exec-out", "run-as", POCKET, "sh", "-c", cmd], { encoding: "utf8", timeout: 15_000 });
      if (!env.RELEASE_BUILD) {
        const v = execFileSync("adb", ["-s", adb, "shell", "dumpsys", "package", POCKET], { encoding: "utf8", timeout: 15_000 }).match(/versionName=(\S+)/);
        if (v) out.build = `Nina Pocket ${v[1]}`;
      }
      const have = sh("ls files/plugins 2>/dev/null").split(/\s+/);
      const p = BOUND.find((b) => have.includes(b));
      if (p) out.image = { plugin: p, version: "", golden: goldenLine(sh(`cat files/plugins/${p}/domains/image.golden 2>/dev/null`)) || "unknown" };
      else out.image.golden = goldenLine(sh("cat files/catalog/domains/image.golden 2>/dev/null")) || "unknown";
    } else if (dir) {
      const data = path.join(dir, ".local/share/nina");
      const log = fs.existsSync(path.join(dir, "nina.log")) ? fs.readFileSync(path.join(dir, "nina.log"), "utf8") : "";
      const rev = log.match(/nina-live[ @]([0-9a-f]{7,12})\b/);
      if (rev && !env.RELEASE_BUILD) out.build = `nina-live ${rev[1]}`;
      const inst = path.join(data, "plugins", "installed_plugins.json");
      if (fs.existsSync(inst)) {
        const j = JSON.parse(fs.readFileSync(inst, "utf8"));
        const all = j.plugins || j; // {name: {version, path, ...}}
        for (const b of BOUND) {
          const e = all[b];
          const g = e?.path && path.join(e.path, "domains", "image.golden");
          if (g && fs.existsSync(g)) { out.image = { plugin: b, version: e.version || "", golden: goldenLine(fs.readFileSync(g, "utf8")) || "unknown" }; break; }
        }
      }
    }
  } catch (e) { out.error = String(e.message || e).slice(0, 160); }
  return out;
}

// stamp: a file name from now (local time, as the reports are)
export const stamp = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};

// sunnyTurn: a sunny-day test's turn from her panel's events (plugins/sunny/_model.mjs asked(): the events since its
// words were typed): her calls as the panel told them (no gate verdict there: null) and her reply
export function sunnyTurn(words, events = []) {
  const calls = events.filter((e) => e.ev === "tool" || e.ev === "task_tool").map((e) => {
    const r = typeof e.result === "string" ? (() => { try { return JSON.parse(e.result); } catch { return { text: e.result }; } })() : e.result || {};
    return { name: e.name, by: e.ev === "task_tool" ? "task" : "voice", args: e.args || {}, status: r.status ?? null, text: r.text ?? r.error ?? null, gate: null };
  });
  const reply = events.find((e) => e.ev === "reply_done")?.said ?? null;
  return { words, calls, reply };
}

// writeSunnyFinding: a failing sunny-day call (lifecycle.mjs Q5) as one record. last: plugins/sunny/_model.mjs
// lastAsked() ({words, k0}); seen: the panel's events of that test (its reply may come after the call it waited for);
// url: her panel's address (an emulator's adb forward names the serial). Never a house's Nina: only an emulator, or a
// harness said to be a lab (RELEASE_LAB=1). Returns the file written, or null.
const RUN = stamp();
export function writeSunnyFinding({ plugin, seen = [], last, url, verdict, env = process.env, dir }) {
  if (!last || (last.seen && last.seen !== seen)) return null; // no ask of this test's
  let serial = null;
  try {
    const port = new URL(url).port;
    serial = execFileSync("adb", ["forward", "--list"], { encoding: "utf8", timeout: 10_000 }).split("\n").map((l) => l.trim().split(/\s+/))
      .find(([s, local, remote]) => /^emulator-\d+$/.test(s) && local === `tcp:${port}` && remote === "tcp:8770")?.[0] || null;
  } catch { /* no adb: a harness */ }
  const isLab = !!serial || env.RELEASE_LAB === "1";
  if (!isLab) return null;
  const events = seen.slice(last.k0);
  const r = events.findIndex((e) => e.ev === "reply_done");
  const turn = sunnyTurn(last.words, r >= 0 ? events.slice(0, r + 1) : events);
  const ran = whatRan({ adb: serial, env });
  const target = { kind: serial ? "phone" : "computer", serial, panel: url, lab: true };
  const about = serial ? `${serial}: ${ran.build} on an Android emulator (a lab Nina: no person's account on it)` : `a lab Nina at ${url} (RELEASE_LAB=1)`;
  const f = new Findings({ dir: dir || env.RELEASE_FINDINGS || path.resolve(import.meta.dirname, "../reports/findings"), stamp: env.RELEASE_FINDINGS_STAMP || `lifecycle-${RUN}`,
    nina: { about, target, build: ran.build, image: ran.image } });
  f.write({ kind: "finding", case: { id: `plugins/sunny/${plugin}.mjs`, title: `${plugin}: Q5 one sunny-day call`, project: "lifecycle" }, target, build: ran.build, image: ran.image,
    words: turn.words, calls: turn.calls, reply: turn.reply, expected: `the plugin's sunny-day call done (its test's verdict: ${String(verdict || "").slice(0, 300)})`, known: null });
  return f.file;
}
