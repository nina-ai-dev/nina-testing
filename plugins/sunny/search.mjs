// search, Q5 (claudia): a tester asks her to look something up on the web; her web_search runs and answers done (never
// the desk's google_search, a Workspace search: T2, reports/RELEASE-EMULATOR-2026-12-19.md) (or
// her task's answer, when she hands it over, is not a failure).
import { asked, verdict } from "./_model.mjs";
export default async (c) => verdict(await asked(c, "Search the web for what a heat pump is.", /(^|_)web_search$/), "web search tool");
