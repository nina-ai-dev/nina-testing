// Her page owns the look (nina-ui.js): every card wears her one sheet, adopted first; the catalog of elements is drawn.
// NOT_YET lists the cards still on their own style: each step of the refactor moves cards off it (the list only
// shrinks: a card leaving it is a test to update here, a card added to it is a regression).
import { test, expect } from "./nina.mjs";

const NOT_YET = new Set([
  "nina-domain-card", "nina-narration-card", "nina-narration-settings-card", "nina-weather-card",
  "nina-home-control-card", // the Home Assistant plugin's: its own CSS, not on her frame
]);

const PAGES = ["home", "communication", "music", "agenda", "weather", "surprises", "settings"];

test("every card on her pages wears her sheet, first", async ({ page, nina }) => {
  const seen = {};
  for (const path of PAGES) {
    await nina.side(path);
    await expect(page.locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
    await page.waitForFunction(() => !!window.Nina?.ui);
    const cards = await page.evaluate((p) => {
      const out = [], walk = (root) => root.querySelectorAll("*").forEach((e) => {
        if (e.tagName.startsWith("NINA-") && e.shadowRoot) {
          out.push({ tag: e.localName, first: e.shadowRoot.adoptedStyleSheets[0] === window.Nina.ui.sheet,
            styles: e.shadowRoot.querySelectorAll("style").length });
          walk(e.shadowRoot);
        }
      });
      walk(document.querySelector(`section.page[data-path="${p}"]`));
      return out;
    }, path);
    for (const c of cards) (seen[c.tag] ||= []).push(c);
  }
  const off = Object.entries(seen).filter(([, cs]) => cs.some((c) => !c.first || c.styles)).map(([t]) => t).sort();
  const on = Object.keys(seen).filter((t) => !off.includes(t)).sort();
  test.info().annotations.push({ type: "on her sheet", description: on.join(", ") });
  expect(off.filter((t) => !NOT_YET.has(t)), "cards off her sheet (not in NOT_YET)").toEqual([]);
  expect([...NOT_YET].filter((t) => on.includes(t)), "cards on her sheet now: take them out of NOT_YET").toEqual([]);
  expect(on.length).toBeGreaterThan(10);
});

test("her catalog: each element drawn in her frame", async ({ page, panel }) => {
  await page.goto(panel.url + "/nina/catalog.html");
  const cards = page.locator("nina-catalog-card");
  const names = await page.evaluate(async () => (await import("/nina/nina-ui.js")).CATALOG.filter((x) => x.part !== "frame").map((x) => x.name));
  await expect(cards).toHaveCount(names.length);
  for (const n of names) await expect(page.locator(`nina-catalog-card[data-name="${n}"] .title`)).toHaveText(n);
});

test("her catalog's look", async ({ page, panel }) => {
  await page.clock.install({ time: new Date("2026-12-08T10:00:00+01:00") });
  await page.goto(panel.url + "/nina/catalog.html");
  await expect(page.locator("nina-catalog-card")).not.toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await page.clock.runFor(4000);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot("catalog.png", { fullPage: true });
});
