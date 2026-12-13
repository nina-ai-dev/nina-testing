// Her Sensors card's rooms as things to touch (nina-live docs/design/card-gestures.md step 4): opened large, a room
// with a reading now is a "nina-gesture" naming it as her home's model does ({skill: home, class: place, id: its name});
// a room with nothing read now is not touchable (her host reads nothing of it). Invented rooms only.
import { test, expect } from "./nina.mjs";

const ROOMS = [
  { slot: "studio", name: "studio", words: ["studio"], temperature: 21.4, humidity: 48 },
  { slot: "loft", name: "sun loft", words: ["loft"], ventilation: { unit: "u1", power: "on", preset: "night" }, unit: true },
  { slot: "attic", name: "attic", words: ["attic"], thermometer: true },
];

test("her Sensors card: a room with a reading is touched as her home's model names it", async ({ page, nina, panel }) => {
  panel.state.facts.view = { ev: "view", lines: [{ key: "rooms.nina", items: ROOMS }] };
  await nina.side("home");
  await nina.connected();
  const folded = page.locator("nina-sensors-card");
  await expect(folded).toBeVisible();
  await folded.locator(".icon").click(); // opened large: a block a room
  const card = page.locator("#nina-expand nina-sensors-card");
  await expect(card.locator(".room")).toHaveCount(3);
  await page.evaluate(() => { window.__gestures = []; document.addEventListener("nina-gesture", (e) => window.__gestures.push(e.detail)); });
  await expect(card.locator(".room.touch")).toHaveCount(2);
  await expect(card.locator(".room", { hasText: "attic" })).not.toHaveClass(/\btouch\b/); // CONTROL: nothing read of it now
  await card.locator(".room", { hasText: "attic" }).click();
  await card.locator(".room", { hasText: "sun loft" }).click();
  await card.locator(".room", { hasText: "studio" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => window.__gestures)).toEqual([
    { card: "sensors", kind: "touch", item: { skill: "home", class: "place", id: "sun loft" } },
    { card: "sensors", kind: "touch", item: { skill: "home", class: "place", id: "studio" } },
  ]);
  await expect(card.locator(".room.touched")).toHaveCount(1);
  await expect(card.locator(".room.touched")).toContainText("studio");
});
