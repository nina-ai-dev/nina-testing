// Her screen in the real Nina Pocket on an Android emulator (the android project: app.mjs). The phone project's checks
// (tests/phone/, the app's bridge faked) against the app itself: its own window.NinaApp, its own panel, its plugins.
// Run by hand when the app has changed (npm run test:android), never in npm test: it needs the emulator and the app set
// up on it. Every check leaves the app as it found it (a switch turned back, the screen turned back).
import { test, expect } from "./app.mjs";

test.describe.configure({ mode: "serial" }); // one app, one screen

const top = (p) => p.evaluate(() => {
  const r = document.querySelector("nina-card").shadowRoot, b = (s) => r.querySelector(s);
  const shown = (e) => !!e && getComputedStyle(e).display !== "none" && !e.hidden;
  const st = b(".state");
  return { remote: document.body.classList.contains("remote"), getapp: shown(b("button.getapp")), gear: b("button.ha").title,
    turn: shown(b("button.turn")), turnBeforeGear: !!b("button.turn") && b("button.turn").nextElementSibling === b("button.ha"),
    mic: b('button[data-p="mic"]').classList.contains("on"), voice: b('button[data-p="voice"]').classList.contains("on"),
    state: st.textContent, stateHigh: st.getBoundingClientRect().height, stateFont: parseFloat(getComputedStyle(st).fontSize),
    wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, size: [innerWidth, innerHeight] };
});
// a phone's screen (nina-card.js onPhone: the short side under 600): it turns by itself, no turn button on its top bar
// (nina-kiosk, the user, 2026-12-17); a tablet has one
const phone = (p) => p.evaluate(() => Math.min(screen.width, screen.height) < 600);
const click = (p, sel) => p.evaluate((s) => document.querySelector("nina-card").shadowRoot.querySelector(s).click(), sel);
const app = (p, ...a) => p.evaluate((a) => window.NinaApp[a[0]](...a.slice(1)), a);
// her settings page in the gear's frame (same origin)
const settings = (p) => p.evaluate(() => {
  const f = [...document.querySelectorAll("iframe")].find((f) => /side\.html\?page=settings/.test(f.src));
  if (!f?.contentDocument) return null;
  const d = f.contentDocument, w = f.contentWindow, sec = d.querySelector('section.page[data-path="settings"]');
  if (!sec?.classList.contains("on")) return null;
  const cards = [...sec.children].filter((e) => e.localName.startsWith("nina-"));
  const h = (e) => e.shadowRoot?.querySelector("h3, h2, .title")?.textContent.trim() || null;
  const boxes = (e) => [...(e.shadowRoot?.querySelectorAll("input[type=checkbox], button.switch") || [])].filter((x) => x.offsetParent)
    .map((x) => { const r = x.getBoundingClientRect(); return `${r.width}x${r.height} ${w.getComputedStyle(x).appearance}`; });
  return { cards: cards.map((e) => `${e.localName}: ${h(e)}`), wide: d.documentElement.scrollWidth - d.documentElement.clientWidth,
    switches: Object.fromEntries(cards.map((e) => [e.localName, [...new Set(boxes(e))]]).filter(([, b]) => b.length)) };
});

test("her screen opens as in the app: her screen alone, no QR code to the app, the gear is her settings, the turn before it on a tablet, none on a phone", async ({ app: { page } }) => {
  expect(page.url).toMatch(/\/nina\/shell\.html\?remote&fps=20,8&lite&scale=0\.7$/); // as mobile/persona.go opens it
  const tablet = !(await phone(page));
  // a phone's turn button stays in her top bar, hidden (nina-card.js: no switch on a phone): its place is a tablet's check
  expect(await top(page)).toMatchObject({ remote: true, getapp: false, gear: "Her settings", turn: tablet, ...(tablet && { turnBeforeGear: true }) });
  expect((await top(page)).wide, "nothing wider than the phone").toBeLessThanOrEqual(0);
});

test("the app's bridge: what her screens call, and the switches it holds", async ({ app: { page } }) => {
  const m = await page.evaluate(() => { const o = []; for (const k in window.NinaApp) if (typeof window.NinaApp[k] === "function") o.push(k); return o.sort(); });
  // nina-pocket MainActivity.NinaApp (main 7a25c1a, 2026-12-22): keepWho, report, reportTo, sight, version and who since 12-03's list
  expect(m).toEqual(["get", "hush", "keepWho", "near", "nearPair", "nearScan", "nearUnpair", "open", "report", "reportTo", "rotate", "say",
    "set", "sight", "version", "who"]);
  for (const k of ["mic", "voice", "radio"]) expect(typeof (await app(page, "get", k)), k).toBe("boolean");
});

