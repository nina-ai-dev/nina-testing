// kitchen, Q5 (revisor): a tester asks what is in the pantry; her voice reads kitchen (kitchen_stock, her own read:
// T1) and the answer is said. Since kitchen 0.6.0 there is nothing to set up (Mealie and Grocy taken out, the user
// 2026-12-20), so its read answers on any Nina: no longer "blocked: no Grocy here".
import { question } from "./lib/voice.mjs";
export default async (c) => question(c, "What do we have in the pantry?", /^kitchen_/, /\S/, "kitchen's answer");
