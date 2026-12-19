// travel, Q5 (claudia): a tester asks for the next train between two cities; a travel tool runs and answers done.
// Public timetables only: nothing of the person's is sent.
import { asked, line } from "./_model.mjs";
export default async function (c) {
  const { why, t } = await asked(c, "When is the next train from Berlin to Hamburg?", /^travel_/);
  if (why) return { ok: false, seen: why };
  if (!t) return { ok: false, seen: "no travel tool called in 90 s" };
  return { ok: !t.error && /^done/.test(t.result || ""), seen: line(t) };
}
