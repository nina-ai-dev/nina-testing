// screens-shared.spec: what her screens show is kept once, by her panel (her core), and every screen draws the same
// (nina-live docs/design/qt-view.md, step 4: a browser and a car's head unit at once). Two screens of hers, upright,
// on one panel: what one does to the card over her face, the other shows; her core's write, both; a screen starting
// later shows it as it is.
import { test, expect } from "./nina.mjs";

const over = (pg) => pg.evaluate(() => {
  const r0 = document.querySelector("nina-card")?.shadowRoot, g = r0?.querySelector(".guest");
  return { open: !g || g.hidden ? null : g.querySelector(".gtitle").textContent, tabs: [...(r0?.querySelectorAll(".dock .tab") || [])].map((t) => t.dataset.k) };
});
// settled: the screens' writes of what her event drew are told (each screen draws a tool's card by itself and tells it
// half a second later; a person's change in that window can be overwritten: the limit until her core draws her tools'
// cards, nina-live docs/design/qt-view.md step 4)
const settled = (...pgs) => Promise.all(pgs.map((pg) => expect.poll(() => pg.evaluate(() => !window.__ninaHub.saveT && !window.__ninaHub.saving),
  { message: "its writes told" }).toBe(true)));
const search = (panel) => panel.emit({ ev: "tool", name: "web_search", args: { q: "news" }, result: { status: "ok", text: "Three things happened today." } });

test.describe("two screens of hers, upright", () => {
  test.use({ viewport: { width: 450, height: 800 } });

  const second = async (page, panel, nina) => {
    const b = await page.context().newPage();
    await b.route((url) => !url.href.startsWith(panel.url), (r) => { nina.outside.push(r.request().url()); return r.abort("blockedbyclient"); });
    b.on("pageerror", (e) => nina.errors.push(`second screen: ${e.name}: ${e.message}`));
    await b.goto(panel.url + "/nina/shell.html?parallax=0&portrait");
    return b;
  };

  test("a card docked on one screen docks on the other; opened again there, open here", async ({ page, nina, panel }) => {
    await nina.open("portrait");
    const b = await second(page, panel, nina);
    await nina.connected(2);
    search(panel);
    for (const pg of [page, b]) await expect.poll(() => over(pg).then((c) => c.open)).toBe("Info");
    await settled(page, b);
    await page.evaluate(() => document.querySelector("nina-card").guestMin()); // this screen's person docks it
    await expect.poll(() => over(b).then((c) => c.open), { message: "the other screen docked it" }).toBe(null);
    expect((await over(b)).tabs).toContain("info");
    await settled(page, b);
    await b.locator('nina-card .dock .tab[data-k="info"]').click(); // the other screen's person opens it again
    await expect.poll(() => over(page).then((c) => c.open), { message: "open on this screen again" }).toBe("Info");
    expect(panel.state.facts.screen.rev).toBeGreaterThanOrEqual(2);
  });

  test("her core's write: both screens show it", async ({ page, nina, panel }) => {
    await nina.open("portrait");
    const b = await second(page, panel, nina);
    await nina.connected(2);
    search(panel);
    for (const pg of [page, b]) await expect.poll(() => over(pg).then((c) => c.open)).toBe("Info");
    await settled(page, b);
    panel.screenSet({ openGuest: null });
    for (const pg of [page, b]) await expect.poll(() => over(pg).then((c) => c.open), { message: "docked by her core" }).toBe(null);
  });

  test("a screen starting later shows what the others show", async ({ page, nina, panel }) => {
    await nina.open("portrait");
    await nina.connected();
    search(panel);
    await expect.poll(() => over(page).then((c) => c.open)).toBe("Info");
    await expect.poll(() => panel.state.facts.screen?.openGuest).toBe("info");
    const b = await second(page, panel, nina);
    await expect.poll(() => over(b).then((c) => c.open)).toBe("Info");
  });
});
