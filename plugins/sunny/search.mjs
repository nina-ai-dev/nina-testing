// search, Q5 (claudia): a tester asks her to look something up on the web; her web_search runs and answers done (never
// the desk's google_search, a Workspace search: T2, reports/RELEASE-EMULATOR-2026-12-19.md) (or
// her task's answer, when she hands it over, is not a failure).
import { asked, verdict } from "./_model.mjs";
// CONTROL first (the user, 2026-12-19: "When search plugin enabled, anything what I say, she do the search and mix the
// result from the search into conversation. The search is kind of too active."): small talk asks for no search; a
// web_search in its turn is a FAIL, whatever she then says.
const SMALL_TALK = ["I had a long day at work.", "I like jazz in the evening."];
export default async (c) => {
  for (const words of SMALL_TALK) {
    await new Promise((r) => setTimeout(r, 2000)); const at = c.seen.length;
    const t = await c.act("type", words);
    if (t?.error) return { ok: false, seen: `not typed: ${t.error}` };
    await c.until((e) => c.seen.indexOf(e) >= at && e.ev === "reply_done", 60_000);
    const searched = c.seen.slice(at).find((e) => e.ev === "tool" && /(^|_)web_search$/.test(e.name || ""));
    if (searched) return { ok: false, seen: `CONTROL: "${words}" made a web_search (${JSON.stringify(searched.args?.query || "").slice(0, 60)}): too active` };
  }
  return verdict(await asked(c, "Search the web for what a heat pump is.", /(^|_)web_search$/), "web search tool");
};
