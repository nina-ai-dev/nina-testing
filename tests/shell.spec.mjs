// Her screen (shell.html) comes up whole against her panel: her card, her side page beside her, and nothing asked of
// any other address but Home Assistant's (her shell looks for it on :8123).
import { test, expect } from "./nina.mjs";

test("her screen loads: her card, her side page, no errors", async ({ page, nina }) => {
  await nina.open();
  await expect(nina.card.locator(".state")).toHaveText("asleep");
  await expect(nina.frame.locator("nav button")).toHaveCount(8);
  await expect(nina.frame.locator('section.page[data-path="home"]')).toHaveClass(/\bon\b/);
  await nina.connected(1);
  const hosts = [...new Set(nina.outside.map((u) => new URL(u).host))];
  for (const h of hosts) expect(h, "only Home Assistant's port is looked for outside her panel").toMatch(/:8123$/);
});

test("her conversation so far is shown on a screen starting now", async ({ nina, panel }) => {
  const at = Math.floor(Date.now() / 1000) - 60; // a minute ago: her card fades bubbles past their time
  panel.conversation.push(
    { at, ev: "turn", text: "what is the weather tomorrow" },
    { at: at + 2, ev: "reply_done", said: "Cloudy, eight degrees." },
  );
  await nina.open();
  await expect(nina.card.locator(".chat .b.user")).toHaveText(["what is the weather tomorrow"]);
  await expect(nina.card.locator(".chat .b.nina")).toHaveText(["Cloudy, eight degrees."]);
});

test("her setup alone (no key yet) opens her setup's page", async ({ page, nina, panel }) => {
  panel.state.facts.settings.setup.only = true;
  await nina.open();
  await expect(page).toHaveURL(/\/nina\/setup\.html/);
});
