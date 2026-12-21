// screens-shared.spec: what her screens show is kept once, by her panel (her core), and every screen draws the same
// (nina-live docs/design/qt-view.md, step 4: a browser and a car's head unit at once). Two screens of hers, upright,
// on one panel: what one does to the card over her face, the other shows; her core's write, both; a screen starting
// later shows it as it is.
import { test, expect } from "./nina.mjs";

const over = (pg) => pg.evaluate(() => {
  const r0 = document.querySelector("nina-card")?.shadowRoot, g = r0?.querySelector(".guest");
  return { open: !g || g.hidden ? null : g.querySelector(".gtitle").textContent, tabs: [...(r0?.querySelectorAll(".dock .tab") || [])].map((t) => t.dataset.k) };
});
// settled: the screens' writes are told (a person's change is told half a second later)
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

  // her tools' cards are her core's (step 5b): a screen makes none of a tool's event by itself; her core puts it and
  // opens it, on every screen at once; a person's change on one screen meanwhile stays (put and drop by key)
  test("a tool's card is her core's: none without it; put by her core, on both screens, a person's change kept", async ({ page, nina, panel }) => {
    panel.core = false; // the panel without her core's part: a tool's event alone
    await nina.open("portrait");
    const b = await second(page, panel, nina);
    await nina.connected(2);
    search(panel);
    await page.waitForTimeout(800);
    for (const pg of [page, b]) expect((await over(pg)).open, "a screen made a tool's card by itself").toBe(null);
    expect(panel.state.facts.screen?.guests || {}).toEqual({});
    panel.screenSet({ put: { music: { kind: "music", scene: "music", title: "Music", station: "Test FM", at: Date.now() } }, openGuest: "music" });
    for (const pg of [page, b]) await expect.poll(() => over(pg).then((c) => c.open)).toBe("Music");
    await page.evaluate(() => document.querySelector("nina-card").guestMin()); // this screen's person docks the radio
    panel.screenSet({ put: { info: { kind: "info", scene: "info", title: "Info", text: "News.", at: Date.now() } }, openGuest: "info" }); // her core, at once
    for (const pg of [page, b]) await expect.poll(() => over(pg).then((c) => c.tabs.includes("music") && c.open === "Info"), { message: "both cards" }).toBe(true);
    await settled(page, b);
    const g = panel.state.facts.screen.guests;
    expect(Object.keys(g).sort()).toEqual(["info", "music"]);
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
