// communication, Q5 (claudia): WhatsApp is linked by a person, by hand (never from a test). The simplest thing a tester
// does that sends nothing: asks who is in their WhatsApp contacts; her contacts facility (which communication provides)
// answers, done, or in words that WhatsApp is not linked yet. Never a send: a linked number reaches real people.
import { asked, line } from "./_model.mjs";
export default async function (c) {
  const { why, t } = await asked(c, "Who do I have in my WhatsApp contacts?", /contact|whatsapp|communication/);
  if (why) return { ok: false, seen: why };
  if (!t) return { ok: false, seen: "no contacts or WhatsApp tool called in 90 s" };
  const said = String(t.result || "");
  return { ok: /^done/.test(said) || /not linked|link/i.test(said), seen: line(t) };
}
