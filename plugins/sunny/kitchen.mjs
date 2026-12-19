// kitchen, Q5 (revisor): a tester asks what is in the pantry; her tasks ask kitchen and the answer is said (with
// nothing set up, that it is not set up).
import { question } from "./lib/voice.mjs";
// A harness's kitchen has no Mealie or Grocy address (office.sh: its calls answered "not set"): blocked, not failed,
// when that is what its call says (nina-controller, 2026-12-19); the read itself, her voice's own (T1), is the pass's.
export default async (c) => {
  const r = await question(c, "What do we have in the pantry?", /^kitchen_/, /\S/, "kitchen's answer");
  return !r.ok && /is not set up|not set:|its address and API token/i.test(r.seen) ? { ok: false, seen: `blocked: no Grocy here (${r.seen.slice(0, 80)})` } : r;
};
