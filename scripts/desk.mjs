// desk.mjs: the desk's suite (desk/suite.yaml): npm run test:desk.
//   1. the map: every operation of the desk field (nina-narratives ontology/fields/desk.yaml) is in suite.yaml, its
//      tool is in its plugin's plugin.yaml and tied in its ontology.yaml as the field says (read, or the same deed on
//      the same class), each test named exists, each plugin is at the version named or later;
//   2. the plugins tied to Nina's ontology (nina-narratives ontology/providers.py --strict);
//   3. their unit tests (go test, the tests the map names; no keys, no network: invented feeds and a faked Google).
// Checkouts beside this one (../nina-google-plugin, ../nina-feeds-plugin, ../nina-narratives), or NINA_GOOGLE_PLUGIN,
// NINA_FEEDS_PLUGIN, NINA_NARRATIVES. --map: the map only. --control: the map check fails on a map made wrong.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const beside = (name, env) => path.resolve(process.env[env] || path.join(here, "..", name));
const envOf = { "nina-google-plugin": "NINA_GOOGLE_PLUGIN", "nina-feeds-plugin": "NINA_FEEDS_PLUGIN" };
const read = (f) => YAML.parse(fs.readFileSync(f, "utf8"));

const newer = (have, want) => { // have >= want, both "MAJOR.MINOR.PATCH"
  const a = String(have).split(".").map(Number), b = String(want).split(".").map(Number);
  for (let k = 0; k < 3; k++) if ((a[k] || 0) !== (b[k] || 0)) return (a[k] || 0) > (b[k] || 0);
  return true;
};

// check: what is wrong with the map, given the field's operations and each plugin's manifest, adapter and test names
export function check(suite, ops, plugins) {
  const bad = [];
  for (const op of Object.keys(ops)) if (!suite.operations?.[op] && !suite.coming?.[op]) bad.push(`${op}: in the field, not in the suite`);
  for (const [op, c] of Object.entries(suite.coming || {})) { // an operation a release to come provides: named, not tested yet
    if (!(op in ops)) bad.push(`${op}: coming, but not an operation of the field`);
    if (suite.operations?.[op]) bad.push(`${op}: both coming and in the suite`);
    const tied = plugins[c.plugin]?.adapter[c.tool];
    if (tied && typeof tied === "object" && tied.deed === ops[op]?.deed && tied.class === ops[op]?.class)
      bad.push(`${op}: ${c.tool} is tied now: move it from coming to operations, with its tests`);
  }
  for (const [op, m] of Object.entries(suite.operations || {})) {
    if (!(op in ops)) { bad.push(`${op}: in the suite, not an operation of the field`); continue; }
    const p = plugins[m.plugin];
    if (!p) { bad.push(`${op}: no plugin ${m.plugin}`); continue; }
    if (!p.tools.includes(m.tool)) bad.push(`${op}: ${m.tool} is not a tool of ${m.plugin}'s plugin.yaml`);
    const want = ops[op], tied = p.adapter[m.tool];
    const same = want === "read" ? tied === "read" || (tied && typeof tied === "object" && Object.keys(tied).join() === "read") // {read: CLASS}
      : tied && typeof tied === "object" && tied.deed === want.deed && tied.class === want.class;
    if (!same) bad.push(`${op}: ${m.tool} is tied as ${JSON.stringify(tied)}, the field says ${JSON.stringify(want)}`);
    if (!m.tests?.length) bad.push(`${op}: no test named`);
    for (const t of m.tests || []) if (!p.tests.has(t)) bad.push(`${op}: no ${t} in ${m.plugin}'s tests`);
  }
  for (const [name, s] of Object.entries(suite.plugins || {})) {
    const p = plugins[name];
    if (p && !newer(p.version, s.version)) bad.push(`${name}: ${p.version} here, the suite needs ${s.version} or later`);
  }
  return bad;
}

// a plugin's adapter, tool by tool: its ontology.yaml's tools, or, where its adapter is its port (nina-live
// skills/nina/plugin-writing 4d: port.llp and its port.rows in place of ontology.yaml; nina-google-plugin d38e397,
// 2026-12-15), the port's does rows (tool deed class) as {deed, class} and its own tools its host does not call
// (hosted) as read, as scripts/plugins.mjs reads them
export function adapterOf(dir) {
  const f = path.join(dir, "ontology.yaml");
  if (fs.existsSync(f)) return read(f);
  const tools = {}, own = [], hosted = new Set();
  let part = "";
  for (const line of fs.readFileSync(path.join(dir, "port.rows"), "utf8").split("\n")) {
    const w = line.trim().split(/\s+/);
    if (w[0] === "T" && w[2] === "own") own.push(...w.slice(4));
    else if (w[0] === "H") part = w[1];
    else if (w[0] === "h" && part === "does" && w.length === 4) tools[w[1]] = { deed: w[2], class: w[3] };
    else if (w[0] === "h" && part === "hosted" && w.length === 2) hosted.add(w[1]);
  }
  for (const t of own) if (!hosted.has(t) && !(t in tools)) tools[t] = "read";
  return { tools };
}

