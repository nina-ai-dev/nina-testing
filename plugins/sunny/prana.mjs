// prana, Q5 (revisor): a tester boosts the ventilation in the kitchen; her voice's home call is done, and on a harness
// with the invented Prana unit (FAKEPRANA_PORT set) the unit was sent a command.
import { ask, ok } from "./lib/voice.mjs";
export default async function (c) {
  const port = process.env.FAKEPRANA_PORT;
  const log = async () => { try { return port ? (await (await fetch(`http://127.0.0.1:${port}/fake/log`)).text()).split("\n").filter(Boolean) : []; } catch { return []; } };
  const before = (await log()).length;
  const q = await ask(c, "Boost the ventilation in the kitchen.", /^home_/);
  if (!q.t || !ok(q.o)) return { ok: false, seen: q.seen };
  if (!port) return { ok: true, seen: q.seen };
  await new Promise((r) => setTimeout(r, 8000));
  const sent = (await log()).slice(before);
  return { ok: sent.length > 0, seen: `${q.seen}; the unit was sent ${sent.length ? sent.join(" / ").slice(0, 60) : "nothing"}` };
}
