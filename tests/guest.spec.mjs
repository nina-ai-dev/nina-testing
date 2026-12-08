// guest.spec: a tool's card over her face (the radio, a search's) in each layout, and its glyph when the layout turns.
// The user, 2026-12-09: on a landscape window shown upright the radio's card sat in a narrow strip over her; when she
// turned, the radio's glyph went; a search's glyph ("news") opened nothing beside her pages.
import { test, expect } from "./nina.mjs";

const card = (page) => page.evaluate(() => {
  const c = document.querySelector("nina-card"), r0 = c.shadowRoot, g = r0.querySelector(".guest");
  const r = g.getBoundingClientRect(), cr = c.getBoundingClientRect();
  return { upright: window.__ninaShell.upright(), open: g.hidden ? null : g.querySelector(".gtitle").textContent,
    left: Math.round(r.left - cr.left), right: Math.round(cr.right - r.right), tabs: [...r0.querySelectorAll(".dock .tab")].map((t) => t.dataset.k),
    side: document.querySelector("iframe")?.contentWindow?.ninaShown?.()?.path };
});
const tap = (page, k) => page.evaluate((k) => document.querySelector("nina-card").shadowRoot.querySelector(`.dock .tab[data-k="${k}"]`).click(), k);
const radio = (panel) => {
  panel.emit({ ev: "view", lines: [{ key: "music.now", items: [{ state: "playing", title: "Test FM" }] }] });
  panel.emit({ ev: "tool", name: "home_music", args: { intent: "PLAY" }, result: { status: "ok", text: "playing Test FM" } });
};

test.describe("a landscape window, her screen alone", () => {
  test.use({ viewport: { width: 760, height: 560 } });

  test("the radio's card goes across her, left to right with margins; turned, its glyph stays and brings her Music page", async ({ page, nina, panel }) => {
    await nina.open("remote");
    await nina.connected();
    radio(panel);
    await expect.poll(() => card(page).then((c) => c.open)).toBe("Music");
    const up = await card(page);
    expect(up.upright).toBe(true);
    expect([up.left, up.right]).toEqual([12, 12]);
    await page.evaluate(() => document.querySelector("nina-card").guestMin());
    await page.evaluate(() => window.__ninaShell.turn());
    await expect.poll(() => card(page).then((c) => c.tabs)).toContain("music");
    await nina.sideReady(); // her pages up beside her (a tap a person makes comes later than this test's)
    await tap(page, "music");
    await expect.poll(() => card(page).then((c) => c.side)).toBe("music");
  });

  test("beside her pages, a search (no page of hers) gets a glyph that opens its card", async ({ page, nina, panel }) => {
    await nina.open("remote&landscape");
    await nina.sideReady();
    panel.emit({ ev: "tool", name: "web_search", args: { q: "news" }, result: { status: "ok", text: "Three things happened today." } });
    await expect.poll(() => card(page).then((c) => c.tabs)).toContain("news");
    await tap(page, "news");
    const c = await card(page);
    expect(c.open).toBe("News");
    expect([c.left, c.right]).toEqual([12, 12]);
  });
});

// one rule for every tool's card (the user, 2026-12-09): it lives while its thing runs, its glyph on the edge all that
// time but while its card is open over her face; what her pages show never takes it away
test.describe("a desktop window, her pages beside her", () => {
  const home = (nina) => nina.frame.locator('nav button[data-path="home"]').click();
  const glyphs = (page) => card(page).then((c) => c.tabs);

  test("the radio's glyph stays through her pages' tabs, brings Music, and opens its card upright", async ({ page, nina, panel }) => {
    await nina.open("landscape");
    await nina.sideReady();
    radio(panel);
    await expect.poll(() => card(page).then((c) => c.side)).toBe("music");
    await expect.poll(() => glyphs(page)).toContain("music"); // beside her pages, while its page shows it too
    for (let i = 0; i < 2; i++) { // Home tapped, the glyph tapped, Home again (the user's sequence)
      await home(nina);
      await expect.poll(() => card(page).then((c) => c.side)).toBe("home");
      expect(await glyphs(page)).toContain("music");
      await tap(page, "music");
      await expect.poll(() => card(page).then((c) => c.side)).toBe("music");
      expect(await glyphs(page)).toContain("music");
    }
    await home(nina);
    await page.evaluate(() => window.__ninaShell.turn()); // upright
    await expect.poll(() => card(page).then((c) => c.upright)).toBe(true);
    await expect.poll(() => glyphs(page)).toContain("music");
    await tap(page, "music");
    await expect.poll(() => card(page).then((c) => c.open)).toBe("Music");
    panel.emit({ ev: "view", lines: [{ key: "music.now", items: [{ state: "off" }] }] }); // the radio stopped: its card goes
    await page.evaluate(() => document.querySelector("nina-card").guestMin());
    await expect.poll(() => glyphs(page)).not.toContain("music");
  });

  test("an answer's card: its glyph for ten minutes, its words scrolling when long", async ({ page, nina, panel }) => {
    await page.clock.install();
    await nina.open("portrait");
    await nina.connected();
    const long = Array.from({ length: 40 }, (_, i) => `Line ${i + 1} of what the search found.`).join(" ");
    panel.emit({ ev: "tool", name: "web_search", args: { q: "news" }, result: { status: "ok", text: long } });
    await expect.poll(() => card(page).then((c) => c.open)).toBe("News");
    const body = await page.evaluate(() => { const b = document.querySelector("nina-card").shadowRoot.querySelector(".gbody");
      return { over: b.scrollHeight > b.clientHeight + 4, scrolls: getComputedStyle(b).overflowY }; });
    expect(body).toEqual({ over: true, scrolls: "auto" });
    await page.evaluate(() => document.querySelector("nina-card").guestMin());
    expect(await glyphs(page)).toContain("news");
    await page.clock.runFor(9 * 60000);
    expect(await glyphs(page)).toContain("news");
    await page.clock.runFor(2 * 60000);
    await expect.poll(() => glyphs(page)).not.toContain("news");
  });
});
