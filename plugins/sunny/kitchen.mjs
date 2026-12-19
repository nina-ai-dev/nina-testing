// kitchen, Q5 (revisor): a tester asks what is in the pantry; her tasks ask kitchen and the answer is said (with
// nothing set up, that it is not set up).
import { question } from "./lib/voice.mjs";
export default (c) => question(c, "What do we have in the pantry?", /^kitchen_/, /\S/, "kitchen's answer");
