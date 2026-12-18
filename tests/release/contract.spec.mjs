// The panel contract: every action her screens send (her own cards' scripts and her plugins' card modules, as this
// release's panel serves them) is one her panel knows. Each is sent with an argument no action takes, so her panel's
// answer is either "no action" (the screens send what she does not know: a fail) or the action's own refusal or
// result. It runs last (project release-contract) and only on a throwaway Nina: an action that ignores its argument
// does what it does (a backup made, a sample said, setup moved on).
import { test, expect, open, doAction, settings } from "./release.mjs";

// verbs a card handles in the page itself, never sent to her panel (the stage card's own buttons: nina-cards.js)
const LOCAL = { full: "the stage card's full screen", size: "the stage card's size", play: "the stage card's play/pause", close: "a card's close" };
// verbs her panel has only where her plugin store is on (app/market.go; a harness runs with plugin_store: none)
const STORE = /^plugin_(install|uninstall|restart|refresh|config|test|market_add|market_remove|market_update)$/;

// the actions a script sends: api("/api/do", { action: "X" … }), doAction("X"), and this.act("X" …) in a card whose
// act posts to her panel
export function actionsOf(src) {
  const out = new Set();
  for (const re of [/action:\s*"([a-z_]+)"/g, /doAction\("([a-z_]+)"/g, /\bact\("([a-z_]+)"/g, /\bdo\("([a-z_]+)"/g])
    for (const m of src.matchAll(re)) out.add(m[1]);
  return out;
}

test("every action her screens send is one her panel knows", async ({ page }) => {
  test.setTimeout(240_000);
  const scripts = new Set();
  page.on("response", (r) => { if (/\.m?js(\?|$)/.test(r.url())) scripts.add(r.url()); });
  const { tabs } = await open(page);
  for (const path of tabs) await page.frameLocator("#ha").locator(`nav button[data-path="${path}"]`).click(); // each page's cards (and modules) loaded
  await page.waitForTimeout(1500);
  const sent = new Map(); // action -> the scripts that send it
  for (const u of scripts) {
    const src = await (await fetch(u)).text();
    for (const a of actionsOf(src)) sent.set(a, [...(sent.get(a) || []), u.replace(/^.*?\/\/[^/]+/, "")]);
  }
  expect(sent.size, `actions found in ${scripts.size} scripts`).toBeGreaterThan(30);
  const store = !!(await settings()).market;
  const unknown = [], skipped = [];
  for (const [a, from] of [...sent].sort()) {
    if (LOCAL[a]) { skipped.push(`${a} (${LOCAL[a]})`); continue; }
    if (STORE.test(a) && !store) { skipped.push(`${a} (no plugin store here)`); continue; }
    const r = await doAction(a, "\u0000release-contract");
    if (/^no action\b/.test(r.error || "")) unknown.push(`${a} (sent by ${from.join(", ")})`);
  }
  test.info().annotations.push({ type: "actions", description: `${sent.size} sent, ${skipped.length} not asked: ${skipped.join("; ")}` });
  expect(unknown, "actions her screens send that her panel does not know").toEqual([]);
});
