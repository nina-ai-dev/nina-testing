// plugins.mjs: the plugins' component tests and their groups' integration tests (plugins/README.md).
//
//   npm run test:plugin [-- NAME ...] [--update] [--no-unit]    each plugin alone (all when none is named)
//   npm run test:group  [-- GROUP ...] [--update] [--no-unit]   the groups of plugins/groups.yaml (all when none)
//   --their-ci: a plugin's own tests as its repository's CI ran them at the marketplace's commit (gh api), not run here
//
// A plugin alone: its manifest is the marketplace's (name, version); its tools are tied to her ontology (nina-narratives
// ontology/providers.py --strict); its own tests pass (go test ./..., at the marketplace's commit); and her rules answer
// each deed it is tied to, asked as each role, as recorded in plugins/judged/NAME.json (the procedural regression:
// scripts/judge.py, the director of the SITL). A group: each of its plugins alone; their ties together; no tool name
// twice; the operations of its ontology field each reached by one of its plugins (read, or the same deed on the same
// class); its own suite; and her rules' answers to its deeds asked in order of one director (its memory carried), as
// recorded in plugins/groups/GROUP.json. --update records what her rules answer now: read the diff before committing.
//
// Checkouts: NINA_PLUGINS (the marketplace, default ../nina-plugins), PLUGIN_CACHE (each plugin's repository at the
// marketplace's commit, cloned and fetched here; default .plugins), NINA_NARRATIVES (default ../nina-narratives).
// The director: METIS_PY (metis-agent's Python; default ../perotheia-packages/metis-agent/py/.venv/bin/python) and
// METISC; without them the judged step fails, it is never skipped silently (--no-judge skips it, saying so).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const up = (name, env) => path.resolve(process.env[env] || path.join(here, "..", name));
const MARKET = up("nina-plugins", "NINA_PLUGINS");
const NARR = up("nina-narratives", "NINA_NARRATIVES");
const CACHE = path.resolve(process.env.PLUGIN_CACHE || path.join(here, ".plugins"));
const METIS_PY = process.env.METIS_PY || path.join(here, "..", "perotheia-packages/metis-agent/py/.venv/bin/python");
const PYTHON = process.env.PYTHON || "python3";   // with PyYAML: nina-narratives' checks
const read = (f) => YAML.parse(fs.readFileSync(f, "utf8"));
const args = process.argv.slice(2);
const level = args[0], flags = new Set(args.filter((a) => a.startsWith("--"))), names = args.slice(1).filter((a) => !a.startsWith("--"));

const run = (cmd, argv, opts = {}) => {
  const r = spawnSync(cmd, argv, { encoding: "utf8", maxBuffer: 64 << 20, ...opts });
  return { ok: r.status === 0, out: (r.stdout || "") + (r.stderr || "") + (r.error ? String(r.error) : "") };
};

// the marketplace's plugins: name -> {version, dir (its checkout at the listed commit), source}
function market() {
  const m = JSON.parse(fs.readFileSync(path.join(MARKET, ".nina-plugin", "marketplace.json"), "utf8"));
  const out = {};
  for (const p of m.plugins) {
    const s = p.source || {};
    let dir;
    if (s.repo) {
      const repo = path.join(CACHE, s.repo.split("/")[1]);
      if (!fs.existsSync(repo)) run("git", ["clone", "-q", `https://github.com/${s.repo}.git`, repo]);
      run("git", ["-C", repo, "fetch", "-q"]);
      const co = run("git", ["-C", repo, "checkout", "-q", s.sha]);
      if (!co.ok) throw new Error(`${p.name}: ${s.repo} has no ${s.sha}: ${co.out}`);
      dir = s.path ? path.join(repo, s.path) : repo;
      if (!fs.existsSync(path.join(dir, "plugin.yaml")) && fs.existsSync(path.join(dir, "plugin", "plugin.yaml"))) dir = path.join(dir, "plugin");
    } else dir = path.join(MARKET, s.path);
    out[p.name] = { version: p.version, dir, source: s };
  }
  return out;
}

