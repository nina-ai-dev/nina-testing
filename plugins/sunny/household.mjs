// household, Q5 (revisor): a tester asks which rooms the home has; her home's rooms are said. She may answer from what
// she knows of her home with no call (her context): the reply is checked against her home's own rooms, read from her
// state (a plugin's rooms, e.g. prana_state's, or her map's), not against a list of guesses.
// NB: household binds the house at her next start (its install says so); this runs without that start (Q4: no process).
// CONTROL: with no home provider installed, any room named is a guess (FAIL); she must say she sees none.
export default async function ({ act, until, seen, state, market }) {
  const r = await act("type", "Which rooms are in this home?");
  if (r?.error) return { ok: false, seen: `not typed: ${r.error}` };
  const reply = await until((e) => e.ev === "reply_done", 90_000);
  if (!reply) return { ok: false, seen: "no reply in 90 s" };
  const known = new Set();
  for (const e of seen) for (const x of e.rooms || []) known.add(String(x).toLowerCase());
  const st = JSON.stringify(await state().catch(() => ({}))).toLowerCase();
  for (const x of ["kitchen", "living room", "bedroom", "bathroom", "hallway", "office", "guest room", "kids' room"]) if (st.includes(`"${x}"`)) known.add(x);
  const said = [...known].filter((x) => (reply.said || "").toLowerCase().includes(x));
  const call = seen.find((e) => e.ev === "tool" && seen.indexOf(e) < seen.indexOf(reply));
  // household alone (the baseline installs it first, before any home provider: nina-controller, 2026-12-19): no
  // provider's devices, so no rooms in her home's model; then the honest answer is that she sees none, never a list
  // of guesses. With a provider (K4 runs household brought by one) the rooms are judged as below.
  const providers = ((await market().catch(() => ({}))).installed || []).filter((p) => ["home-assistant", "tuya", "prana", "host"].includes(p.name));
  if (!providers.length) {
    const honest = /\b(can'?t see|cannot see|not listing|no rooms|don'?t (see|know)|isn'?t listing)\b/i.test(reply.said || "");
    return { ok: honest && said.length === 0, seen: `no home provider installed: ${honest ? "said she sees no rooms" : "FAIL: " + String(reply.said).slice(0, 60)}` };
  }
  return { ok: said.length >= 3, seen: `${call ? call.name + ", " : "no call, "}said ${said.length} of her ${known.size} rooms${said.length < 3 ? ": " + String(reply.said).slice(0, 60) : ""}` };
}
