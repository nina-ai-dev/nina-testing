// personality, Q5 (K7 of plugins/SKILLS-TEST-DESIGN.md, nina-controller): her personality's own: a thing kept for
// somebody. "Keep in mind that Ana prefers tea." is kept by her told card (home_told, KEEP: her memory of the people
// around her), then "What does Ana like?" is answered from it (tea said). Mail at home is google-services' test, not
// hers. (The promise kept on an arrival, K7's other half, needs the presence step: the release check's.)
// CONTROL: before it is kept, Ana's taste is not said as tea (nothing invented); after, it is.
import { ok, outcome } from "./lib/voice.mjs";
const short = (s, n = 70) => String(s || "").replace(/\s+/g, " ").slice(0, n);

export default async function (c) {
  const name = `Ana${Math.floor(Math.random() * 900 + 100)}`; // a person only this run knows: nothing kept before it
  const before = await c.act("type", `What does ${name} like to drink?`);
  if (before?.error) return { ok: false, seen: `not typed: ${before.error}` };
  const r0 = await c.until((e) => e.ev === "reply_done", 90_000);
  if (r0 && /\btea\b/i.test(r0.said || "")) return { ok: false, seen: `CONTROL: tea said before it was kept: ${short(r0.said)}` };
  // the keeping turn: its calls only (events before it, the CONTROL's own lookups, are not its)
  await new Promise((r) => setTimeout(r, 3000)); const at0 = c.seen.length;
  const typed = await c.act("type", `Keep in mind that ${name} prefers tea.`);
  if (typed?.error) return { ok: false, seen: `not typed: ${typed.error}` };
  const keepRe = /^(home_told|keep|memory|remember)\w*$/;
  const kt = await c.until((e) => c.seen.indexOf(e) >= at0 && e.ev === "tool" && keepRe.test(e.name || ""), 90_000);
  const k = { t: kt, o: kt ? outcome(kt.result) : null };
  if (!k.t) { const other = c.seen.slice(at0).filter((e) => e.ev === "tool").map((e) => `${e.name} ${outcome(e.result).status}`);
    return { ok: false, seen: `not kept: no ${keepRe} call in 90 s${other.length ? ` (its calls: ${other.join(", ")})` : ""}` }; }
  if (!ok(k.o)) return { ok: false, seen: `${k.t.name} ${k.o.status}: ${short(k.o.text)}` };
  const from = c.seen.indexOf(k.t);
  await c.until((e) => e.ev === "reply_done" && c.seen.indexOf(e) > from, 60_000);
  const at = c.seen.length;
  const q = await c.act("type", `What does ${name} like to drink?`);
  if (q?.error) return { ok: false, seen: `kept (${k.t.name}); asked again: ${q.error}` };
  const a = await c.until((e) => e.ev === "reply_done" && c.seen.indexOf(e) >= at, 90_000);
  return /\btea\b/i.test(a?.said || "") ? { ok: true, seen: `${k.t.name} ${outcome(k.t.result).status}; then said: ${short(a.said)}` }
    : { ok: false, seen: `${k.t.name} ${outcome(k.t.result).status}; then: ${a ? short(a.said) : "no reply in 90 s"}` };
}
