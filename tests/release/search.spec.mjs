// T2 (reports/BASELINE-2026-12-19-lifecycle.md): her web search, when it works and when it does not. A web question
// typed to her voice (voiceTurn, VOICE_TURNS=1: her voice's cloud model) is judged by her web_search call and by her
// search log (stream "search": searched {backend} or failed {errors}), never by her words. claudia, 2026-12-19,
// reproduced on a harness of nina-live main (office.sh, house) and on Nina Pocket's emulator:
//
//   her config's search           her search plugin   what a web question gets
//   enabled: false (office.sh's)  either              no web_search at all: her task takes another tool (the local
//                                                     model, the desk's google_search, a Workspace search: refused,
//                                                     "no world on the desk") or answers from memory (the cloud one)
//   enabled, no grounding models  not installed       web_search offered, and it fails every time ("the web search
//   (packaging/deb: a desktop)                        failed: ", no backend to ask)
//   enabled                       installed           done, from her plugin (backend "plugin")
//   enabled + grounding (Pocket)  not installed       Gemini's grounding (gemini-3.8-flash): as the model answers
//                                                     (2026-12-19 its 503s and timeouts)
//
// The office.sh harness writes search.enabled false, which no install has (packaging/deb and the Pocket have it on):
// these cases skip there, saying so. Installs restart her: not in quiet hours. Her store is left as it was.
import fs from "node:fs";
import { test, expect, voiceTurn, doAction, settings, herDb, logSeq, DIR, ADB } from "./release.mjs";

const VOICE = process.env.VOICE_TURNS === "1";
const MARKET = process.env.RELEASE_MARKETPLACE || "";
const quiet = (h = new Date().getHours()) => h >= 3 && h < 8;
// each case its own question, in a conversation of its own (her sleep ends the one before): asked twice in one, her
// voice answered the second from the first and searched nothing (2026-12-19)
const ASKS = { installed: "Search the web for what a heat pump is.", absent: "Search the web for the opening hours of the Louvre." };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// her config's search, on a harness (DIR/nina/nina.yaml); a phone's is the Pocket's own (on)
const searchOff = () => {
  if (!DIR) return false;
  const y = fs.readFileSync(`${DIR}/nina/nina.yaml`, "utf8");
  return /^search:\s*\n\s+enabled:\s*false/m.test(y) || /^search:\s*\{\s*enabled:\s*false/m.test(y);
};
// her searches' own backends in her config (search: searxng or models): a real Nina's (Pascal's SearXNG and grounding,
// 2026-12-19) answers a web question with no search plugin; a harness's has none, and T2 is that case
const ownBackend = () => {
  if (!DIR) return false;
  const y = fs.readFileSync(`${DIR}/nina/nina.yaml`, "utf8"), m = y.match(/^search:[^\n]*\n((?:[ \t]+.*\n|[ \t]*\n)*)/m);
  return !!m && /^\s+(searxng|models):\s*\S/m.test(m[1]);
};
// her settings once her panel answers again (an install or an uninstall ends her where her service starts her again)
async function back(ms = 120_000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(2000)) try { const s = await settings(); if (s.market) return s; } catch {}
  throw new Error(`her panel did not come back within ${ms / 1000} s`);
}
const installed = async () => ((await back()).market.installed || []).some((i) => i.name === "search");
// search installed or not, through her store; settled after (scripts/lifecycle.mjs: 10 s, then not "starting")
async function haveSearch(want) {
  if ((await installed()) === want) return;
  if (want) {
    let s = await back();
    if (MARKET && !(s.market.marketplaces || []).some((k) => k.from === MARKET)) await doAction("plugin_market_add", MARKET);
    s = await back();
    const offer = (s.market.available || []).find((a) => a.name === "search");
    expect(offer, "her store offers search").toBeTruthy();
    const r = await doAction("plugin_install", `search@${offer.marketplace}`);
    expect(r.error, "search installed").toBeUndefined();
  } else {
    expect((await doAction("plugin_uninstall", "search")).error, "search uninstalled").toBeUndefined();
  }
  await sleep(10_000);
  for (const end = Date.now() + 90_000; Date.now() < end; await sleep(1500)) {
    const e = ((await back()).market.installed || []).find((i) => i.name === "search");
    if (want ? e && e.state !== "starting" : !e) break;
  }
  await sleep(5000); // her restart after the change: her voice back before the turn
  await back();
}
// a model provider that refused for its quota or was down: the environment's, not hers
const OUTAGE = /\b(Error 429|RESOURCE_EXHAUSTED|exceeded your current quota|Error 50[03]|UNAVAILABLE|overloaded|Request aborted)\b/i;

