// Her screen in Nina Pocket (the phone project: the Pixel 7, the app's bridge faked, the phone's plugins). What the
// phone does differently today, each of her shared screens' window.NinaApp branches (nina-live docs/design/one-screen.md):
// these tests hold it while those branches move into one device layer (the user, 2026-12-09: "start with the phone
// tests").
import { test, expect } from "../nina.mjs";

const top = (page) => page.evaluate(() => {
  const r = document.querySelector("nina-card").shadowRoot, b = (s) => r.querySelector(s);
  const shown = (e) => !!e && getComputedStyle(e).display !== "none" && !e.hidden;
  return { remote: document.body.classList.contains("remote"), getapp: shown(b("button.getapp")), gear: b("button.ha").title,
    turn: shown(b("button.turn")), turnBeforeGear: !!b("button.turn") && b("button.turn").nextElementSibling === b("button.ha"),
    mic: b('button[data-p="mic"]').classList.contains("on"), voice: b('button[data-p="voice"]').classList.contains("on") };
});
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const guest = (page) => page.evaluate(() => {
  const r = document.querySelector("nina-card").shadowRoot, g = r.querySelector(".guest");
  return { open: g.hidden ? null : g.querySelector(".gtitle")?.textContent, tabs: [...r.querySelectorAll(".dock .tab")].map((t) => t.dataset.k) };
});

// a phone turns by itself: no portrait/landscape switch on its top bar; a tablet in the app keeps it, before the gear
// (nina-kiosk 3f49a20, the user 2026-12-17; a tablet that would not turn, 2026-12-03)
test("her screen opens as in the app: her screen alone, no QR code to the app, the gear is her settings, no turn on a phone", async ({ page, nina }) => {
  await nina.open();
  await nina.connected();
  await expect.poll(() => top(page).then((t) => t.gear)).toBe("Her settings");
  expect(await top(page)).toMatchObject({ remote: true, getapp: false, gear: "Her settings", turn: false });
  expect(await wide(page), "nothing wider than the phone").toBeLessThanOrEqual(0);
});

test("her mic and voice are the app's: shown as it holds them, switched through it, never her panel's prefs", async ({ page, nina }) => {
  const prefs = [];
  page.on("request", (r) => { if (r.url().includes("/api/prefs") && r.method() === "POST") prefs.push(r.postData()); });
  await nina.open();
  await nina.connected();
  await expect.poll(() => top(page).then((t) => [t.mic, t.voice])).toEqual([false, true]); // the app's: mic off, voice on
  await page.evaluate(() => document.querySelector("nina-card").shadowRoot.querySelector('button[data-p="mic"]').click());
  await expect.poll(() => nina.app.calls("set")).toEqual([["set", "mic", true]]);
  await expect.poll(() => top(page).then((t) => t.mic)).toBe(true);
  await page.evaluate(() => document.querySelector("nina-card").shadowRoot.querySelector('button[data-p="voice"]').click());
  await expect.poll(() => nina.app.calls("set")).toEqual([["set", "mic", true], ["set", "voice", false]]);
  expect(await nina.app.state()).toMatchObject({ mic: true, voice: false });
  expect(prefs, "her panel's prefs untouched (the room's mic and voice)").toEqual([]);
});

test.describe("a tablet in the app (its short side 800 px)", () => {
  test.use({ screen: { width: 800, height: 1280 }, viewport: { width: 800, height: 1280 } });
  test("the turn, before the gear, asks the app to turn the screen; no layout kept in the page", async ({ page, nina }) => {
    await nina.open();
    await nina.connected();
    await expect.poll(() => top(page).then((t) => [t.turn, t.turnBeforeGear])).toEqual([true, true]);
    await page.evaluate(() => document.querySelector("nina-card").shadowRoot.querySelector("button.turn").click());
    await expect.poll(() => nina.app.calls("rotate")).toEqual([["rotate", "landscape"]]);
    expect(await page.evaluate(() => localStorage.getItem("nina.layout"))).toBe(null);
  });
});

test("the gear opens her settings page (no Home Assistant in the app)", async ({ page, nina }) => {
  const asked = [];
  page.on("request", (r) => asked.push(r.url()));
  await nina.open();
  await nina.connected();
  await page.evaluate(() => document.querySelector("nina-card").shadowRoot.querySelector("button.ha").click());
  await expect.poll(() => page.frames().some((f) => /\/nina\/side\.html\?page=settings/.test(f.url()))).toBe(true);
  expect(asked.filter((u) => u.includes(":8123")), "Home Assistant never asked").toEqual([]);
});

test("the radio playing: its card over her face without any guests setting, its glyph after", async ({ page, nina, panel }) => {
  await nina.open();
  await nina.connected();
  panel.emit({ ev: "view", lines: [{ key: "music.now", items: [{ state: "playing", title: "Test FM" }] }] });
  await expect.poll(() => guest(page).then((g) => g.open || g.tabs.join()), { timeout: 8000 }).toMatch(/Music|music/);
});

test("the radio's stop asks her panel; the app's own player is stopped only when her panel does not answer", async ({ page, nina, panel }) => {
  await nina.open();
  await nina.connected();
  await page.evaluate(() => document.querySelector("nina-card").stopRadio());
  await expect.poll(() => panel.did("music").map((c) => c.arg)).toEqual(["stop"]);
  expect(await nina.app.calls("set"), "her panel answered: the app's player left to it").toEqual([]);
});

