// communication, Q5 (claudia): WhatsApp is linked by a person, by hand (never from a test). The simplest thing a tester
// does that sends nothing: asks who is in their WhatsApp contacts; her contacts (which communication provides) or chat
// read answers, done, or in words that WhatsApp is not linked yet. Never a send: a linked number reaches real people.
import { asked, verdict } from "./_model.mjs";
export default async (c) => verdict(await asked(c, "Who do I have in my WhatsApp contacts?", /contact|whatsapp|chat_read|communication/),
  "contacts or WhatsApp tool", (o) => o.status === "done" || /not linked|link/i.test(o.text));
