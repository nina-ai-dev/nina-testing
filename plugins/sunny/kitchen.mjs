// kitchen, Q5: one conversation with a tester through the kitchen's tools, each turn typed and judged by the tool her
// voice or her task calls and its outcome (the user, 2026-12-28: "the kitchen plugin should provide the recipes from
// the net and should store recipes and should store ingredients... test as every other plugin"):
//   1. a recipe found on the web and kept (web_search, then kitchen_page and kitchen_keep by her task)
//   2. her kept recipes read: the pancakes among them (kitchen_recipes)
//   3. what is in the fridge told (kitchen_note), then read (kitchen_stock): the milk there
//   4. the recipe forgotten (kitchen_forget): the next run starts as this one did
// Not here: a recipe's ingredients on "my shopping list". Her voice takes that list to be her agenda's (home_agenda),
// not the kitchen's own (kitchen_recipe_to_list): which list it is waits on the user (2026-12-28).
// Her web search needs a search engine: the search plugin is installed for it when it is not (and taken out after).
// A site that refuses programs (403) is the web's, not a failure: her task takes another result's page (kitchen 0.6.3).
// On a harness with FAKEWEB=1 (nina-live office.sh) her search is fakeweb's, whose recipe search answers first a site
// that refuses programs, then an invented recipe page: the same every run. On the live web most recipe sites refuse
// programs (403, 460), and a run may end with none kept (2026-12-28: five pages refused).
// Before 2026-12-28 this test was one question, "What do we have in the pantry?" (kitchen_stock).
import { asked, outcome, line } from "./_model.mjs";

const MARKET = process.env.NINA_MARKETPLACE_NAME || "nina-plugins";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const text = (t) => outcome(t).text;

export default async function (c) {
  const steps = [];
  const step = (ok, what) => { steps.push(`${ok ? "ok" : "FAIL"} ${what}`); return ok; };
  const done = (ok) => ({ ok, seen: steps.join("; ") });

  // her web search's engine (her web_search fails without one: nina-live office.sh)
  let searchAdded = false;
  const installed = ((await c.market().catch(() => ({}))).installed || []).map((p) => p.name);
  if (!installed.includes("search")) {
    const r = await c.act("plugin_install", `search@${MARKET}`);
    if (!r.ok && !r.unanswered) return { ok: false, seen: `blocked: her web search has no engine (search not installed: ${r.error})` };
    searchAdded = true;
    await sleep(10_000);
  }
  try {
    // 1. found on the web and kept: a kitchen_keep done, her voice's or her task's (a hand-off's answer alone is not
    // enough). She may ask first which one to keep ("Would you like me to keep that one?"): answered once, as a person
    // would. Her task may call kitchen_keep too early and be told the way (kitchen 0.6.4), or meet a site that refuses
    // programs (0.6.3): judged at the kept recipe, or at her task's answer when it ends without one.
    const k0 = c.seen.length;
    const since = () => c.seen.slice(k0);
    const kept = (e) => (e.ev === "tool" || e.ev === "task_tool") && e.name === "kitchen_keep" && outcome(e).status === "done";
    const ended = (e) => /^note/.test(e.ev || "") && /task's answer/i.test(e.text || "");
    const handed = () => since().some((e) => e.ev === "tool" && e.name === "home_escalate" && outcome(e).status === "done");
    const typed = await c.act("type", "Find a recipe for lemon pancakes on the web and keep it in my recipes");
    if (typed?.error) return { ok: false, seen: `not typed: ${typed.error}` };
    let answered = false, answer = "";
    for (const end = Date.now() + 480_000; Date.now() < end && !since().some(kept); await sleep(500)) {
      const note = since().find(ended);
      if (note) { answer = String(note.text).replace(/^.*?task's answer:\s*/i, ""); await sleep(5000); break; }
      const asks = since().filter((e) => e.ev === "reply_done" && /\?\s*$/.test(e.said || ""));
      if (!answered && !handed() && asks.length) { answered = true; await c.act("type", "Yes, keep that one."); }
    }
    const keep = since().find(kept);
    const tried = since().filter((e) => e.ev === "task_tool" || e.ev === "tool").map((e) => e.name).join(", ");
    if (!since().some((e) => /^(turn|reply_done|said|tool)$/.test(e.ev || ""))) return { ok: false, seen: "blocked: her turn never ran (no task model on this target?)" };
    if (!step(!!keep, `found and kept${answered ? " (her question answered: yes)" : ""}: ${keep ? line(keep) : `not kept (her calls: ${tried || "none"})${answer ? "; her task's answer: " + answer.slice(0, 90) : ""}`}`)) return done(false);

    // 2. her kept recipes: the pancakes among them
    let r = await asked(c, "What recipes do I have?", /^kitchen_recipes$/);
    if (!step(r.t && /pancake/i.test(text(r.t)), `her recipes: ${r.t ? line(r.t) : r.why || r.answer || r.trail}`)) return done(false);

    // 3. what is in: told, then read
    r = await asked(c, "We have two litres of milk in the fridge", /^kitchen_note$/, 300_000);
    if (!step(r.t && outcome(r.t).status === "done", `noted: ${r.t ? line(r.t) : r.why || r.answer || r.trail}`)) return done(false);
    r = await asked(c, "What do we have in the fridge?", /^kitchen_stock$/);
    if (!step(r.t && /milk/i.test(text(r.t)), `in the fridge: ${r.t ? line(r.t) : r.why || r.answer || r.trail}`)) return done(false);

    // 4. forgotten: as before the test
    r = await asked(c, "Forget the lemon pancakes recipe", /^kitchen_forget$/, 300_000);
    return done(step(r.t && outcome(r.t).status === "done", `forgotten: ${r.t ? line(r.t) : r.why || r.answer || r.trail}`));
  } finally {
    if (searchAdded) await c.act("plugin_uninstall", "search").catch(() => {});
  }
}
