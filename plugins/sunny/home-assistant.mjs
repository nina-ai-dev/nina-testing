// home-assistant, Q5 (revisor): a tester turns on a light; her voice's home call is done (sent to Home Assistant).
// On a harness with the invented Home Assistant (FAKEHA_PORT set), its light.hallway is on after.
import { ask, ok } from "./lib/voice.mjs";
export default async function (c) {
  const port = process.env.FAKEHA_PORT;
  if (port) { // off first, so the request changes something ("It is already so" is no test of it)
    await fetch(`http://127.0.0.1:${port}/fake/set`, { method: "POST", body: JSON.stringify({ entity: "light.hallway", state: "off", attributes: {} }) }).catch(() => {});
    await new Promise((r) => setTimeout(r, 3000)); // her home reads it before the turn
  }
  const q = await ask(c, "Turn on the hallway light.", /^home_/);
  if (!q.t || !ok(q.o)) return { ok: false, seen: q.seen };
  if (!port) return { ok: true, seen: q.seen };
  await new Promise((r) => setTimeout(r, 5000));
  const tok = (await import("node:fs")).readFileSync(`${process.env.RELEASE_DIR || process.env.DIR}/fakeha.token`, "utf8").trim();
  const s = await (await fetch(`http://127.0.0.1:${port}/api/states/light.hallway`, { headers: { Authorization: `Bearer ${tok}` } })).json().catch(() => ({}));
  return { ok: s.state === "on", seen: `${q.seen}; light.hallway ${s.state}` };
}