// a plugin's adapter: its reads, its deeds on classes, its tools
// a plugin whose adapter is its port (nina-live skills/nina/plugin-writing 4d: port.llp and its generated port.rows in
// place of ontology.yaml; kitchen 0.3.4 the first released so): its deeds are the port's does rows (tool deed class),
// its reads its own tools but those its host calls (hosted), as ontology.yaml's read and host were
// A deed on a class of the port's own (*tuya_light: nina-tuya-plugin 0.6.0) is asked of her rules on the class her
// ontology knows it as, its is_a row (*tuya_light is_a lighting): her rules know no class of a port's own, and asked
// on one they answered nothing for every role (the nightly, 2026-12-18).
function portTies(f) {
  const deeds = [], own = [], hosted = new Set(), isa = {};
  let part = "";
  for (const line of fs.readFileSync(f, "utf8").split("\n")) {
    const w = line.trim().split(/\s+/);
    if (w[0] === "T" && w[2] === "own") own.push(...w.slice(4));
    else if (w[0] === "H") part = w[1];
    else if (w[0] === "h" && part === "does" && w.length === 4) deeds.push([w[2], w[3], w[1]]);
    else if (w[0] === "h" && part === "hosted" && w.length === 2) hosted.add(w[1]);
    else if (w[0] === "h" && part === "is_a" && w.length === 3 && w[1].startsWith("*")) isa[w[1]] = w[2];
  }
  const hers = (k) => (k.startsWith("*") ? isa[k] || k : k); // a port's own class with no is_a stays itself: unknown to her, and seen so
  return { deeds: deeds.map(([d, k, t]) => [d, hers(k), t]), reads: own.filter((t) => !hosted.has(t)) };
}

function ties(dir) {
  const f = path.join(dir, "ontology.yaml");
  if (!fs.existsSync(f)) return fs.existsSync(path.join(dir, "port.rows")) ? portTies(path.join(dir, "port.rows")) : null;
  const ad = read(f), deeds = [], reads = [];
  for (const [tool, t] of Object.entries(ad.tools || {})) {
    if (typeof t === "string") { if (t === "read") reads.push(tool); continue; }
    if (t.read) { reads.push(tool); continue; }                     // {read: CLASS}: a read of a class's things
    if (t.deed) deeds.push([t.deed, t.class, tool]);
    for (const d of Object.values(t.deeds || {})) deeds.push(typeof d === "string" ? [d, t.class, tool] : [d.deed, d.class || t.class, tool]);
  }
  return { deeds, reads };
}
const uniq = (deeds) => [...new Map(deeds.map(([d, k]) => [`${d}(${k})`, [d, k]])).values()];

function judge(want) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "judge-")), src = path.join(tmp, "in.json"), dst = path.join(tmp, "out.json");
  fs.writeFileSync(src, JSON.stringify(want));
  const r = run(METIS_PY, [path.join(here, "scripts", "judge.py"), NARR, src, dst], { cwd: path.join(NARR, "sitl") });
  if (!r.ok) throw new Error("the director: " + r.out.trim().split("\n").slice(-3).join(" | "));
  const out = JSON.parse(fs.readFileSync(dst, "utf8"));
  fs.rmSync(tmp, { recursive: true });
  return out;
}

// the recorded answer, or the difference; --update records it
function golden(file, now) {
  const text = JSON.stringify(now, null, 1) + "\n";
  if (flags.has("--update")) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); return []; }
  if (!fs.existsSync(file)) return [`nothing recorded (${path.relative(here, file)}): run with --update and read it`];
  const was = JSON.parse(fs.readFileSync(file, "utf8")), bad = [];
  const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
  const a = new Map(flat(was)), b = new Map(flat(now));
  for (const [k, v] of b) if (a.get(k) !== v) bad.push(`${k}: ${a.has(k) ? a.get(k) : "(new)"} -> ${v}`);
  for (const k of a.keys()) if (!b.has(k)) bad.push(`${k}: ${a.get(k)} -> (gone)`);
  return bad;
}

