// feeds, Q5: a tester asks for the news; one feeds tool runs and answers done (nina-controller, the example; claudia:
// the task-model guard of _model.mjs, so a target nobody set up says blocked rather than "no feeds tool called").
import { asked, line } from "./_model.mjs";
export default async function (c) {
  const { why, t } = await asked(c, "What's in the news today?", /^(feeds_|news$|nina_news_)/);
  if (why) return { ok: false, seen: why };
  if (!t) return { ok: false, seen: "no feeds tool called in 90 s" };
  return { ok: !t.error && /^done/.test(t.result || ""), seen: line(t) };
}
