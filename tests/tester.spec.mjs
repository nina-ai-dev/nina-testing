// The local-model tester's eyes (tester/page.mjs) on her screens: it must see what a person sees, no more, no less.
// Each case has a CONTROL that shows the naive reading fails where the tester's succeeds.
import { test, expect } from "@playwright/test";
import { startPanel } from "../fake/panel.mjs";
import { LIB } from "../tester/page.mjs";

let panel;
test.beforeAll(async () => { panel = await startPanel(); });
test.afterAll(async () => { await panel.close(); });

const snap = async (page) => { await page.evaluate(LIB); return page.evaluate("__t.snap()"); };
const number = (screen, name) => Number(screen.match(new RegExp(`^\\[(\\d+)\\] \\S+ "${name}"$`, "m"))?.[1]);

test("the plugins list on her side page (an iframe, inside a card's shadow root) is read", async ({ page }) => {
  await page.goto(`${panel.url}/nina/shell.html`);
  await page.waitForTimeout(1500);
  const settings = number(await snap(page), "Settings");
  expect(settings).toBeGreaterThan(0); // the side page's tabs: a control inside the iframe
  await page.evaluate(`__t.click(${settings})`);
  await page.waitForTimeout(1000);
  const text = (await snap(page)).split("CONTROLS:")[0];
  expect(text).toContain("Plugins");
  expect(text).toContain("google-services");
  // CONTROL: the page's own innerText (no frames, no shadow roots) has none of it
  expect(await page.evaluate(() => document.body.innerText)).not.toContain("google-services");
});

test("what is folded in a closed <details> is not seen; its summary is", async ({ page }) => {
  await page.setContent(`<details><summary>Skills 2 of 5 in use</summary><button>kitchen</button><b>personality</b></details>
    <details open><summary>Services</summary><b>search</b></details>`);
  const s = await snap(page);
  expect(s).toContain("Skills 2 of 5 in use");
  expect(s).toContain("search");          // an open one's content is seen
  expect(s).not.toContain("personality"); // folded text
  expect(s).not.toContain('"kitchen"');   // folded control
  // CONTROL: the browser itself lays the folded content out (innerText of the closed details' children is there)
  expect(await page.evaluate(() => document.querySelector("details b").textContent)).toBe("personality");
});

test("a folded section's title is a control the tester can open, marked folded or open", async ({ page }) => {
  await page.setContent(`<details><summary>Skills 2 of 5 in use</summary><b>kitchen</b></details>`);
  const s = await snap(page);
  const n = Number(s.match(/^\[(\d+)\] section-folded "Skills 2 of 5 in use"$/m)?.[1]);
  expect(n).toBeGreaterThan(0);
  expect(s).not.toContain("kitchen");
  await page.evaluate(`__t.click(${n})`);
  const after = await snap(page);
  expect(after).toContain("kitchen");
  expect(after).toMatch(/section-open "Skills 2 of 5 in use"/);
});