// a plugin's own tests: its Go tests (METIS_RT: metis-lang's runtime, for the plugins built on it), else its
// repository's certification (certify.sh: its SITL scenarios, METISC and nina-narratives), else none
function ownTests(name, p, man) {
  if (flags.has("--their-ci") && p.source.repo) {   // in CI: what its own repository's CI said of this very commit
    const r = run("gh", ["api", `repos/${p.source.repo}/commits/${p.source.sha}/check-runs`, "--jq", '.check_runs[] | "\\(.name) \\(.status) \\(.conclusion)"']);
    if (!r.ok) return [false, "its CI could not be read: " + r.out.trim().split("\n")[0]];
    const runs = r.out.trim().split("\n").filter(Boolean).map((l) => l.split(" "));
    const done = runs.filter(([, st]) => st === "completed"), failed = done.filter(([, , c]) => !["success", "skipped", "neutral"].includes(c));
    const going = runs.filter(([, st]) => st !== "completed").map(([n]) => n);
    if (runs.length) return [failed.length === 0 && done.length > 0,
      failed.length ? `its CI at ${p.source.sha.slice(0, 7)}: ${failed.map((f) => f.join(" ")).join(", ")}`
        : `its CI at ${p.source.sha.slice(0, 7)}: ${[...new Set(done.map(([n]) => n))].join(", ")} passed${going.length ? `; still running: ${going.join(", ")}` : ""}`];
    // no CI of its own: a data plugin is checked below; else its tests are run here
  }
  const mod = [p.dir, path.join(p.dir, "..")].find((d) => p.source.repo && fs.existsSync(path.join(d, "go.mod")));
  if (mod) {
    const env = { ...process.env, GOWORK: "off" }, rt = process.env.METIS_RT;
    if (rt) Object.assign(env, { CGO_CFLAGS: `-I${rt}/c`, CGO_LDFLAGS: `-L${rt}/build -lmetis_rt -Wl,-rpath,${rt}/build` });
    const r = run("go", ["test", "-count=1", "./..."], { cwd: mod, env });
    if (!r.ok && /metis_rt\.h/.test(r.out) && !rt) return [false, "built on Metis: set METIS_RT (metis-lang's runtime) to run its tests"];
    return r.ok ? [true, `go test: ${(r.out.match(/^ok\s/gm) || []).length} packages ok`]
      : [false, r.out.trim().split("\n").filter((l) => /FAIL|panic|error/.test(l)).slice(0, 4).join(" | ")];
  }
  const cert = p.source.repo && path.join(p.dir, "certify.sh");
  if (cert && fs.existsSync(cert)) {
    if (!process.env.METISC) return [false, "its certification (certify.sh) needs METISC and nina-narratives"];
    const r = run("bash", [cert], { env: { ...process.env, NINA_NARRATIVES: NARR } });
    return r.ok ? [true, "certify.sh: its image and its SITL scenarios"] : [false, "certify.sh: " + r.out.trim().split("\n").slice(-3).join(" | ")];
  }
  if (["persona", "knowledge"].includes(man.kind) || man.data) return [true, "data, not code: checked as Nina reads it (below)"];
  return [false, "none: no Go module, no certification"];
}

