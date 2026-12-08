// Her card's top bar: which buttons a desktop's screen shows, and what each one does.
import { test, expect } from "./nina.mjs";

test("the top bar's buttons on a desktop", async ({ nina }) => {
  await nina.open();
  const t = nina.card.locator(".top .toggles");
  for (const s of ['button[data-p="mic"]', "button.getapp", 'button[data-p="voice"]', "button.home", "button.turn", "button.gear"])
    await expect(t.locator(s), s).toBeVisible();
  for (const s of ["button.ha", "button.addph", "button.radiost"]) await expect(t.locator(s), s).toBeHidden();
});

test("mic and voice switch her preferences", async ({ nina, panel }) => {
  panel.state.prefs.mic = false;
  panel.state.prefs.voice = true;
  await nina.open();
  await nina.connected();
  const mic = nina.card.locator('button[data-p="mic"]'), voice = nina.card.locator('button[data-p="voice"]');
  await expect(mic).not.toHaveClass(/\bon\b/);
  await expect(voice).toHaveClass(/\bon\b/);
  await mic.click();
  await expect.poll(() => panel.did("prefs").map((c) => c.arg)).toContainEqual({ mic: true });
  await expect(mic).toHaveClass(/\bon\b/);
  await voice.click();
  await expect.poll(() => panel.did("prefs").map((c) => c.arg)).toContainEqual({ voice: false });
  await expect(voice).not.toHaveClass(/\bon\b/);
});

// a desktop's screen: her settings as her side page's tab, beside her (shell.html: openPage); the house, her home page.
// (Tapped before her side page is ready, the gear opens her settings over the whole screen instead: a load race.)
test("the gear opens her settings beside her, the house her home page", async ({ page, nina }) => {
  await nina.open();
  await nina.sideReady();
  await nina.card.locator("button.gear").click();
  await expect(nina.frame.locator('section.page[data-path="settings"]')).toHaveClass(/\bon\b/);
  await expect(page.locator("body")).not.toHaveClass(/\bha\b/);
  await nina.card.locator("button.home").click();
  await expect(nina.frame.locator('section.page[data-path="home"]')).toHaveClass(/\bon\b/);
});

test("her settings full screen (her shell's mode), and the Nina button back", async ({ page, nina }) => {
  await nina.open();
  await nina.sideReady();
  await page.evaluate(() => window.__ninaShell.mode("settings"));
  await expect(page.locator("body")).toHaveClass(/\bha\b/);
  await expect(nina.frame.locator('section.page[data-path="settings"]')).toHaveClass(/\bon\b/);
  await page.locator("#toNina").click();
  await expect(page.locator("body")).not.toHaveClass(/\bha\b/);
});

test("the Pocket button shows its QR code", async ({ nina }) => {
  await nina.open();
  await nina.card.locator("button.getapp").click();
  await expect(nina.card.locator('img[alt^="QR code: nina-ai-dev.github.io/pocket"]')).toBeVisible();
});
