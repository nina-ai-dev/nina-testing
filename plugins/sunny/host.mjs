// host, Q5 (revisor): a tester asks how warm the machine is; host's temperature is read and said in degrees (in digits or in words: "seventy four degrees", 2026-12-19).
import { question } from "./lib/voice.mjs";
export default (c) => question(c, "How warm is this machine right now?", /^host_temperature$/, /(\d+(\.\d+)?|\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b[- a-z]*) ?(°|degrees)/i, "a temperature");
