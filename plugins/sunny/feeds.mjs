// feeds, Q5: a tester asks for the news; one feeds tool runs and answers done (nina-controller, the example).
export default async function ({ act, until }) {
  await act("type", "What's in the news today?");
  const t = await until((e) => e.ev === "tool" && /^(feeds_|news$)/.test(e.name || ""), 90_000);
  if (!t) return { ok: false, seen: "no feeds tool called in 90 s" };
  return { ok: !t.error && /^done/.test(t.result || ""), seen: `${t.name}: ${String(t.result).slice(0, 60)}` };
}
