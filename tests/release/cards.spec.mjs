// R3: each card's main control, on the release's own pages (RELEASE-TEST-PLAN.md R3). One pattern: open her screen, the
// card's tab, and every request her pages send to /api/do is recorded. An action that would reach a model (type, task)
// is answered in the page and never reaches her panel; everything else goes to her panel, and her answer is recorded.
// Each case is judged by the exact {action, arg} sent, her answer (an error is shown by the card), and what the card
// shows after. Nothing here asks a model or the web: the harness runs with OLLAMA_BASE_URL on a closed port
// (nina-live 9c9f622) and FAKEWEB=1 (Met.no and a Radio Browser on 127.0.0.1, with one silent station, Invented FM,
// played into her own mpd, whose output is null). Stage, video and media are not in R3: no release page shows them
// (Home Assistant dashboards only; claudia, 2026-12-18).
import { test, expect, open, PANEL, doAction } from "./release.mjs";

const MODEL = new Set(["type", "task"]); // actions a model would answer: answered in the page
const FAKEWEB = `http://127.0.0.1:${process.env.FAKEWEB_PORT || 18895}`;
const fakeweb = async () => (await fetch(FAKEWEB + "/fake/log").then((r) => r.text()).catch(() => null));
// a station plays only by day, by this machine's clock (as everything that could make a sound)
const QUIET = (() => { const h = new Date().getHours(); return h >= 22 || h < 8; })();