const MOOD_KINDS = ["calm", "wake", "focus", "lively", "cozy", "playful", "evening", "sleep"];   // the house's eight
const FRAMES = ["neutral", "blink", "smile", "talk-a", "talk-b", "depth"];                     // every persona's face
// what Nina reads of a plugin that is data, not code; → the faults ([] when none), or null for code plugins
function contents(name, p, man) {
  const bad = [], has = (f) => f && fs.existsSync(path.join(p.dir, f)), yaml = (f) => {
    try { return read(path.join(p.dir, f)); } catch (e) { bad.push(`${f}: ${String(e.message).split("\n")[0]}`); return null; } };
  if (man.kind === "persona") {
    const per = has("persona.yaml") ? yaml("persona.yaml") : (bad.push("no persona.yaml"), null);
    if (!per) return bad;
    if (per.name !== man.provides?.persona) bad.push(`persona.yaml names ${per.name}, the plugin provides ${man.provides?.persona}`);
    for (const k of ["said", "names", "voice", "credit"]) if (!per[k]) bad.push(`persona.yaml: no ${k}`);
    if (!per.voice?.default) bad.push("persona.yaml: no default voice");
    for (const k of ["character", "temperament", "wake"]) if (!has(per[k])) bad.push(`persona.yaml ${k}: ${per[k]} is not there`);
    for (const f of FRAMES) if (!has(path.join(per.face || "face", `${f}.webp`))) bad.push(`face: no ${f}.webp`);
    const t = has(per.temperament) && yaml(per.temperament);
    if (t) {
      if (t.cycles !== "nina") bad.push(`temperament: cycles ${t.cycles}, not Nina's`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t.epoch instanceof Date ? t.epoch.toISOString().slice(0, 10) : t.epoch))) bad.push(`temperament: epoch ${t.epoch} is no date`);
      const moods = Object.entries(t.moods || {});
      if (!moods.length) bad.push("temperament: no moods");
      for (const [m, v] of moods) if (!MOOD_KINDS.includes(v?.kind)) bad.push(`mood ${m}: kind ${v?.kind} is none of the house's eight`);
    }
    const w = has(per.wake) && yaml(per.wake);
    if (w) {
      if (!has(path.join(path.dirname(per.wake), w.model || ""))) bad.push(`wake: model ${w.model} is not there`);
      if (!(w.threshold > 0 && w.threshold < 1)) bad.push(`wake: threshold ${w.threshold} is not between 0 and 1`);
    }
    if (!has("CREDIT.md")) bad.push("no CREDIT.md (where its face and voice come from)");
    return bad;
  }
  if (man.kind === "knowledge") {
    const refs = [man.interface, man.shared, ...Object.values(man.binds || {}).filter((v) => typeof v === "string" && /[./]/.test(v))].filter(Boolean);
    for (const r of refs) if (!has(r)) bad.push(`${r}: named in plugin.yaml, not there`);
    for (const r of refs.filter((r) => /\.ya?ml$/.test(r) && has(r))) yaml(r);
    // its rules compile only inside her composition (nina-live's image); here: what each file includes is in the bundle
    const llps = [man.interface, ...(has(man.shared) ? fs.readdirSync(path.join(p.dir, man.shared)).filter((f) => f.endsWith(".llp")).map((f) => path.join(man.shared, f)) : [])].filter(has);
    for (const f of llps) for (const [, inc] of fs.readFileSync(path.join(p.dir, f), "utf8").matchAll(/^include "([^"]+)"/gm))
      if (!has(path.join(path.dirname(f), inc))) bad.push(`${f}: includes ${inc}, not in the bundle`);
    const known = new Set(Object.keys(all));
    for (const n of [...(man.binds?.tasks?.plugins || []), man.binds?.escalate?.channel].filter(Boolean))
      if (!known.has(n)) bad.push(`binds names ${n}: no such plugin in the marketplace`);
    return bad;
  }
  if (man.data) {
    const d = has(man.data) ? (() => { try { return JSON.parse(fs.readFileSync(path.join(p.dir, man.data), "utf8")); } catch (e) { bad.push(`${man.data}: ${e.message}`); } })() : bad.push(`${man.data}: not there`);
    if (d && typeof d === "object") {
      // nina-android-intents/1: each intent's arguments are the table's, and what it fills in ({x}) is its own
      const known = new Set(Object.keys(d.args || {})), rows = d.intents || {};
      if (!Object.keys(rows).length) bad.push(`${man.data}: no intents`);
      for (const [i, r] of Object.entries(rows)) {
        for (const a of r.args || []) if (!known.has(a)) bad.push(`intent ${i}: argument ${a} is not the table's`);
        for (const [, a] of JSON.stringify(r).matchAll(/\{(\w+)(?:\|[^}]*)?\}/g)) if (!(r.args || []).includes(a)) bad.push(`intent ${i}: fills in {${a}}, not one of its arguments`);
        if (!r.action && !r.app && !r.player) bad.push(`intent ${i}: neither an action, an app nor the player`);   // player: the app's own (the audiobook)
      }
    }
    if (man.web && has(man.web)) {
      const cards = JSON.parse(fs.readFileSync(path.join(p.dir, man.web), "utf8"));
      for (const js of JSON.stringify(cards).match(/[\w./-]+\.js/g) || []) {
        const f = path.join(path.dirname(path.join(p.dir, man.web)), js.replace(/^.*?web\//, ""));
        if (!fs.existsSync(f)) bad.push(`card ${js}: not there`);
        else { const r = run(process.execPath, ["--check", f]); if (!r.ok) bad.push(`card ${js}: ${r.out.split("\n")[4] || "does not parse"}`); }
      }
    }
    return bad;
  }
  return null;
}

