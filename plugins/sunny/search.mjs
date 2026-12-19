// search, Q5 (claudia): a tester asks her to look something up on the web; her web search runs and answers done (or
// her task's answer, when she hands it over, is not a failure).
import { asked, verdict } from "./_model.mjs";
export default async (c) => verdict(await asked(c, "Search the web for what a heat pump is.", /web_search|google_search|^search/), "web search tool");