test("her status is one word on one line", async ({ app: { page } }) => {
  const t = await top(page);
  expect(t.state.trim()).toMatch(/^\S+$/);
  expect(t.stateHigh, "one line").toBeLessThan(t.stateFont * 2);
});

test("her mic and voice are the app's: shown as it holds them, switched through it, never her panel's prefs", async ({ app: { page } }) => {
  for (const k of ["mic", "voice"]) {
    const was = await app(page, "get", k);
    expect((await top(page))[k], `${k} shown as the app holds it`).toBe(was);
    await click(page, `button[data-p="${k}"]`);
    await expect.poll(() => app(page, "get", k), `${k} switched in the app`).toBe(!was);
    await expect.poll(() => top(page).then((t) => t[k])).toBe(!was);
    await click(page, `button[data-p="${k}"]`); // back as it was
    await expect.poll(() => app(page, "get", k)).toBe(was);
  }
  expect(page.requests().filter((r) => r.url.includes("/api/prefs") && r.method === "POST"), "her panel's prefs untouched").toEqual([]);
});

test("the turn turns a tablet's screen, and back", async ({ app: { page } }) => {
  test.skip(await phone(page), "a phone turns by itself: no turn button on it (nina-kiosk, 2026-12-17); run on a tablet AVD");
  const [w, h] = (await top(page)).size;
  expect(w, "upright to begin with").toBeLessThan(h);
  await click(page, "button.turn");
  await expect.poll(() => top(page).then((t) => t.size[0] > t.size[1]), { timeout: 10_000 }).toBe(true);
  expect(await top(page)).toMatchObject({ gear: "Her settings", wide: 0 });
  expect(await page.evaluate(() => localStorage.getItem("nina.layout")), "no layout kept in the page").toBe(null);
  await click(page, "button.turn");
  await expect.poll(() => top(page).then((t) => t.size[0] < t.size[1]), { timeout: 10_000 }).toBe(true);
});

// a plugin's settings card on the phone: there when the plugin is (built in, or installed from a marketplace on the
// phone: the user, 2026-12-09, Home Assistant), never otherwise; a desktop's own (host) never
const PLUGIN_CARDS = { "home-assistant": "nina-home-control-card", communication: "nina-communication-card", tuya: "nina-tuya-card", prana: "nina-prana-card", host: "nina-host-card" };

test("the gear opens her settings: Google's and the app's own cards, each installed plugin's, no other, Home Assistant never asked by the page", async ({ app: { page } }) => {
  const installed = await page.evaluate(async () => ((await (await fetch("/api/state")).json()).facts?.settings?.plugins || []).map((p) => p.name));
  await click(page, "button.ha");
  await expect.poll(() => settings(page), { timeout: 10_000 }).not.toBe(null);
  await expect.poll(() => settings(page).then((s) => s.cards), { timeout: 10_000 }).toContain("nina-android-card: Android");
  const s = await settings(page);
  expect(s.cards).toContain("nina-setup-card: Google");
  expect(installed, "a desktop's own plugin").not.toContain("host");
  for (const [plugin, tag] of Object.entries(PLUGIN_CARDS))
    expect(s.cards.some((c) => c.startsWith(tag + ":")), `${tag}: ${installed.includes(plugin) ? "installed" : "not installed"}`).toBe(installed.includes(plugin));
  expect(s.wide, "nothing wider than the phone").toBeLessThanOrEqual(0);
  expect(page.requests().filter((r) => r.url.includes(":8123")), "Home Assistant never asked").toEqual([]);
});

// one-screen.md B: the app's own card on her frame and sheet (nina-pocket, 2026-12-09)
test("every on or off on her settings is her one switch, the app's own card's too", async ({ app: { page } }) => {
  await click(page, "button.ha");
  await expect.poll(() => settings(page).then((s) => s && s.cards.some((c) => c.startsWith("nina-android-card"))), { timeout: 10_000 }).toBe(true);
  const { switches } = await settings(page);
  for (const [card, kinds] of Object.entries(switches)) expect(kinds, card).toEqual(["38x22 none"]);
});