function component(name, p) {
  const res = [], step = (what, ok, detail = "") => res.push({ what, ok, detail });
  const manFile = path.join(p.dir, "plugin.yaml");
  if (!fs.existsSync(manFile)) { step("manifest", false, "no plugin.yaml"); return res; }
  const man = read(manFile);
  step("manifest", man.name === name && String(man.version) === String(p.version),
    man.name === name && String(man.version) === String(p.version) ? `${name} ${p.version}` : `plugin.yaml says ${man.name} ${man.version}, the marketplace ${name} ${p.version}`);
  const tools = (man.module?.tools || []).map((t) => t.name).filter((t) => !t.startsWith("nina_"));
  const t = ties(p.dir);
  if (t) {
    const r = run(PYTHON, [path.join(NARR, "ontology", "providers.py"), "--strict", p.dir]);
    step("tied to her ontology", r.ok, r.ok ? `${t.reads.length} reads, ${uniq(t.deeds).length} deeds` : r.out.trim().split("\n").slice(-4).join(" | "));
  } else step("tied to her ontology", tools.length === 0, tools.length ? `no ontology.yaml for ${tools.length} tools: her rules cannot judge them` : "no tools (rules or a bundle): nothing to tie");
  if (flags.has("--no-unit")) step("its own tests", true, "not run (--no-unit)");
  else { const [good, detail] = ownTests(name, p, man); step("its own tests", good, detail); }
  const content = contents(name, p, man);
  if (content) step(`what Nina reads of it (${man.kind})`, content.length === 0, content.length ? content.slice(0, 5).join(" | ") : "as she reads it");
  if (flags.has("--no-judge")) step("her rules' answers", true, "not judged (--no-judge)");
  else if (t && t.deeds.length) {
    try {
      const now = judge({ deeds: uniq(t.deeds) }).roles;
      const bad = golden(path.join(here, "plugins", "judged", `${name}.json`), now);
      const none = Object.entries(now).filter(([, r]) => Object.values(r).every((a) => a === "none")).map(([k]) => k);
      step("her rules' answers", bad.length === 0, bad.length ? bad.slice(0, 6).join(" | ") : `${Object.keys(now).length} deeds x 6 roles as recorded${none.length ? `; no rule answers ${none.join(", ")}` : ""}`);
    } catch (e) { step("her rules' answers", false, String(e.message || e)); }
  } else step("her rules' answers", true, "no deeds to judge");
  return res;
}

function show(title, res) {
  console.log(`\n${res.every((r) => r.ok) ? "ok  " : "FAIL"} ${title}`);
  for (const r of res) console.log(`     ${r.ok ? "ok  " : "FAIL"} ${r.what}${r.detail ? ": " + r.detail : ""}`);
  return res.every((r) => r.ok);
}

