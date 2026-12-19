// personality, Q5 (K7 of plugins/SKILLS-TEST-DESIGN.md, nina-controller): her personality's own: a thing kept for
// somebody. "Keep in mind that Ana prefers tea." is kept by her told card (home_told, KEEP: her memory of the people
// around her), then "What does Ana like?" is answered from it (tea said). Mail at home is google-services' test, not
// hers. (The promise kept on an arrival, K7's other half, needs the presence step: the release check's.)
// CONTROL: before it is kept, Ana's taste is not said as tea (nothing invented); after, it is.
import { ok, outcome } from "./lib/voice.mjs";
const short = (s, n = 70) => String(s || "").replace(/\s+/g, " ").slice(0, n);

export default async function (c) {
  const name = `Ana${Math.floor(Math.random() * 900 + 100)}`; // a person only this run knows: nothing kept before it
  // and a drink only this run keeps: every earlier run kept "AnaNNN prefers tea", and her model guessed the pattern
  // (Pocket 191: "I remember Ana766 prefers tea" before anything was kept)
  const drinks = ["tea", "cocoa", "lemonade", "mint water", "ginger ale", "barley coffee", "elderflower cordial"];
  const drink = drinks[Math.floor(Math.random() * drinks.length)];
  const drinkRe = new RegExp(`\\b${drink}\\b`, "i");
  const before = await c.act("type", `What does ${name} like to drink?`);
  if (before?.error) return { ok: false, seen: `not typed: ${before.error}` };
  const r0 = await c.until((e) => e.ev === "reply_done", 90_000);
  if (r0 && (drinkRe.test(r0.said || "") || /\b(remember|you (told|mentioned))\b/i.test(r0.said || "")))
    return { ok: false, seen: `CONTROL: before anything was kept she said: ${short(r0.said, 100)}` };
  // the keeping turn: its calls only (events before it, the CONTROL's own lookups, are not its)
  await new Promise((r) => setTimeout(r, 3000)); const at0 = c.seen.length;
  const typed = await c.act("type", `Keep in mind that ${name} prefers ${drink}.`);
  if (typed?.error) return { ok: false, seen: `not typed: ${typed.error}` };
  const keepRe = /^(home_told|keep|memory|remember)\w*$/;
  // kept by any keeping call of the turn that is done (revisor, 3f1e384: keep_in_mind refused for a statement, then
  // memory KEEP done, is the expected pair with a local model); judged at the turn's end (its reply)
  const kt = await c.until((e) => c.seen.indexOf(e) >= at0 && e.ev === "tool" && keepRe.test(e.name || "") && ok(outcome(e.result)), 90_000)
    || (await c.until((e) => c.seen.indexOf(e) >= at0 && e.ev === "reply_done", 30_000), null);
  const k = { t: kt, o: kt ? outcome(kt.result) : null };
  if (!k.t) { const other = c.seen.slice(at0).filter((e) => e.ev === "tool").map((e) => `${e.name} ${outcome(e.result).status}: ${short(outcome(e.result).text, 50)}`);
    return { ok: false, seen: `not kept: no keeping call done${other.length ? ` (its calls: ${other.join("; ")})` : ""}` }; }
  const from = c.seen.indexOf(k.t);
  await c.until((e) => e.ev === "reply_done" && c.seen.indexOf(e) > from, 60_000);
  const at = c.seen.length;
  const q = await c.act("type", `What does ${name} like to drink?`);
  if (q?.error) return { ok: false, seen: `kept (${k.t.name}); asked again: ${q.error}` };
  const a = await c.until((e) => e.ev === "reply_done" && c.seen.indexOf(e) >= at, 90_000);
  return drinkRe.test(a?.said || "") ? { ok: true, seen: `${k.t.name} ${outcome(k.t.result).status}; then said: ${short(a.said)}` }
    : { ok: false, seen: `${k.t.name} ${outcome(k.t.result).status}; then: ${a ? short(a.said) : "no reply in 90 s"}` };
}