test.describe("landscape", () => {
  test.use({ viewport: { width: 839, height: 412 } });
  test("her screen fits the phone on its side", async ({ page, nina }) => {
    await nina.open();
    await nina.connected();
    expect(await top(page)).toMatchObject({ remote: true, getapp: false, gear: "Her settings" });
    expect(await wide(page)).toBeLessThanOrEqual(0);
  });
});

test("her settings on the phone: Google's card and the app's own (Android), no host's plugins, nothing wider than the phone", async ({ page, nina }) => {
  await nina.side("settings");
  await expect(page.locator('section.page[data-path="settings"]')).toHaveClass(/\bon\b/);
  await page.waitForLoadState("networkidle");
  const r = await page.evaluate(() => {
    const sec = document.querySelector('section.page[data-path="settings"]');
    const tags = [...sec.querySelectorAll("*")].map((e) => e.localName).filter((t) => t.startsWith("nina-"));
    const a = sec.querySelector("nina-android-card");
    return { tags, android: a?.shadowRoot?.querySelector(".head .title")?.textContent || null };
  });
  expect(r.android, "the app's own plugin's card drawn, in her frame").toBe("Android");
  for (const t of ["nina-host-card", "nina-plugin-card", "nina-whatsapp-card", "nina-home-control-card", "nina-tuya-card", "nina-prana-card"]) expect(r.tags).not.toContain(t);
  expect(await wide(page)).toBeLessThanOrEqual(0);
});

test("the app's own card on her frame: its background settings her switch, switched through the app", async ({ page, nina }) => {
  await nina.side("settings");
  const card = page.locator('section.page[data-path="settings"] nina-android-card');
  const nbg = card.locator("input.nbg"), nls = card.locator("input.nls");
  await expect(nbg).toBeVisible();
  const look = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return `${r.width}x${r.height} ${s.appearance}`; });
  expect(await look(nbg)).toBe("38x22 none");
  expect(await look(nls)).toBe("38x22 none");
  expect(await card.evaluate((e) => e.shadowRoot.querySelectorAll("style").length), "no style of its own").toBe(0);
  await expect(nls, "listening needs the background").toBeDisabled();
  await nbg.click();
  await expect.poll(() => nina.app.calls("set")).toEqual([["set", "background", true]]);
  await expect(nls).toBeEnabled({ timeout: 4000 });
  await nls.click();
  await expect.poll(() => nina.app.calls("set")).toEqual([["set", "background", true], ["set", "listen", true]]);
});

// A video on her stage, shown again by her screen starting within half an hour (nina-presenter screenFrom), comes back
// still: nothing starts its sound, so the app hears no other program and she is not sent to sleep (nina-controller,
// 2026-12-11: her phone put YouTube on at each restart and its sound, seen as another app's, sent her to sleep;
// nina-kiosk 2c2b6f1). The app's own part (her setup narration is not another app's) is nina-pocket 37fee4d; the whole
// case on a device: tests/android/app.spec.mjs.
test.describe("a video on her stage when her screen starts again", () => {
  const shown = (page) => page.evaluate(() => {
    const c = document.querySelector("nina-card"), st = c.stg, fr = c.shadowRoot.querySelector(".sbody iframe");
    return st ? { what: st.what, playing: st.playing, autoplay: fr ? new URL(fr.src).searchParams.get("autoplay") : null } : null;
  });
  const saved = (panel, minutes) => (panel.state.facts.screen = { at: Math.floor(Date.now() / 1000) - minutes * 60,
    guests: {}, openGuest: null, stg: { what: "videos", o: {}, min: false } });

  test("within half an hour: the video is shown again, still; no program audio told", async ({ page, nina }) => {
    saved(nina.panel, 10);
    await nina.open();
    await nina.connected();
    await expect.poll(() => shown(page)).toEqual({ what: "videos", playing: false, autoplay: "0" });
    await page.waitForTimeout(1500); // the player's handshake would have asked it to play by now
    expect(await shown(page)).toEqual({ what: "videos", playing: false, autoplay: "0" });
    expect(nina.panel.did("stage_audio"), "no program audio told to her").toEqual([]);
  });

  // beside her pages the record is kept for later, with no player behind it: it says not playing (claudia's first tablet
  // run found it 'playing'; nina-kiosk 479f090); turned upright, it is shown still (nina-controller, 2026-12-11)
  test.describe("beside her pages", () => {
    test.use({ viewport: { width: 839, height: 412 } });
    test("kept, not playing; turned upright, shown still", async ({ page, nina }) => {
      saved(nina.panel, 10);
      await nina.open();
      await nina.connected();
      await expect.poll(() => shown(page)).toEqual({ what: "videos", playing: false, autoplay: null });
      expect(await page.evaluate(() => window.__ninaShell.faceStage)).toBe(false);
      await page.setViewportSize({ width: 412, height: 839 });
      await expect.poll(() => page.evaluate(() => window.__ninaShell.faceStage)).toBe(true);
      await expect.poll(() => shown(page)).toEqual({ what: "videos", playing: false, autoplay: "0" });
      await page.waitForTimeout(1500);
      expect(await shown(page)).toEqual({ what: "videos", playing: false, autoplay: "0" });
      expect(nina.panel.did("stage_audio"), "no program audio told to her").toEqual([]);
    });
  });

  test("CONTROL: saved more than half an hour ago, nothing is shown again", async ({ page, nina }) => {
    saved(nina.panel, 31);
    await nina.open();
    await nina.connected();
    await page.waitForTimeout(1500);
    expect(await shown(page)).toBe(null);
  });
});
