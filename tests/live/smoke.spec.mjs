// A running Nina's screens, read only (nothing is clicked, nothing said): after an update, her screen comes up whole
// against her real panel and plugins.  npm run test:live   (NINA_PANEL=http://host:8770 for another machine's)
import { test, expect, PANEL, state } from "./live.mjs";

test("her panel answers, her screen comes up whole", async ({ page }) => {
  const s = await state();
  expect(s.status, "her status").toBeTruthy();
  await page.goto(PANEL + "/nina/shell.html?parallax=0");
  const card = page.locator("nina-card");
  await expect(card.locator(".top .state")).toHaveText(/^(asleep|here|listening|thinking|speaking)/);
  const frame = page.frameLocator("#ha");
  await expect(frame.locator('nav button[data-path="home"]')).toBeVisible();
  await expect(frame.locator('nav button[data-path="settings"]')).toBeAttached();
  // each plugin with a settings card on her Settings has it drawn
  const plugins = s.facts?.settings?.plugins || [];
  const tags = plugins.flatMap((p) => (p.cards?.settings || []).map((c) => c[0])).filter((t) => t && t !== "nina-setup-card");
  const side = page.frames().find((f) => f.url().includes("/nina/side.html"));
  await expect.poll(() => side.evaluate((ts) => ts.filter((t) => !customElements.get(t) || !document.querySelector(t)?.shadowRoot?.childElementCount), tags),
    { message: "plugins' settings cards not drawn" }).toEqual([]);
});
