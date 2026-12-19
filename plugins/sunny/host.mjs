// host, Q5 (revisor): a tester asks how warm the machine is; host's temperature is read and said in degrees.
import { question } from "./lib/voice.mjs";
export default (c) => question(c, "How warm is this machine right now?", /^host_temperature$/, /\d+(\.\d+)? ?(°|degrees)/i, "a temperature");
