// shared by the sunny-day tests (not a plugin: lifecycle.mjs runs only plugins/sunny/NAME.mjs for a NAME it tests).
// A typed turn needs her task model (her keys, a person's: an app or harness nobody set up has none): without it a
// turn cannot run, and the test says so in its cell rather than failing on a tool never called.
export async function noModel(state) {
  const n = (await state()).facts?.narration?.state;
  // blocked only when she says so: a harness publishes no narration facts and her typed turns still run there
  return n && !n.available ? "blocked: no task model on this target (its keys are a person's to set up)" : "";
}
// the first of her tool events whose name matches, after a typed turn
export async function asked({ act, until, state }, words, tool, ms = 90_000) {
  const why = await noModel(state);
  if (why) return { why };
  const r = await act("type", words);
  if (!r.ok) return { why: `the typed turn was refused: ${r.error}` };
  return { t: await until((e) => e.ev === "tool" && tool.test(e.name || ""), ms) };
}
export const line = (t) => `${t.name}: ${String(t.result || "").replace(/\s+/g, " ").slice(0, 70)}`;