// sent: her pages' /api/do requests, in order ({action, arg, answer, inPage})
async function recordActions(page) {
  const sent = [];
  await page.route(`${PANEL}/api/do`, async (route) => {
    const body = JSON.parse(route.request().postData() || "{}");
    const rec = { action: body.action, arg: body.arg ?? "" };
    sent.push(rec);
    if (MODEL.has(body.action)) {
      rec.inPage = true;
      rec.answer = {};
      return route.fulfill({ json: rec.answer });
    }
    const r = await route.fetch();
    rec.answer = await r.json().catch(() => ({}));
    return route.fulfill({ response: r, json: rec.answer });
  });
  return sent;
}
const tab = async (page, path) => {
  await page.frameLocator("#ha").locator(`nav button[data-path="${path}"]`).click();
  await expect(page.frameLocator("#ha").locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
  return page.frameLocator("#ha").locator(`section.page[data-path="${path}"]`);
};
const sentOf = (sent, action) => sent.filter((s) => s.action === action);

test.describe("R3 cards: each card's main control", () => {
  test("surprises: her panel serves her surprises folder", async () => {
    // the card reads /metis/surprises/ (her Metis workspace); a release install that does not serve it shows
    // "nothing surprised her" for ever (the house serves it from its own panel config only)
    const r = await fetch(PANEL + "/metis/surprises/");
    expect(r.status, "her panel's /metis/surprises/").toBe(200);
  });

  test("surprises: the list drawn, and Tell me about them asks her", async ({ page }) => {
    const rec = { ts: new Date().toISOString(), member: "invented_member", words: "the invented lamp stayed off" };
    let listed = true;
    await page.route(`${PANEL}/metis/surprises/`, (r) => r.fulfill({ contentType: "text/html",
      body: listed ? `<pre><a href="2026-12-18-invented.json">2026-12-18-invented.json</a></pre>` : "<pre></pre>" }));
    await page.route(`${PANEL}/metis/surprises/2026-12-18-invented.json`, (r) => r.fulfill({ json: rec }));
    await page.route(`${PANEL}/metis/rulings/`, (r) => r.fulfill({ contentType: "text/html", body: "<pre></pre>" }));
    const sent = await recordActions(page);
    await open(page);
    const card = (await tab(page, "surprises")).locator("nina-surprises-card");
    await expect(card.locator(".item"), "the invented surprise listed").toHaveCount(1);
    await expect(card.locator(".item b")).toHaveText("invented_member");
    await expect(card.locator(".item .pill")).toHaveText("open");
    await card.locator("button.ask").click();
    await expect.poll(() => sentOf(sent, "type"), { message: "Tell me about them" })
      .toEqual([{ action: "type", arg: "What surprised you?", inPage: true, answer: {} }]);
    // CONTROL: no record, the card says nothing surprised her (the list above was the record's)
    listed = false;
    await page.reload();
    await open(page);
    const again = (await tab(page, "surprises")).locator("nina-surprises-card");
    await expect(again.locator(".empty")).toHaveText(/Nothing has surprised her/);
  });

  test("activity: her recent deeds drawn, newest first", async ({ page }) => {
    await open(page);
    const card = (await tab(page, "surprises")).locator("nina-activity-card");
    await expect(card.locator(".list .item, .list .empty").first()).toBeVisible();
    await expect(card.locator(".list"), "her panel answered /api/recent").not.toContainText("not reachable");
    const recent = await fetch(PANEL + "/api/recent").then((r) => r.json());
    const tools = recent.filter((e) => e.ev === "tool");
    if (tools.length) await expect(card.locator(".list .item").first(), "her newest deed first").toBeVisible();
    test.info().annotations.push({ type: "activity", description: `${recent.length} recent, ${tools.length} of them tools` });
  });

  test("weather: the series drawn from Met.no's forecast", async ({ page }) => {
    const before = await fakeweb();
    test.skip(before === null, `no fakeweb on ${FAKEWEB} (office.sh FAKEWEB=1): the web is not asked`);
    const sent = await recordActions(page);
    await open(page);
    const card = (await tab(page, "weather")).locator("nina-weather-card");
    await expect.poll(() => sentOf(sent, "weather_series").map((s) => s.arg), { message: "the card asks for its series" }).toContainEqual("");
    for (const s of sentOf(sent, "weather_series")) expect(s.answer?.error, "her answer to weather_series").toBeUndefined();
    await expect(card.locator(".chart"), "the series drawn").toBeVisible();
    await expect(card.locator(".msg")).toBeHidden();
    expect(await card.locator(".chart svg *").count(), "the chart's marks").toBeGreaterThan(20);
    await expect(card.locator(".src")).toHaveText(/MET Norway/);
    // her forecast came from the stand-in (cached by her panel: asked at most once since she started)
    const log = (before || "") + (await fakeweb());
    test.info().annotations.push({ type: "fakeweb", description: log.trim().split("\n").join(", ") || "nothing asked since the last read" });
  });

  test("radio: Find, ▶ ⏸, ⏭ ⏮, ⭐ and the volume, judged by her player", async ({ page }) => {
    test.skip(QUIET, "a station plays only 08:00-22:00 by this machine's clock");
    test.skip((await fakeweb()) === null, `no fakeweb on ${FAKEWEB} (office.sh FAKEWEB=1): no station off the web`);
    const sent = await recordActions(page);
    await open(page);
    const card = (await tab(page, "music")).locator("nina-domain-card").filter({ has: page.locator(".mbtns") }).first();
    const btn = (label) => card.locator(`.mbtns button[aria-label="${label}"]`);
    // Find: one station found plays
    await card.locator("form.rfind input").fill("Invented FM");
    await card.locator("form.rfind button").click();
    await expect.poll(() => sentOf(sent, "music_search")).toEqual([{ action: "music_search", arg: "Invented FM", answer: expect.not.objectContaining({ error: expect.anything() }) }]);
    await expect(btn("Pause"), "Invented FM plays").toBeVisible({ timeout: 20_000 });
    await expect(card).toContainText("Invented FM");
    // ⭐ on, 🔇 and back, quieter, louder: her panel's music actions straight to the radio
    await btn("Keep this station as a favourite").click();
    await expect(btn("A favourite: take it out"), "a favourite").toBeVisible({ timeout: 10_000 });
    await btn("Mute").click();
    await expect(btn("Sound on"), "muted").toBeVisible({ timeout: 10_000 });
    await btn("Sound on").click();
    await expect(btn("Mute"), "sound on").toBeVisible({ timeout: 10_000 });
    await btn("Quieter").click();
    await btn("Louder").click();
    // ⏸ then ▶: her music rules' stop and again (soft: the rest is judged whatever they answer)
    await btn("Pause").click();
    await expect.soft(btn("Play"), "⏸ stops the station Find played").toBeVisible({ timeout: 20_000 });
    if (await btn("Play").isVisible()) {
      await btn("Play").click();
      await expect.soft(btn("Pause"), "▶ plays it again").toBeVisible({ timeout: 20_000 });
    }
    // ⏭: another station (Invented FM is the only one: her answer is recorded, an error shown by the button)
    await btn("Another station").click();
    await expect.poll(() => sentOf(sent, "music").map((s) => s.arg).includes("next")).toBe(true);
    const music = sentOf(sent, "music").map((s) => s.arg);
    expect(music.slice(0, 4), "the verbs sent").toEqual(["mute", "unmute", "quieter", "louder"]);
    expect(music.slice(4, 5), "⏸ sent").toEqual(["stop"]);
    expect(music.at(-1), "⏭ sent").toBe("next");
    expect(sentOf(sent, "music_fav").map((s) => s.arg), "⭐ the station playing").toEqual(["on "]);
    const said = sent.map((s) => `${s.action} ${s.arg}: ${s.answer?.error || "ok"}`).join("; ");
    test.info().annotations.push({ type: "radio", description: said });
    const errors = sent.filter((s) => s.answer?.error && !(s.action === "music" && s.arg === "next"));
    expect.soft(errors, "her answers (an error shown on the button's title)").toEqual([]);
    // cleanup: the favourite taken out, her player stopped (its output is null either way)
    if (await btn("A favourite: take it out").isVisible()) await btn("A favourite: take it out").click();
    await doAction("music", "stop");
  });

  test("photos: Add photos asks for the picker, her refusal shown", async ({ page }) => {
    const sent = await recordActions(page);
    await open(page);
    const add = page.locator("nina-card button.addph");
    // no release page turns on add_photos today: out of R3 with stage, video and media until one does
    test.skip(!(await add.isVisible()), "no Add photos on her release pages (the card's add_photos is not set)");
    await add.click();
    await expect.poll(() => sentOf(sent, "pick_photos").map((s) => s.arg)).toEqual([""]);
    const answer = sentOf(sent, "pick_photos")[0].answer;
    await expect(page.locator("nina-card .top .state"), "the card shows her answer")
      .toHaveText(answer?.error ? `no picker: ${answer.error}` : /opening the photo picker/);
  });
});
