// feeds, Q5: a tester asks for the news; one feeds tool runs and answers done (nina-controller, the example; claudia:
// the shared asked/verdict of _model.mjs).
import { asked, verdict } from "./_model.mjs";
export default async (c) => verdict(await asked(c, "What's in the news today?", /^(feeds_|news$|nina_news_)/), "feeds tool");