function load() {
  const suite = read(path.join(here, "desk", "suite.yaml"));
  const nn = beside("nina-narratives", "NINA_NARRATIVES");
  const ops = read(path.join(nn, "ontology", "fields", "desk.yaml")).operations;
  const plugins = {};
  for (const [name, s] of Object.entries(suite.plugins)) {
    const dir = beside(s.repo, envOf[s.repo] || "");
    const man = read(path.join(dir, "plugin.yaml")), ad = adapterOf(dir);
    const tests = new Set();
    for (const g of s.go) {
      const pkg = path.join(dir, g.dir, g.pkg);
      for (const f of fs.readdirSync(pkg).filter((f) => f.endsWith("_test.go")))
        for (const m of fs.readFileSync(path.join(pkg, f), "utf8").matchAll(/^func (Test\w+)\(/gm)) tests.add(m[1]);
    }
    plugins[name] = { dir, version: man.version, tools: (man.module?.tools || []).map((t) => t.name), adapter: ad.tools || {}, tests };
  }
  return { suite, nn, ops, plugins };
}

const run = (cmd, args, opts) => {
  console.log(`\n$ ${[cmd, ...args].join(" ")}${opts?.cwd ? `   (in ${opts.cwd})` : ""}`);
  return spawnSync(cmd, args, { stdio: "inherit", ...opts }).status === 0;
};

const { suite, nn, ops, plugins } = load();

if (process.argv.includes("--control")) { // each wrong map is caught
  const clone = () => JSON.parse(JSON.stringify(suite));
  const cases = [
    ["an operation left out", (s) => { delete s.operations.share_document; }],
    ["a coming operation already provided", (s) => { s.coming = { ...s.coming, change_document: { plugin: "google-services", tool: "google_doc_change" } }; delete s.operations.change_document; }],
    ["a tool renamed", (s) => { s.operations.invite.tool = "google_calendar_ask"; }],
    ["a test that does not exist", (s) => { s.operations.change_document.tests = ["TestNothing"]; }],
    ["a deed tied to the wrong operation", (s) => { s.operations.remove_document.tool = "google_doc_change"; }],
    ["a version not yet there", (s) => { s.plugins.feeds.version = "99.0.0"; }],
  ];
  let ok = check(suite, ops, plugins).length === 0;
  if (!ok) console.log("CONTROL: the map itself is wrong:\n  " + check(suite, ops, plugins).join("\n  "));
  for (const [what, spoil] of cases) {
    const s = clone(); spoil(s);
    const bad = check(s, ops, plugins);
    console.log(`${bad.length ? "caught" : "MISSED"}: ${what}${bad.length ? " (" + bad[0] + ")" : ""}`);
    ok = ok && bad.length > 0;
  }
  process.exit(ok ? 0 : 1);
}

const bad = check(suite, ops, plugins);
for (const [op, m] of Object.entries(suite.operations)) console.log(`${op.padEnd(16)} ${m.plugin}/${m.tool}  ${m.tests.join(", ")}`);
if (bad.length) { console.error("\nthe map is wrong:\n  " + bad.join("\n  ")); process.exit(1); }
const soon = Object.keys(suite.coming || {});
console.log(`\nthe map: ${Object.keys(ops).length - soon.length} operations, each with its tool and tests${soon.length ? `; coming: ${soon.join(", ")}` : ""}`);
if (process.argv.includes("--map")) process.exit(0);

let ok = run(process.env.PYTHON || "python3", [path.join(nn, "ontology", "providers.py"), "--strict", ...Object.values(plugins).map((p) => p.dir)]);
for (const [name, s] of Object.entries(suite.plugins)) {
  const p = plugins[name];
  const names = [...new Set(Object.values(suite.operations).filter((m) => m.plugin === name).flatMap((m) => m.tests))];
  for (const g of s.go)
    ok = run("go", ["test", "-count=1", "-run", `^(${names.join("|")})$`, g.pkg],
      { cwd: path.join(p.dir, g.dir), env: { ...process.env, GOWORK: "off", ...(g.env || {}) } }) && ok;
}
console.log(ok ? "\nthe desk's suite passed" : "\nthe desk's suite FAILED");
process.exit(ok ? 0 : 1);
