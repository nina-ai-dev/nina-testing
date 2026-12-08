// nina.mjs: the tests' fixture. Each test gets its own fake panel (fake/panel.mjs) with the fixture state, and a page
// that may reach nothing but that panel: every other address (YouTube, Google, Home Assistant's :8123) is refused and
// listed in nina.outside. Errors thrown in her pages are collected; a test ends failing on any it did not expect.
import { test as base, expect } from "@playwright/test";
import { startPanel, fixture } from "../fake/panel.mjs";
import { micArgs } from "./audio.mjs";

export { expect };

export const test = base.extend({
  // the state the panel starts with: a test overrides it with test.use({ state: … }) or changes panel.state
  state: [fixture(), { option: true }],
  // a recording (audio/…) as the browser's microphone: the test gets a browser of its own (tests/audio.mjs: mic)
  micFile: [null, { option: true }],

  page: async ({ page, micFile, playwright, viewport, locale, timezoneId }, use) => {
    if (!micFile) return use(page);
    const browser = await playwright.chromium.launch({ args: micArgs(micFile) });
    const ctx = await browser.newContext({ viewport, locale, timezoneId, permissions: ["microphone"] });
    await use(await ctx.newPage());
    await browser.close();
  },

  panel: async ({ state }, use) => {
    const p = await startPanel({ state });
    if (!p.dirs.www) throw new Error("her screens' files not found: set NINA_WWW to acasa's ha-ui/www/nina");
    await use(p);
    await p.close();
  },

  nina: async ({ page, panel }, use, info) => {
    const outside = [], errors = [];
    await page.route((url) => !url.href.startsWith(panel.url), (r) => { outside.push(r.request().url()); return r.abort("blockedbyclient"); });
    page.on("pageerror", (e) => errors.push(`${e.name}: ${e.message}`));
    const n = {
      panel, outside, errors,
      url: (p) => panel.url + p,
      // her screen (shell.html) with her face's animation as CSS only (no WebGL: the same everywhere)
      open: async (q = "") => { await page.goto(panel.url + "/nina/shell.html?parallax=0" + (q ? "&" + q : "")); return n; },
      // her side page by itself (side.html), on a page (home, settings…)
      side: async (pg = "home", q = "") => { await page.goto(`${panel.url}/nina/side.html?page=${pg}${q ? "&" + q : ""}`); return n; },
      card: page.locator("nina-card"),
      // her side page in the shell's frame
      frame: page.frameLocator("#ha"),
      // waits for her side page in the shell's frame to be ready (its tabs built, her tools' pages known)
      sideReady: async () => {
        await expect.poll(async () => { const f = page.frames().find((x) => x.url().includes("/nina/side.html"));
          return !!f && f.evaluate(() => typeof window.ninaOpenFor === "function").catch(() => false); },
        { message: "her side page ready" }).toBe(true);
      },
      // waits for her events' stream to be open on the screens (n of them)
      connected: async (count = 1) => expect.poll(() => panel.screens, { message: "her screens connected to her events" }).toBeGreaterThanOrEqual(count),
    };
    await use(n);
    if (n.errors.length && !info.annotations.some((a) => a.type === "page-errors-expected"))
      throw new Error("errors in her pages:\n" + n.errors.join("\n"));
  },
});
