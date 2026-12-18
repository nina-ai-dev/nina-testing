// Her plugins at a release (plugins/RELEASE-DESIGN.md), through her own interface, on a throwaway Nina.
// P4: every /ui/ route a plugin's card module calls is one its module answers (a result or a refusal, never "Not
// Found"): the panel contract's twin one level down. Its card's own scripts, as her panel serves them, are read for
// the routes. Only the routes that read (READS) are called; every other one may act (link, pair, unpair, save,
// connect) and is listed, never called.
import { test, expect, PANEL, doAction, settings } from "./release.mjs";

// the routes that only read: a state, a list, what is paired
export const READS = /^\/ui\/(state|read|paired|groups|info|list|status)?$/;
// the routes a card script calls: "/ui/…" string literals
export const routesOf = (src) => [...new Set([...src.matchAll(/"(\/ui\/[a-z0-9_/-]*)"/g)].map((m) => m[1]))].sort();

test("P4: every route her plugins' cards call is one their modules answer", async ({ page }) => {
  const plugins = ((await settings()).plugins || []).filter((p) => p.web && p.cards?.modules?.length);
  test.skip(!plugins.length, "no plugin with a card module here");
  const missing = [], asked = [], listed = [];
  for (const p of plugins) {
    for (const mod of p.cards.modules) {
      const src = await (await fetch(PANEL + p.web + mod)).text();
      expect(src.length, `${p.name}'s ${mod} served`).toBeGreaterThan(100);
      for (const route of routesOf(src)) {
        if (!READS.test(route)) { listed.push(`${p.name} ${route}`); continue; }
        const r = await doAction("plugin_call", JSON.stringify({ plugin: p.name, path: route, body: {} }));
        asked.push(`${p.name} ${route}`);
        if (/Not Found|no such route|is not running/.test(r.error || "")) missing.push(`${p.name} ${route}: ${r.error}`);
      }
    }
  }
  test.info().annotations.push({ type: "asked", description: asked.join(", ") }, { type: "not called (they may act)", description: listed.join(", ") || "none" });
  expect(asked.length, "routes asked").toBeGreaterThan(0);
  expect(missing, "routes her plugins' cards call that their modules do not answer").toEqual([]);
  await page.goto("about:blank"); // the fixture's page: unused here, its checks kept
});

// P1 and P3: every plugin of the release's marketplace installed through her store, then uninstalled. The marketplace
// is the one office.sh STORE=1 exported beside her (RELEASE_MARKETPLACE), added through her own action and removed
// at the end. Installed: her store lists it, and a plugin with a module is in her plugins tree; a plugin whose
// settings card offers Test (her Settings shows Test only then) answers it within 30 s in words: green, or a reason,
// never a timeout or a missing tool. Uninstalled: gone from her store, her tree and her settings cards. CONTROL: a
// plugin that needs what this machine lacks (nina-android: an Android) is refused, and nothing of it stays.
const MARKET = process.env.RELEASE_MARKETPLACE || "";
const market = async () => (await settings()).market || {};
// she may end herself after an install (her service, office.sh's loop, starts her again): her panel waited for
export async function back(ms = 120_000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await new Promise((r) => setTimeout(r, 2000)))
    try { const s = await settings(); if (s.market) return s; } catch {}
  throw new Error(`her panel did not come back within ${ms / 1000} s`);
}
// a Test that cannot have run: a timeout, a missing tool, her own "no test" for a card that offers one
const BROKEN = /deadline|timeout|no tool|no test|-32\d{3}|panic|EOF/i;

test("P1, P3: every plugin of the marketplace installed, its Test answered, and uninstalled", async ({ page }) => {
  test.skip(!MARKET, "no RELEASE_MARKETPLACE: office.sh STORE=1's DIR/marketplace");
  test.setTimeout(30 * 60_000);
  const before = (await settings()).plugins.map((p) => p.name); // hers by her config: left alone
  expect((await doAction("plugin_market_add", MARKET)).error, "marketplace added").toBeUndefined();
  const m = await back();
  const name = (m.market.marketplaces || [])[0]?.name;
  const offered = (m.market.available || []).filter((a) => !before.includes(a.name));
  expect(offered.length, "plugins offered").toBeGreaterThan(5);
  const fails = [], seen = [];
  try {
    for (const a of offered) {
      const r = await doAction("plugin_install", `${a.name}@${name}`);
      let s = await back();
      const lacks = (a.needs || []).filter((n) => !(s.market.has || []).includes(n));
      const inStore = () => (s.market.installed || []).some((i) => i.name === a.name);
      if (lacks.length) { // the CONTROL: refused, nothing kept
        if (!r.error || inStore()) fails.push(`${a.name}: needs ${lacks} but was installed`);
        seen.push(`${a.name} refused (needs ${lacks})`);
        continue;
      }
      if (r.error || !inStore()) { fails.push(`${a.name}: not installed: ${r.error || s.market.last}`); continue; }
      const mod = a.kind === "endpoints" || a.kind === "full";
      if (mod && !s.plugins.some((p) => p.name === a.name)) {
        await new Promise((r) => setTimeout(r, 15_000)); s = await back(); // loaded behind her start
        // never started (her premises' gate, a module that failed): her store must say so, not only "installed"
        if (!s.plugins.some((p) => p.name === a.name) && !/not started|not admit|premises|failed/i.test(s.market.last || ""))
          fails.push(`${a.name}: installed, never started, and her store says only "${s.market.last}"`);
      }
      let said = "";
      const card = (s.market.settings || []).find((c) => c.name === a.name);
      if (card?.test) {
        const t0 = Date.now(), t = await doAction("plugin_test", a.name);
        said = t.error || (await settings()).market?.last || "";
        if (Date.now() - t0 > 31_000 || !said.trim() || BROKEN.test(said)) fails.push(`${a.name}: its Test: ${said || "nothing"}`);
      }
      seen.push(`${a.name} ${a.version}${card ? ", settings card" : ""}${card?.test ? `, Test: ${said.slice(0, 80)}` : ""}`);
      const u = await doAction("plugin_uninstall", a.name);
      s = await back();
      if (u.error || inStore() || s.plugins.some((p) => p.name === a.name) || (s.market.settings || []).some((c) => c.name === a.name))
        fails.push(`${a.name}: not gone after uninstall: ${u.error || s.market.last}`);
    }
  } finally { // what this test made, taken away
    for (const i of (await back()).market.installed || []) await doAction("plugin_uninstall", i.name);
    if (name) await doAction("plugin_market_remove", name);
  }
  test.info().annotations.push({ type: "plugins", description: seen.join("; ") });
  const end = await back();
  expect((end.market.installed || []).length, "her store left empty").toBe(0);
  expect(end.plugins.map((p) => p.name), "her own plugins as before").toEqual(before);
  expect(fails, "plugins that failed at install, Test or uninstall").toEqual([]);
  await page.goto("about:blank");
});
