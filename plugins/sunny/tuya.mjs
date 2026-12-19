// tuya, Q5 (revisor): a tester asks what Tuya devices they have; her tasks ask tuya and the answer is said (with no
// account linked, that it has none or how to link one).
import { question } from "./lib/voice.mjs";
// Not signed in to Smart Life (a harness has no Tuya account, nor a fake one): blocked, not failed, when her answer says
// so honestly (nina-controller, 2026-12-19).
export default async (c) => {
  const r = await question(c, "What Tuya devices do I have?", /^tuya_/, /\S/, "tuya's answer");
  return !r.ok && /not signed in to Smart Life/i.test(r.seen) ? { ok: false, seen: `blocked: no Smart Life account here (${r.seen.slice(0, 80)})` } : r;
};