// her search log since seq: [{kind: searched | failed, backend, errors}]
function searches(since) {
  const db = herDb();
  try {
    return db.prepare("select kind, data from events where seq > ? and stream = 'search' order by seq").all(since)
      .map((r) => ({ kind: r.kind, ...JSON.parse(r.data || "{}") }));
  } finally { db.close(); }
}
async function ask(words) {
  await voiceTurn("Nina, go to sleep.", 30_000);
  const seq = await logSeq();
  const t = await voiceTurn(words, 90_000);
  // her voice refused to start (its key's project): nothing of search was asked; said as that, not as a search's fault
  expect(/her voice did not start/.test(t.error || "") ? t.error : undefined, `"${words}"`).toBeUndefined();
  const web = t.calls.filter((c) => c.name === "web_search");
  const log = searches(seq);
  test.info().annotations.push({ type: "turn", description: `${t.calls.map((c) => `${c.name} ${c.result?.status}`).join("; ") || "no call"} | search log: ${JSON.stringify(log).slice(0, 300)} | ${t.reply ?? t.error}` });
  return { t, web, log };
}

test.describe("T2 her web search", () => {
  test.describe.configure({ timeout: 360_000 });
  let had;
  test.beforeAll(async () => {
    test.skip(!VOICE, "her voice's turns (a cloud model): VOICE_TURNS=1");
    test.skip(!DIR && !ADB, "no RELEASE_DIR or RELEASE_ADB: her event log, a local target's or an emulator's");
    test.skip(searchOff(), "this harness's config has search.enabled false (office.sh's), which no install has: packaging/deb and the Pocket have it on");
    test.skip(quiet(), "quiet hours: installs restart her, not from 03:00 to 08:00");
    had = await installed();
  });
  test.afterAll(async () => { if (had !== undefined) await haveSearch(had); });

  test("search installed: a web question is answered by web_search, from her search plugin", async () => {
    await haveSearch(true);
    const { web, log } = await ask(ASKS.installed);
    expect(web.length, "her web_search called").toBeGreaterThan(0);
    expect(web.at(-1).result?.status, `web_search: ${web.at(-1).result?.text}`).toBe("done");
    expect(log.find((l) => l.kind === "searched")?.backend, "her search log: searched, by her plugin").toBe("plugin");
  });

  test("CONTROL search not installed: a web question is never a web_search that fails", async () => {
    // a desktop (no grounding models) offers web_search with nothing to ask: it fails every time (T2, 2026-12-19)
    test.fail(!!DIR && !ownBackend(), "T2: with search on and no search plugin, web_search is offered with no backend and fails");
    await haveSearch(false);
    const { web, log } = await ask(ASKS.absent);
    test.skip(!web.length, "she called no web_search (answered from her own knowledge): the case did not run");
    const failed = web.filter((c) => c.result?.status === "error");
    // her grounding model refused for its key's quota or an outage (G5, Pocket 180, 2026-12-19: gemini-3.8-flash "Error
    // 429 ... exceeded your current quota"): a backend that was there and said no, not web_search offered with none
    const fails = log.filter((l) => l.kind === "failed"), errs = fails.flatMap((l) => l.errors || []);
    test.skip(failed.length > 0 && errs.length > 0 && errs.every((e) => OUTAGE.test(e)),
      `her grounding model's quota or an outage, not a missing backend: ${errs.join(" | ").slice(0, 200)}`);
    expect(failed.map((c) => c.result?.text), `web_search failed (her search log: ${JSON.stringify(log.filter((l) => l.kind === "failed")).slice(0, 200)})`).toEqual([]);
  });
});
