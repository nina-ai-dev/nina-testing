// The personas, as one group (the user, 2026-12-19: "group all persona-* plugins into one"), run on persona-elio. Q5
// (claudia): a tester switches to the persona; she is that persona (her personas' active one, and it listed), then
// switched back to Nina, as she was. No model needed: the switch is her own action, as her persona card does it.
const active = async (state) => (await state()).facts?.personas?.active || "";
async function becomes(state, name, ms = 30_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) if ((await active(state)) === name) return true;
  return false;
}
export default async function ({ act, state, name }) {
  const who = (name || "persona-elio").replace(/^persona-/, "");
  const was = (await active(state)) || "nina";
  try {
    const listed = ((await state()).facts?.personas?.list || []).map((p) => p.name);
    if (!listed.includes(who)) return { ok: false, seen: `${who} not among her personas (${listed.join(", ")})` };
    const r = await act("persona", who);
    if (!r.ok) return { ok: false, seen: `switching to ${who} refused: ${r.error}` };
    if (!(await becomes(state, who))) return { ok: false, seen: `still ${await active(state)} 30 s after switching to ${who}` };
    return { ok: true, seen: `${who} is here (her personas' active one)` };
  } finally {
    await act("persona", was);
    await becomes(state, was);
  }
}
