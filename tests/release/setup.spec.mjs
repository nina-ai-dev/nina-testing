// R4: her first-run setup, from no key to done, through her setup card (RELEASE-TEST-PLAN.md R4). A Nina with no key
// (office.sh NOKEY=1 FAKEWEB=1: her key check asks fakeweb's invented Gemini, whose one key is fakeweb's InventedKey)
// sends her screen to her setup's page. There each step is shown and driven by the card's own controls:
// her saying each step switched off (the page would speak it), Open the page (offered, never followed: the test's
// windows open nothing), a wrong key refused (CONTROL: not kept), Close, Add, the invented key kept, Check, Next: her
// setup done, she starts again with her key, and her screen is her home; Check all again. Back is not on a first step
// (Gemini's is its only one: Back is a multi-step integration's, Google's, which needs a real account). Then Remove (asked twice): she starts again in her setup, the key step back (CONTROL: forget brings it back),
// and this Nina is a first run again for the next run. Nothing reaches Google: the key check is fakeweb's.
import fs from "node:fs";
import { test, expect, open, PANEL, DIR, state, doAction, endsSoon } from "./release.mjs";

const INVENTED = process.env.FAKEWEB_GEMINI_KEY || "invented-gemini-key-for-a-harness"; // fakeweb's InventedKey
const QUIET_RESTART = (() => { const h = new Date().getHours(); return h >= 3 && h < 8; })();
const setup = async () => (await state()).facts?.settings?.setup || {};
const gemini = async () => ((await setup()).integrations || []).find((i) => i.id === "gemini") || {};
// her panel back after she ended: her setup's view answers again
async function back(ms = 120_000) {
  await expect.poll(async () => { try { return !(await setup()).restarting && !!(await setup()).integrations; } catch { return false; } },
    { message: "her panel back", timeout: ms, intervals: [2000] }).toBe(true);
}

test("R4: her first run, from no key to her home, and Remove brings the step back", async ({ page }) => {
  test.setTimeout(360_000);
  test.skip(QUIET_RESTART, "her setup restarts her: none from 03:00 to 08:00 (this machine's clock)");
  const s0 = await setup();
  test.skip(!s0.only, "this Nina has her key: R4 runs on one with none (office.sh NOKEY=1 FAKEWEB=1)");
  // the pages she offers are recorded, never opened (a real page of Google's would load in a new window)
  await page.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  const sent = [];
  await page.route(`${PANEL}/api/do`, (route) => { sent.push(JSON.parse(route.request().postData() || "{}").action); return route.continue(); });
  const keyFile = DIR ? `${DIR}/.config/fsttm/gemini.key` : "";

  // her screen sends her first run to her setup's page, the key step open
  await page.goto(PANEL + "/nina/shell.html?parallax=0");
  await expect(page, "her screen sends her setup mode to its page").toHaveURL(/\/nina\/setup\.html/);
  const card = page.locator("nina-setup-card");
  await expect(card.locator(".gt"), "the step's integration").toHaveText("Gemini key");
  await expect(card.locator(".stt"), "the step shown").toHaveText("A Gemini API key");
  await expect(card.locator(".in.secret .key"), "a key asked, as a secret").toBeVisible();
  // her saying each step: off for the run (the page speaks it with the browser's voice), as before at the end
  const narrate = card.locator(".narrate");
  if (s0.narrate) {
    await narrate.click();
    await expect.poll(async () => (await setup()).narrate, "her saying each step off").toBe(false);
  }
  await card.locator(".open").click();
  await expect.poll(() => page.evaluate(() => window.__opened), "Open the page: AI Studio's offered").toEqual([expect.stringContaining("aistudio.google.com")]);

  // CONTROL: a wrong key is refused in Google's words, and nothing is kept
  await card.locator(".key").fill("not-the-invented-key");
  await card.locator(".give").click();
  await expect(card.locator(".res"), "a wrong key refused").toContainText("Gemini refused the key");
  if (keyFile) expect(fs.existsSync(keyFile), "CONTROL: a refused key is not kept").toBe(false);
  // no Back on a first step; Close: no step open; Add: the step again
  await expect(card.locator(".back"), "no Back on the first step").toBeHidden();
  await card.locator(".close").click();
  await expect.poll(async () => !!(await setup()).active, "Close: no step open").toBe(false);
  const row = card.locator(".ints .item").filter({ hasText: "Gemini key" });
  await row.getByRole("button", { name: "Add" }).click();
  await expect.poll(async () => (await setup()).active?.integration, "Add: the step open again").toBe("gemini");
  await expect(card.locator(".stt")).toHaveText("A Gemini API key");

  // the key: checked and kept; Next: her setup done, she starts again with it
  await card.locator(".key").fill(INVENTED);
  await card.locator(".give").click();
  await expect(card.locator(".res"), "the key works").toContainText("the new Gemini key works");
  await card.locator(".check").click();
  await expect(card.locator(".res"), "Check: it works").toContainText("works");
  if (keyFile) expect((fs.statSync(keyFile).mode & 0o777).toString(8), "her key kept, hers alone").toBe("600");
  const down = endsSoon(90_000);
  await new Promise((r) => setTimeout(r, 500));
  await card.locator(".next").click();
  expect(await down, "she did not start again with her key").toBe(true);
  await back();
  expect((await setup()).only, "her setup mode over").toBe(false);
  expect((await gemini()).status?.ok, "her key works at her start").toBe(true);
  // her screen is her home now: a fresh tab is not sent to her setup
  await page.evaluate(() => sessionStorage.clear());
  await open(page);
  await expect(page, "her home, not her setup").toHaveURL(/\/nina\/shell\.html/);

  // Remove (asked twice): she starts again in her setup, the key step back (CONTROL: forget brings it back)
  await page.goto(PANEL + "/nina/setup.html");
  await page.locator("nina-setup-card .refresh").click();
  await expect.poll(() => sent.includes("setup_status"), "Check all again sent").toBe(true);
  await expect(page.locator("nina-setup-card .ints .item").filter({ hasText: "Gemini key" }).locator(".pill"), "Check all again: it works").toHaveText("works");
  await page.waitForTimeout(3000); // its checks' events redraw the list (a new Remove, its "sure?" lost): settled first
  const rm = page.locator("nina-setup-card .ints .item").filter({ hasText: "Gemini key" }).getByRole("button", { name: /^Remove/ });
  await rm.click();
  await expect(rm, "asked first").toHaveText("Remove: sure?");
  const down2 = endsSoon(90_000);
  await new Promise((r) => setTimeout(r, 500));
  await rm.click();
  expect(await down2, "she did not start again after Remove").toBe(true);
  await back();
  expect((await setup()).only, "her setup mode again").toBe(true);
  expect((await gemini()).status?.ok, "no key").toBe(false);
  if (keyFile) expect(fs.existsSync(keyFile), "her key taken away (kept as .prev)").toBe(false);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(PANEL + "/nina/shell.html?parallax=0");
  await expect(page, "her screen sends her to her setup again").toHaveURL(/\/nina\/setup\.html/);
  await expect(page.locator("nina-setup-card .stt"), "the key step back").toHaveText("A Gemini API key");

  expect(sent, "the card's actions").toEqual(expect.arrayContaining(
    ["setup_value", "setup_close", "setup_add", "setup_check", "setup_next", "setup_status", "setup_forget", ...(s0.narrate ? ["setup_narrate"] : [])]));
  test.info().annotations.push({ type: "setup", description: [...new Set(sent)].join(", ") });
  if (s0.narrate) await doAction("setup_narrate", "on");
});
