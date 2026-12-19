// search, Q5 (claudia): a tester asks her to look something up on the web; her web search runs and answers done.
// (On Nina Pocket 172 its Test said "it offers her tasks no tools of its own": then no search tool is called, a FAIL.)
import { asked, line } from "./_model.mjs";
export default async function (c) {
  const { why, t } = await asked(c, "Search the web for what a heat pump is.", /web_search|search/);
  if (why) return { ok: false, seen: why };
  if (!t) return { ok: false, seen: "no web search tool called in 90 s" };
  return { ok: !t.error && /^done/.test(t.result || ""), seen: line(t) };
}
