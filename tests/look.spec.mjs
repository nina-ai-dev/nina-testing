// How her screens look (screenshots compared with tests/look.spec.mjs-snapshots/): the refactor of her cards' styling
// into her page must keep them, or change them on purpose (npx playwright test look --update-snapshots, the new images
// looked at and committed). Her side page's pages alone (no face: it blinks and sways), the clock fixed; her card's top
// bar. Images are this machine's (fonts): made again on another.
import { test, expect } from "./nina.mjs";

const NOW = new Date("2026-12-08T10:00:00+01:00");

// SVG's own animations (<animate>: the Sound bubble's ripples) held at their start, in every shadow root: Playwright's
// animations: "disabled" stops CSS ones only
// her cards' backgrounds and her blinks are chosen at random: the same choices on every run (a seeded Math.random, in every
// frame, before her pages' scripts)
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let a = 0x9e3779b9;
    Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
});

const stillSvg = (page) => page.evaluate(() => {
  const walk = (root) => root.querySelectorAll("*").forEach((e) => {
    if (e instanceof SVGSVGElement) { e.pauseAnimations(); e.setCurrentTime(0); }
    // her Sound bubble's waves, on a canvas since nina-kiosk 871275a: drawn from the moment the card comes into view, so a
    // slow machine's picture had some and a quick one's none; how they move is nina-bubble-waves.test.mjs's
    if (e.matches(".waves")) e.style.visibility = "hidden";
    if (e.shadowRoot) walk(e.shadowRoot);
  });
  walk(document);
});

// Her clock stands still from here: an installed clock goes on with the machine's, so on a slow one a card's scene had
// moved on before its picture was taken (GitHub's runner, 31 December 2026: nina-bubble-card, the fifth of her settings)
const hold = async (page) => {
  for (let ahead = 100; ; ahead *= 2) // the clock runs on until it is held: a little ahead, more where that was not enough
    try { return await page.clock.pauseAt(await page.evaluate((ms) => Date.now() + ms, ahead)); } catch (e) { if (ahead > 2000) throw e; }
};

for (const path of ["home", "music", "agenda", "weather", "surprises", "communication"]) {
  test(`her ${path} page`, async ({ page, nina }) => {
    await page.clock.install({ time: NOW }); // her timers too (a card's scene frames: the first, a pause, the next)
    await nina.side(path);
    const sec = page.locator(`section.page[data-path="${path}"]`);
    await expect(sec).toHaveClass(/\bon\b/);
    await page.waitForLoadState("networkidle");
    await page.clock.runFor(4000); // every card's scene at the same frame
    await hold(page);
    await page.evaluate(() => document.fonts.ready);
    await stillSvg(page);
    await expect(page).toHaveScreenshot(`${path}.png`, { fullPage: true });
  });
}

// her Settings card by card: a change names its card
test("her settings page, card by card", async ({ page, nina }) => {
  await page.setViewportSize({ width: 1280, height: 1400 }); // each card whole in view: her page scrolls, not the window (a card taller than it is cut)
  await page.clock.install({ time: NOW }); // her timers too (a card's scene frames: the first, a pause, the next)
  await nina.side("settings");
  const sec = page.locator('section.page[data-path="settings"]');
  await expect(sec).toHaveClass(/\bon\b/);
  await page.waitForLoadState("networkidle");
  await page.clock.runFor(4000); // every card's scene at the same frame
  await hold(page);
  await page.evaluate(() => document.fonts.ready);
  await stillSvg(page);
  const tags = await sec.evaluate((s) => [...s.children].map((c) => (c.hidden || getComputedStyle(c).display === "none" ? null : c.tagName.toLowerCase())));
  for (const [i, tag] of tags.entries()) {
    if (!tag) continue;
    await expect.soft(sec.locator(`:scope > :nth-child(${i + 1})`), tag).toHaveScreenshot(`settings-${String(i + 1).padStart(2, "0")}-${tag}.png`);
  }
});

test("her card's top bar", async ({ page, nina }) => {
  await page.clock.install({ time: NOW }); // her timers too (a card's scene frames: the first, a pause, the next)
  await nina.open();
  await expect(nina.card.locator(".top .state")).toHaveText("asleep");
  await page.clock.runFor(4000);
  await hold(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(nina.card.locator(".top")).toHaveScreenshot("top-bar.png");
});
