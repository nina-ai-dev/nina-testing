// Her screens on the release's own panel: each tab opens its page, and every card on it is a defined element that drew
// something, from her real state and plugins, with no error in her pages and no request beyond her panel (side.spec
// checks the same against the fake panel's fixture; this is the panel the release ships).
import { test, expect, open, settings } from "./release.mjs";

test("each tab opens its page, every card on it drawn", async ({ page }) => {
  const { side, tabs } = await open(page);
  expect(tabs, "her tabs").toEqual(expect.arrayContaining(["home", "settings"]));
  const blank = {};
  for (const path of tabs) {
    await page.frameLocator("#ha").locator(`nav button[data-path="${path}"]`).click();
    await expect(page.frameLocator("#ha").locator(`section.page[data-path="${path}"]`), `the ${path} page`).toHaveClass(/\bon\b/);
    // a card not defined (its module failed: an empty box) or not drawn, after her state has come
    const bad = async () => side().evaluate((p) => [...document.querySelectorAll(`section.page[data-path="${p}"] *`)]
      .filter((e) => e.tagName.startsWith("NINA-"))
      .filter((e) => !customElements.get(e.tagName.toLowerCase()) || !e.shadowRoot?.childElementCount)
      .map((e) => e.tagName.toLowerCase()), path);
    await expect.poll(bad, { timeout: 8000 }).toEqual([]).catch(() => {});
    const left = await bad();
    if (left.length) blank[path] = left;
  }
  expect(blank, "cards not defined or not drawn, by page").toEqual({});
});

// her plugins' settings cards, as her state declares them, each defined and drawn on Settings (a module that failed is
// never placed: the page alone cannot tell it is missing)
test("each plugin's settings card is drawn on Settings", async ({ page }) => {
  const want = ((await settings()).plugins || []).flatMap((p) => (p.cards?.settings || []).map((c) => `${c[0]} (${p.name})`))
    .filter((t) => !t.startsWith("nina-setup-card"));
  const { side } = await open(page);
  await page.frameLocator("#ha").locator('nav button[data-path="settings"]').click();
  await expect.poll(() => side().evaluate((ts) => ts.filter((t) => {
    const tag = t.split(" ")[0];
    return !customElements.get(tag) || !document.querySelector(tag)?.shadowRoot?.childElementCount;
  }), want), { message: "plugins' settings cards not drawn", timeout: 10_000 }).toEqual([]);
  test.info().annotations.push({ type: "plugin cards", description: want.join(", ") || "none" });
});
