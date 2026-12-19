// baseline-report.mjs: one table of the plugin baseline from lifecycle.mjs's reports, one per target
// (scripts/baseline.sh). Each row says where it ran; a plugin run on both is listed for each, and said so.
//
//   node scripts/baseline-report.mjs OUT.md reports/lifecycle-A.json [reports/lifecycle-B.json ...]
import { readFileSync, writeFileSync } from "node:fs";

const [out, ...ins] = process.argv.slice(2);
if (!out || !ins.length) { console.error("usage: baseline-report.mjs OUT.md lifecycle-*.json..."); process.exit(2); }
const qs = ["q1", "q2", "q3", "q4", "q5", "q6"];
const word = (x) => (x || "").split(":")[0] || "";
const esc = (s) => String(s || "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const rows = [];
for (const f of ins) {
  const r = JSON.parse(readFileSync(f, "utf8"));
  for (const row of r.rows) rows.push({ ...row, target: r.target, from: f });
}
const twice = new Set(rows.map((r) => r.plugin).filter((p, i, a) => a.indexOf(p) !== i));
const count = (q, w) => rows.filter((r) => word(r[q]) === w).length;
const life = rows.filter((r) => ["q1", "q2", "q3", "q4", "q6"].every((q) => !/^FAIL/.test(r[q] || ""))).length;
const md = [
  `# Plugin baseline, ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
  "",
  `From ${ins.map((f) => f.replace(/^.*\//, "")).join(", ")}. Each plugin once (scripts/baseline.sh)${twice.size ? `; run on both: ${[...twice].join(", ")}` : ""}.`,
  "",
  `Lifecycle (Q1-Q4, Q6) without a FAIL: ${life} of ${rows.length}. Q5 (one sunny-day call): ${count("q5", "pass")} pass, ${count("q5", "FAIL")} FAIL, ${count("q5", "blocked")} blocked, ${count("q5", "pending")} pending.`,
  "",
  "| plugin | target | Q1 install | Q2 settings | Q3 Test | Q4 restart | Q5 one call | Q6 uninstall |",
  "|---|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.plugin} | ${r.target} | ${qs.map((q) => /^(FAIL|blocked)/.test(r[q] || "") ? `**${esc(r[q]).slice(0, 160)}**` : esc(word(r[q]) || r[q])).join(" | ")} |`),
  "",
  "## Details",
  "",
  ...rows.flatMap((r) => [`- **${r.plugin}** (${r.target}): ${qs.map((q) => `${q.toUpperCase()} ${esc(r[q])}`).join("; ")}${r.notes?.length ? ` (${esc(r.notes.join("; "))})` : ""}`]),
].join("\n");
writeFileSync(out, md + "\n");
console.log(md.split("\n").slice(0, 8 + rows.length).join("\n"));
console.log(`\n${out}`);