const all = market();
let ok = true;
if (level === "plugin") {
  for (const name of names.length ? names : Object.keys(all)) {
    if (!all[name]) { console.log(`FAIL ${name}: not in the marketplace`); ok = false; continue; }
    ok = show(`${name} ${all[name].version}`, component(name, all[name])) && ok;
  }
} else if (level === "group") {
  const groups = read(path.join(here, "plugins", "groups.yaml")).groups;
  for (const g of names.length ? names : Object.keys(groups)) {
    const G = groups[g];
    if (!G) { console.log(`FAIL ${g}: no such group`); ok = false; continue; }
    const res = [], step = (what, good, detail = "") => res.push({ what, ok: good, detail });
    const ps = G.plugins.filter((n) => all[n]);
    const alone = ps.map((n) => [n, component(n, all[n])]);
    const failed = alone.filter(([, r]) => !r.every((x) => x.ok)).map(([n, r]) => `${n} (${r.filter((x) => !x.ok).map((x) => x.what).join(", ")})`);
    step("each plugin alone", failed.length === 0, failed.length ? failed.join("; ") : `${ps.length} plugins`);
    const tied = ps.filter((n) => ties(all[n].dir));
    if (tied.length) {
      const r = run(PYTHON, [path.join(NARR, "ontology", "providers.py"), "--strict", ...tied.map((n) => all[n].dir)]);
      step("tied together", r.ok, r.out.trim().split("\n").filter((l) => /untied|qualities|wrong|plugins,/.test(l)).join(" | "));
    }
    const seen = {}, twice = [];
    for (const n of ps) for (const t of (read(path.join(all[n].dir, "plugin.yaml")).module?.tools || []).filter((t) => !t.name.startsWith("nina_"))) {   // nina_*: her own host's, in every device plugin
      if (seen[t.name]) twice.push(`${t.name} (${seen[t.name]}, ${n})`); else seen[t.name] = n;
    }
    step("no tool named twice", twice.length === 0, twice.join(", "));
    const deeds = ps.flatMap((n) => (ties(all[n].dir)?.deeds || []).map(([d, k]) => [d, k, n]));
    const reads = ps.flatMap((n) => ties(all[n].dir)?.reads || []);
    const record = { deeds: Object.fromEntries(uniq(deeds).map(([d, k]) => [`${d}(${k})`, deeds.filter((x) => x[0] === d && x[1] === k).map((x) => x[2]).filter((v, i, a) => a.indexOf(v) === i).join(",")])) };
    if (G.field) {
      const ops = read(path.join(NARR, "ontology", "fields", `${G.field}.yaml`)).operations;
      const unreached = Object.entries(ops).filter(([, o]) => (o === "read" ? reads.length === 0 : !deeds.some(([d, k]) => d === o.deed && k === o.class))).map(([op]) => op);
      record.unreached = unreached;
      // coming: done by a plugin's next version, not yet in the marketplace (the desk's suite's, or the group's own)
      const soon = [...(G.suite === "npm run test:desk" ? Object.keys(read(path.join(here, "desk", "suite.yaml")).coming || {}) : []), ...Object.keys(G.coming || {})];
      const surprise = unreached.filter((op) => !soon.includes(op));
      const known = Object.keys(G.known || {});
      step(`its field (${G.field})`, surprise.every((op) => known.includes(op)), unreached.length ? `not reached by its plugins: ${surprise.join(", ") || "none"}${soon.filter((o) => unreached.includes(o)).length ? `; coming: ${soon.filter((o) => unreached.includes(o)).join(", ")}` : ""}` : `all ${Object.keys(ops).length} operations reached`);
    }
    if (G.suite === "npm run test:desk") {
      const r = run(process.execPath, [path.join(here, "scripts", "desk.mjs"), ...(flags.has("--no-unit") ? ["--map"] : [])]);
      step("its suite (npm run test:desk)", r.ok, r.ok ? (r.out.match(/the desk's suite passed|the map: [^\n]*/)?.[0] || "")
        : r.out.split("\n").filter((l) => /FAIL|panic|error|wrong|cannot|undefined/i.test(l) && !/downloading/.test(l)).slice(0, 4).join(" | ") || "see its output above");
      if (!r.ok) console.log(`\n--- the desk's suite, its output:\n${r.out.split("\n").filter((l) => !/^go: downloading/.test(l)).join("\n")}\n---`);
    }
    if (G.scenarios) step("its scenarios", true, `in their repository: ${G.scenarios}`);
    for (const [what, why] of Object.entries(G.known || {})) step(`known: ${what}`, true, why);
    for (const [what, why] of Object.entries(G.coming || {})) step(`coming: ${what}`, true, why);
    if (flags.has("--no-judge")) step("her rules in order", true, "not judged (--no-judge)");
    else if (deeds.length) {
      // its evening: every deed of the group asked as the owner, then as a guest, then as Nina herself: one director
      const u = uniq(deeds), seq = ["owner", "guest", "nina"].flatMap((r) => u.map(([d, k]) => [d, k, r]));
      try {
        const ans = judge({ sequence: seq }).sequence;
        record.evening = Object.fromEntries(seq.map(([d, k, r], i) => [`${r} ${d}(${k})`, ans[i]]));
        step("her rules in order", true, `${seq.length} questions to one director`);
      } catch (e) { step("her rules in order", false, String(e.message || e)); }
    }
    const bad = golden(path.join(here, "plugins", "groups", `${g}.json`), record);
    step("as recorded", bad.length === 0, bad.slice(0, 6).join(" | "));
    ok = show(`group ${g}: ${G.title}`, res) && ok;
  }
} else {
  console.error("plugins.mjs plugin|group [NAME ...] [--update] [--no-unit] [--no-judge]");
  process.exit(2);
}
process.exit(ok ? 0 : 1);
