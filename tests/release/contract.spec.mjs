// The panel contract: every action her screens send (her own cards' scripts and her plugins' card modules, as this
// release's panel serves them) is one her panel knows. Each is sent with an argument no action takes, so her panel's
// answer is either "no action" (the screens send what she does not know: a fail) or the action's own refusal or
// result. It runs last (project release-contract) and only on a throwaway Nina: an action that ignores its argument
// does what it does (a backup made, a sample said, setup moved on).
import fs from "node:fs";
import path from "node:path";
import { test, expect, open, doAction, settings } from "./release.mjs";

// verbs a card handles in the page itself, never sent to her panel (the stage card's own buttons: nina-cards.js)
const LOCAL = { full: "the stage card's full screen", size: "the stage card's size", play: "the stage card's play/pause", close: "a card's close" };
// verbs her panel has only where her plugin store is on (app/market.go; a harness runs with plugin_store: none)
const STORE = /^plugin_(install|switch|uninstall|upgrade|rollback|disable|enable|restart|refresh|config|test|market_add|market_remove|market_update)$/;

// the actions a script sends: api("/api/do", { action: "X" … }), doAction("X"), and this.act("X" …) in a card whose
// act posts to her panel
export function actionsOf(src) {
  const out = new Set();
  for (const re of [/action:\s*"([a-z_]+)"/g, /doAction\("([a-z_]+)"/g, /\bact\("([a-z_]+)"/g, /\bdo\("([a-z_]+)"/g])
    for (const m of src.matchAll(re)) out.add(m[1]);
  return out;
}

// the cards a script defines: customElements.define("nina-…", …)
export function cardsOf(src) {
  return new Set([...src.matchAll(/customElements\.define\(\s*"(nina-[a-z-]+)"/g)].map((m) => m[1]));
}

// her screens as this release serves them: every page opened (its cards and their modules loaded), and what their
// scripts send and define: sent (action -> the scripts sending it), cards (tag -> the scripts defining it)
async function screens(page) {
  const scripts = new Set();
  page.on("response", (r) => { if (/\.m?js(\?|$)/.test(r.url())) scripts.add(r.url()); });
  const { tabs } = await open(page);
  for (const p of tabs) await page.frameLocator("#ha").locator(`nav button[data-path="${p}"]`).click();
  await page.waitForTimeout(1500);
  const sent = new Map(), cards = new Map();
  const add = (m, k, u) => m.set(k, [...(m.get(k) || []), u.replace(/^.*?\/\/[^/]+/, "")]);
  for (const u of scripts) {
    const src = await (await fetch(u)).text();
    for (const a of actionsOf(src)) add(sent, a, u);
    for (const c of cardsOf(src)) add(cards, c, u);
  }
  return { scripts, sent, cards };
}

test("every action her screens send is one her panel knows", async ({ page }) => {
  test.setTimeout(240_000);
  const { scripts, sent } = await screens(page);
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

// R7, the ratchet (RELEASE-TEST-PLAN.md): an action her screens send, or a card her scripts define, that no test names
// fails the release check, unless tests/release/unnamed.txt lists it with a reason. Named: its name quoted in a test of
// this repository (tests/**/*.mjs, this file aside: it sends every action without naming one). The list only
// shrinks: an entry a test now names, or one her screens no longer have, fails until it is taken off, and the list's
// length is UNNAMED exactly (lowered with each entry taken off; raised only by a change a reviewer sees).
const UNNAMED = 27; // 22 until 31 December 2026: five actions her screens got since the last run, none tested yet
const TESTS = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const LIST = path.join(TESTS, "release", "unnamed.txt");

export function namedIn(srcs, name) {
  const re = new RegExp(`["'\`]${name.replace(/[-]/g, "\\-")}["'\`]`);
  return srcs.some((s) => re.test(s));
}
// unnamed.txt: "action NAME: reason" or "card TAG: reason" per line; # comments and blank lines aside
export function listed(text) {
  const out = new Map();
  for (const line of text.split("\n")) {
    const m = line.match(/^(action|card) ([a-z_-]+):\s*(\S.*)$/);
    if (m) out.set(`${m[1]} ${m[2]}`, m[3]);
    else if (line.trim() && !line.startsWith("#")) throw new Error(`unnamed.txt: not "action|card NAME: reason": ${line}`);
  }
  return out;
}

test("R7: every action and card her screens have is named by a test, or listed with a reason", async ({ page }) => {
  test.setTimeout(240_000);
  const { sent, cards } = await screens(page);
  const srcs = fs.readdirSync(TESTS, { recursive: true })
    .filter((f) => /\.m?js$/.test(f) && !f.includes("-snapshots") && path.basename(f) !== "contract.spec.mjs")
    .map((f) => fs.readFileSync(path.join(TESTS, f), "utf8"));
  const list = listed(fs.readFileSync(LIST, "utf8"));
  const have = new Map([...[...sent.keys()].filter((a) => !LOCAL[a]).map((a) => [`action ${a}`, a]), ...[...cards.keys()].map((c) => [`card ${c}`, c])]);
  const unlisted = [], namedNow = [], gone = [];
  for (const [k, name] of [...have].sort()) {
    const named = namedIn(srcs, name);
    if (!named && !list.has(k)) unlisted.push(k);
    if (named && list.has(k)) namedNow.push(k);
  }
  for (const k of list.keys()) if (!have.has(k)) gone.push(k);
  const namedCount = [...have.keys()].filter((k) => !list.has(k)).length;
  test.info().annotations.push({ type: "ratchet", description: `${have.size} actions and cards: ${namedCount} named by a test, ${list.size} listed` });
  expect(unlisted, "named by no test and not listed in tests/release/unnamed.txt: test it, or list it with a reason").toEqual([]);
  expect(namedNow, "a test names it now: take it off tests/release/unnamed.txt").toEqual([]);
  expect(gone, "her screens no longer have it: take it off tests/release/unnamed.txt").toEqual([]);
  expect(list.size, `unnamed.txt has ${list.size} entries: set UNNAMED (contract.spec.mjs) to it; it only goes down`).toBe(UNNAMED);
});
