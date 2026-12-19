// google-services, Q5 (claudia): a tester asks what is on their calendar tomorrow; her calendar read runs and answers
// done (read only: nothing is added to a real calendar). Needs the tester's Google sign-in; without it, its refusal
// names the sign-in, a FAIL that says why.
import { asked, line } from "./_model.mjs";
export default async function (c) {
  const { why, t } = await asked(c, "What's on my calendar tomorrow?", /calendar|agenda/);
  if (why) return { ok: false, seen: why };
  if (!t) return { ok: false, seen: "no calendar tool called in 90 s" };
  return { ok: !t.error && /^done/.test(t.result || ""), seen: line(t) };
}