// nina-controller's case 1 (2026-12-09): Home Assistant's plugin (0.5.1, nina-live >= 603e900) in the app: its Test reads
// the registries over its websocket (no "closed by the server (1000)"). The address and token are the person's, entered
// by them in the app; skipped until they are. Her panel in the app, asked from her own page (it changes nothing).
test("Home Assistant's Test reads its registries, in the app", async ({ app: { page } }) => {
  const api = (path, body) => page.evaluate(async ([p, b]) => (await fetch(p, b ? { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(b) } : {})).json(), [path, body]);
  const ha = ((await api("/api/state")).facts?.settings?.market?.installed || []).find((p) => p.name === "home-assistant");
  test.skip(!ha, "the home-assistant plugin is not installed in the app");
  const r = await api("/api/do", { action: "plugin_test", arg: "home-assistant" });
  test.skip(/no token|not set|address/i.test(r.error || ""), "its address and token are not entered yet: " + r.error);
  expect(r.error, "her answer").toBeFalsy();
  const said = (await api("/api/state")).facts.settings.market.last || "";
  expect(said).not.toMatch(/closed by the server|registries could not be read/);
  expect(said).toMatch(/^"?connected to Home Assistant \d{4}\.\d+/);
});

// Her screen starting again within half an hour of a video on her stage (nina-controller, 2026-12-11: her phone put
// YouTube on at each restart; its sound, seen by the app as another app's program, sent her to sleep 3-15 s after her
// start): the video is shown again still, the app hears no other program, she stays awake. nina-kiosk 2c2b6f1 and
// nina-pocket 37fee4d; the screen's part alone: tests/phone/app.spec.mjs. Her page starts again here (a reload, her
// process kept: what her screen showed lives in her panel's memory only). Left as found: the stage closed, nothing saved.
test("a video on her stage when her screen starts again: shown still, no other program heard, she stays awake", async ({ app: { page, adb } }) => {
  const stage = () => page.evaluate(() => {
    const c = document.querySelector("nina-card"), st = c.stg, fr = c.shadowRoot.querySelector(".sbody iframe");
    return { alone: window.__ninaShell?.faceStage !== false, what: st?.what, playing: st?.playing,
      autoplay: fr ? new URL(fr.src).searchParams.get("autoplay") : null };
  });
  const state = () => page.evaluate(() => fetch("/api/state").then((r) => r.json()));
  await page.evaluate(() => fetch("/api/screen", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guests: {}, openGuest: null, stg: { what: "videos", o: {}, min: false } }) }));
  expect((await state()).facts?.screen?.stg?.what).toBe("videos");
  // awake to begin with: quiet for 90 s she sleeps of herself (mobile/android.yaml asleep_after)
  await page.evaluate(() => fetch("/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "wake", arg: "" }) }));
  await expect.poll(() => state().then((s) => s.status?.awake), "awake to begin with").toBe(true);
  adb("logcat", "-c");
  await page.evaluate(() => { window.__before = true; }); // the page before the reload answers too until the new one is in: never taken for it
  await page.send("Page.navigate", { url: page.url });
  await expect.poll(() => page.evaluate(() => { const b = document.querySelector("nina-card")?.shadowRoot?.querySelector('button[data-p="mic"]'); return !window.__before && !!b && !b.disabled; }).catch(() => false),
    { timeout: 20_000, message: "her screen connected again" }).toBe(true);
  try {
    for (let s = 0; s < 20; s++) { // the bug: asleep 3-15 s after her start
      const st = await stage();
      if (st.alone) expect(st).toEqual({ alone: true, what: "videos", playing: false, autoplay: "0" });
      else expect(st.playing, "beside her pages: kept for later, not played").not.toBe(true);
      await new Promise((r) => setTimeout(r, 1000));
    }
    expect(adb("logcat", "-d", "-s", "fsttm:I", "*:S").split("\n").filter((l) => /sound: another app plays/.test(l)), "no other program heard").toEqual([]);
    expect((await state()).status?.awake, "she stays awake").toBe(true);
  } finally {
    await page.evaluate(() => { const c = document.querySelector("nina-card"); if (c.stg) c.stageEnd(); });
    await page.evaluate(() => fetch("/api/screen", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guests: {}, openGuest: null, stg: null }) }));
  }
});
