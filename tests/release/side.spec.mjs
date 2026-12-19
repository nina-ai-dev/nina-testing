// T9 (reports/BASELINE-2026-12-19-lifecycle.md): a tab tapped while her side page still loads. The phone's baseline,
// 2026-12-19: her pages threw "Cannot access 'crumb' before initialization": her tabs were made, then views.json and
// scenes.json were awaited, and a tab tapped meanwhile ran go() before what it reads was declared (nina-kiosk
// side.html). Here views.json is held back; any tab that shows meanwhile is tapped. FAIL on that error (or any
// uncaught one) in her pages. CONTROL: once views.json comes, her tabs bring their pages up.
import { test, expect, PANEL } from "./release.mjs";

test("T9: a tab tapped while her side page loads throws nothing, and her tabs work once it has", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && /before initialization|is not defined/.test(m.text())) errors.push(m.text()); });
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route("**/nina/views.json", async (route) => { await held; await route.continue(); });
  await page.goto(PANEL + "/nina/shell.html?parallax=0");
  const side = page.frameLocator("#ha");
  const nav = side.locator("nav button[data-path]");
  // while views.json is held: a tab that shows is tapped (her side page then made its tabs before what they run)
  let tapped = 0;
  for (const end = Date.now() + 8000; Date.now() < end; await page.waitForTimeout(250)) {
    if (await nav.count()) { await nav.last().click({ timeout: 2000 }).catch(() => {}); tapped++; if (tapped >= 3) break; }
  }
  test.info().annotations.push({ type: "while views.json was held", description: tapped ? `${tapped} tab taps` : "no tab yet (her tabs wait for it)" });
  release();
  await expect(nav.first(), "her tabs, once views.json has come").toBeVisible({ timeout: 30_000 });
  // CONTROL: a tab brings its page up
  const paths = await nav.evaluateAll((bs) => bs.map((b) => b.dataset.path));
  const to = paths.find((p) => p !== "home") || paths[0];
  await side.locator(`nav button[data-path="${to}"]`).click();
  await expect(side.locator(`section.page[data-path="${to}"]`), `the ${to} tab's page`).toHaveClass(/\bon\b/, { timeout: 10_000 });
  expect(errors, "uncaught errors in her pages").toEqual([]);
});
