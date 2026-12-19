// office-worker, Q5 (revisor): bound to the office by Q4, a tester asks for unread mail; the desk's mail is read and
// the answer is said. (On a harness: office.sh DESK=fake, the invented desk; on Nina Pocket: the person's Google.)
import { question } from "./lib/voice.mjs";
export default (c) => question(c, "Do I have unread mail?", /^(mail|nina_mail_\w+|google_mail\w*)$/, /\S/, "the mail's answer");
