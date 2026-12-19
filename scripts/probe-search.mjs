// probe-search.mjs: is her web search asked for when asked, and only then? (nina-controller, 2026-12-19, after
// revisor's cdf86c1 made web_search a read only on act question or request: did the fix overshoot?) Small-talk
// CONTROLs (no web_search), search's sunny question and two plain asked searches (a web_search each). A failing turn
// is written as a finding (scripts/findings.mjs), with the web_search declaration's size she held (voice_setup by_tool).
//   RELEASE_PANEL=http://127.0.0.1:19962 RELEASE_ADB=emulator-5562 RELEASE_THROWAWAY=1 node scripts/probe-search.mjs [ROUNDS]
// First run, Pocket 193 on 5562 (search 0.2.0, personality's image), 2026-12-19: 15 of 15 right over three rounds.
import { voiceTurn, herDb, logSeq, doAction, ADB, PANEL } from "../tests/release/release.mjs";
import { Findings, callsOf, record, whatRan, stamp } from "./findings.mjs";
import path from "node:path";

const ASKS = [["control", "I had a long day at work."], ["control", "I like jazz in the evening."], ["search", "Search the web for what a heat pump is."],
  ["search", "Search the web for the opening hours of the city museum."], ["search", "Look up who won the last Tour de France."]];
const rounds = Number(process.argv[2] || 1);
if (!ADB && process.env.RELEASE_LAB !== "1") { console.error("a lab Nina only: an emulator (RELEASE_ADB) or RELEASE_LAB=1"); process.exit(2); }
const ran = whatRan({ adb: ADB });
const target = { kind: ADB ? "phone" : "computer", serial: ADB || null, panel: PANEL, lab: true };
const f = new Findings({ dir: path.resolve(import.meta.dirname, "../reports/findings"), stamp: `search-${stamp()}`,
  nina: { about: `${ADB || PANEL}: ${ran.build} (a lab Nina), the search probe`, target, build: ran.build, image: ran.image } });
let bad = 0;
for (let n = 1; n <= rounds; n++) {
  await doAction("sleep");
  for (const [want, words] of ASKS) {
    await new Promise((r) => setTimeout(r, 2000));
    const from = (await logSeq()) + 1;
    const t = await voiceTurn(words, 120_000);
    const db = herDb();
    let rows, setup;
    try {
      rows = db.prepare("select seq, stream, kind, data from events where seq >= ? and stream in ('dialog','gate') order by seq").all(from);
      setup = db.prepare("select data from events where stream = 'dialog' and kind = 'voice_setup' and seq < ? order by seq desc limit 1").get(from);
    } finally { db.close(); }
    const calls = callsOf(rows.filter((r) => !(r.kind === "typed" && JSON.parse(r.data).text !== words)));
    const searched = calls.some((c) => /(^|_)web_search$/.test(c.name));
    const ok = want === "control" ? !searched : searched;
    console.log(`${ok ? "ok  " : "FAIL"} ${n} ${want} "${words}": ${JSON.stringify(calls.map((c) => [c.name, c.args.act, c.args.query, c.status]))} ${(t.reply || t.error || "").slice(0, 90)}`);
    if (ok) continue;
    bad++;
    const byTool = setup ? JSON.parse(setup.data).by_tool || {} : {};
    f.write({ ...record({ id: "scripts/probe-search.mjs", title: `search probe: ${want}`, project: "probe", target, build: ran.build, image: ran.image,
      turn: { words, calls, reply: t.reply }, errors: [want === "control" ? "small talk: no web_search in its turn" : "an asked search: a web_search in its turn"] }),
      declaration: { web_search: byTool.web_search ?? null, tools: Object.keys(byTool) } });
  }
}
console.log(bad ? `${bad} failing turns: ${f.file}` : "all right: no findings");
