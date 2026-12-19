// tuya, Q5 (revisor): a tester asks what Tuya devices they have; her tasks ask tuya and the answer is said (with no
// account linked, that it has none or how to link one).
import { question } from "./lib/voice.mjs";
export default (c) => question(c, "What Tuya devices do I have?", /^tuya_/, /\S/, "tuya's answer");
