// R3: each card's main control, on the release's own pages (RELEASE-TEST-PLAN.md R3). One pattern: open her screen, the
// card's tab, and every request her pages send to /api/do is recorded. An action that would reach a model (type, task)
// is answered in the page and never reaches her panel; everything else goes to her panel, and her answer is recorded.
// Each case is judged by the exact {action, arg} sent, her answer (an error is shown by the card), and what the card
// shows after. Nothing here asks a model or the web: the harness runs with OLLAMA_BASE_URL on a closed port
// (nina-live 9c9f622) and FAKEWEB=1 (Met.no and a Radio Browser on 127.0.0.1, with one silent station, Invented FM,
// played into her own mpd, whose output is null). Stage, video and media are not in R3: no release page shows them
// (Home Assistant dashboards only; claudia, 2026-12-18).
import fs from "node:fs";
import { test, expect, open, PANEL, DIR, ADB, LOG, doAction, herWrite, herRemove, adbApp } from "./release.mjs";

const MODEL = new Set(["type", "task"]); // actions a model would answer: answered in the page
const FAKEWEB = `http://127.0.0.1:${process.env.FAKEWEB_PORT || 18895}`;
// a phone asks the real web (Met.no, Radio Browser), unless her config names this machine's fakeweb at the emulator's
// address for it (10.0.2.2): a lab edit of the app's files/nina/nina.yaml (services.weather.url; its own assets come
// back only at the next install), reports/RELEASE-EMULATOR-2026-12-19.md
const phoneConfig = () => { try { return String(adbApp(["cat", "files/nina/nina.yaml"])); } catch { return ""; } };
const phoneAsksFakeweb = () => phoneConfig().includes(`http://10.0.2.2:${new URL(FAKEWEB).port}/`);
// her radio's directory there too (music.directory; fakeweb names the station's stream at the address it is asked on)
const phoneRadioAtFakeweb = () => new RegExp(`^  directory: http://10\\.0\\.2\\.2:${new URL(FAKEWEB).port}\\b`, "m").test(phoneConfig());
const fakeweb = async () => (ADB && !phoneAsksFakeweb() ? null : await fetch(FAKEWEB + "/fake/log").then((r) => r.text()).catch(() => null));
const noFakeweb = (what) => ADB ? `a phone asks the real web: its config names no fakeweb at 10.0.2.2 (${what})` : `no fakeweb on ${FAKEWEB} (office.sh FAKEWEB=1): ${what}`;
// a station plays only by day, by this machine's clock (as everything that could make a sound)
// quiet hours by this machine's clock, 03:00–08:00 (the user, 2026-12-10); an emulator (RELEASE_ADB, -no-audio) is silent at any hour
const QUIET = (() => { const h = new Date().getHours(); return !process.env.RELEASE_ADB && h >= 3 && h < 8; })();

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
    // the card reads /metis/surprises/ (her Metis workspace); every install's panel serves it (nina-live: before, only
    // the house's own panel config did, and a shipped Nina's card said nothing surprised her for ever)
    const r = await fetch(PANEL + "/metis/surprises/");
    expect(r.status, "her panel's /metis/surprises/").toBe(200);
  });

  test("surprises: a record in her workspace listed, and Tell me about them asks her", async ({ page }) => {
    test.skip(!LOG, "no RELEASE_DIR or RELEASE_ADB: her workspace, a local target's or an emulator's");
    // her workspace: metis beside her log (DIR/.local/share/nina, or the app's own); an invented record, as her runtime drops one
    // its own id each run: a tap marks a record seen and her page leaves a seen one out for good (a fixed id passed
    // once, then was never listed again)
    const id = `${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}-invented`;
    const file = `metis/surprises/${id}.json`;
    const listed = async () => (await fetch(PANEL + "/metis/surprises/").then((r) => r.text())).includes(`${id}.json`);
    expect(await listed(), "no invented record left from before").toBe(false);
    // CONTROL first: her workspace with no record, the card says nothing surprised her
    const none = (await fetch(PANEL + "/metis/surprises/").then((r) => r.text())).match(/\.json"/g);
    if (!none) {
      await open(page);
      const empty = (await tab(page, "surprises")).locator("nina-surprises-card");
      await expect(empty.locator(".empty")).toHaveText(/Nothing has surprised her/);
    }
    herWrite(file, JSON.stringify({ id, ts: new Date().toISOString(), who: "nina", member: "invented_member",
      reading: { kind: "invented" }, words: "the invented lamp stayed off", status: "open" }));
    try {
      expect(await listed(), "her panel lists the record").toBe(true);
      const sent = await recordActions(page);
      await open(page);
      const card = (await tab(page, "surprises")).locator("nina-surprises-card");
      const row = card.locator(".item").filter({ hasText: "invented_member" });
      await expect(row, "the invented surprise listed").toHaveCount(1);
      // her Surprises page as her panel makes it (kiosk, 2026-12-19): one sentence each, no status pill; a tap marks
      // it seen (surprises_seen with its ids) and it leaves the list
      await expect(row).toContainText("the invented lamp stayed off");
      await card.locator("button.ask").click();
      await expect.poll(() => sentOf(sent, "type"), { message: "Tell me about them" })
        .toEqual([{ action: "type", arg: "What surprised you?", inPage: true, answer: {} }]);
      await row.click();
      await expect.poll(() => sentOf(sent, "surprises_seen").map((x) => JSON.parse(x.arg || "{}").ids?.length > 0), { message: "a tap marks it seen" })
        .toEqual([true]);
      expect(sentOf(sent, "surprises_seen")[0].answer?.error, "her answer to surprises_seen").toBeUndefined();
    } finally {
      herRemove(file);
      herRemove(file.replace(/\.json$/, ".seen")); // the tap's mark, beside it
    }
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
    test.skip(before === null, noFakeweb("the web is not asked"));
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
    test.skip(QUIET, "quiet hours (03:00–08:00 by this machine's clock): no station plays in the room");
    test.skip(!!ADB && !phoneRadioAtFakeweb(), "a phone: its config names no radio directory at fakeweb's 10.0.2.2 (scripts/pocket-fakeweb.sh on)");
    test.skip((await fakeweb()) === null, noFakeweb("no station off the web"));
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
    // a favourite left by an earlier run that failed before its cleanup: taken out first (its music_fav not judged)
    if (await btn("A favourite: take it out").isVisible()) {
      await btn("A favourite: take it out").click();
      await expect(btn("Keep this station as a favourite"), "the leftover favourite taken out").toBeVisible({ timeout: 10_000 });
      sent.splice(0, sent.length, ...sent.filter((s) => s.action !== "music_fav"));
    }
    // ⭐ on, 🔇 and back, quieter, louder: her panel's music actions straight to the radio
    await btn("Keep this station as a favourite").click();
    await expect(btn("A favourite: take it out"), "a favourite").toBeVisible({ timeout: 10_000 });
    await btn("Mute").click();
    await expect(btn("Sound on"), "muted").toBeVisible({ timeout: 10_000 });
    await btn("Sound on").click();
    await expect(btn("Mute"), "sound on").toBeVisible({ timeout: 10_000 });
    await btn("Quieter").click();
    await btn("Louder").click();
    // ⏸ then ▶: her music rules' stop and again (Find played it through her rules: her world knows it plays)
    await btn("Pause").click();
    await expect(btn("Play"), "⏸ stops the station Find played").toBeVisible({ timeout: 20_000 });
    await btn("Play").click();
    await expect(btn("Pause"), "▶ plays it again").toBeVisible({ timeout: 20_000 });
    // ⏭: another station (Invented FM is the only one: her answer is recorded, an error shown by the button)
    await btn("Another station").click();
    await expect.poll(() => sentOf(sent, "music").map((s) => s.arg).includes("next")).toBe(true);
    const music = sentOf(sent, "music").map((s) => s.arg);
    expect(music.slice(0, 4), "the verbs sent").toEqual(["mute", "unmute", "quieter", "louder"]);
    expect(music.slice(4, 6), "⏸ ▶ sent").toEqual(["stop", "again"]);
    expect(music.at(-1), "⏭ sent").toBe("next");
    expect(sentOf(sent, "music_fav").map((s) => s.arg), "⭐ the station playing").toEqual(["on "]);
    const said = sent.map((s) => `${s.action} ${s.arg}: ${s.answer?.error || "ok"}`).join("; ");
    test.info().annotations.push({ type: "radio", description: said });
    // the card's own actions judged; what else the page asked meanwhile is recorded (a phone's page asks
    // plugin_call host /ui/state, a desktop plugin it has not: a triage note, reports/RELEASE-EMULATOR-2026-12-19.md)
    const RADIO = new Set(["music_search", "music", "music_fav"]);
    const errors = sent.filter((s) => RADIO.has(s.action) && s.answer?.error && !(s.action === "music" && s.arg === "next"));
    const others = sent.filter((s) => !RADIO.has(s.action) && s.answer?.error);
    if (others.length) test.info().annotations.push({ type: "other errors meanwhile", description: others.map((s) => `${s.action} ${s.arg}: ${s.answer.error}`).join("; ") });
    expect(errors, "her answers (an error shown on the button's title)").toEqual([]);
    // cleanup: the favourite taken out, her player stopped (its output is null either way)
    if (await btn("A favourite: take it out").isVisible()) await btn("A favourite: take it out").click();
    await doAction("music", "stop");
    // CONTROL: ⏸ with nothing playing is refused, and her panel gives the card its words
    expect(await doAction("music", "stop"), "⏸ with nothing on").toEqual({ error: "Nothing is on." });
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
