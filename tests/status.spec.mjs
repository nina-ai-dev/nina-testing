// Her status line under her name, for each state of hers (fsttm-live's status: awake, hearing, replying, speaking, mind,
// ears). The user, 2026-12-08: asleep is just "asleep". 2026-12-09: on the phone too: where her name is listened for
// through Google (no wake word of her own), a small cloud after it says so, its words its title (not a long line).
import { test, expect } from "./nina.mjs";

const exact = (t) => new RegExp(`^${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`); // the whole line, not a part of it
const asleep = { awake: false, mind: false, hearing: false, replying: false, speaking: false, ears: "local" };
const cases = [
  ["asleep", asleep],
  ["asleep", { ...asleep, ears: "cloud" }],
  ["asleep", { ...asleep, hearing: true }], // a voice asleep is only a voice: not "listening"
  ["here", { ...asleep, awake: true, mind: true }],
  ["listening", { ...asleep, awake: true, mind: true, hearing: true }],
  ["thinking", { ...asleep, awake: true, mind: true, replying: true }],
  ["speaking", { ...asleep, awake: true, mind: true, speaking: true }],
  ["speaking", { ...asleep, mind: true, speaking: true }], // a note of hers, told asleep
];

test("her status line follows her state", async ({ nina, panel }) => {
  await nina.open();
  await nina.connected();
  const line = nina.card.locator(".top .state");
  for (const [text, s] of cases) {
    // another state first, seen: a case with the line's text already shown would pass before its status arrived
    panel.status({ ...asleep, awake: true, mind: true, replying: true }); await expect(line).toHaveText(exact("thinking"));
    panel.status(s);
    await expect(line, JSON.stringify(s)).toHaveText(exact(text));
  }
});

test("her orb: grey asleep, lit awake", async ({ nina, panel }) => {
  await nina.open();
  await nina.connected();
  const orb = nina.card.locator(".top .orb");
  await expect(orb).toHaveClass(/\basleep\b/);
  panel.status({ awake: true, mind: true, speaking: true });
  await expect(orb).not.toHaveClass(/\basleep\b/);
  await expect(orb).toHaveClass(/\bspeaking\b/);
});

// a busy machine (the whole suite at once, 2026-12-14): her state answered late, after the stream had opened. The test
// sends her status only once her screens have their state (nina.connected): else the late answer put the older status
// back over it, and the cloud was never seen
test.describe("her state answered late", () => {
  const late = 400;
  test.use({ slowState: late });
  test("a status sent once her screens are connected stands", async ({ page, nina, panel }) => {
    await nina.open("remote&fps=20,8&lite&scale=0.7");
    await nina.connected();
    const line = nina.card.locator(".top .state");
    panel.status({ ...asleep, ears: "cloud" });
    await expect(line).toHaveClass(/\bcloud\b/);
    await page.waitForTimeout(2 * late); // any answer of her state still on its way has landed by now
    await expect(line, "still shown after her state's late answers").toHaveClass(/\bcloud\b/, { timeout: 0 });
  });
});

test("asleep through Google: one word and a cloud, on the phone's screen too", async ({ page, nina, panel }) => {
  await page.setViewportSize({ width: 387, height: 800 }); // the Pixel's
  await nina.open("remote&fps=20,8&lite&scale=0.7"); // as nina-live mobile/persona.go opens her on the phone
  await nina.connected();
  const line = nina.card.locator(".top .state");
  panel.status({ awake: false, mind: false, hearing: false, replying: false, speaking: false, ears: "cloud" });
  await expect(line).toHaveClass(/\bcloud\b/); // the status arrived
  await expect(line).toHaveText(exact("asleep"));
  await expect(line).toHaveAttribute("title", "listening for her name through Google");
  const r = await line.evaluate((e) => { const cs = getComputedStyle(e, "::after"); return { lines: Math.floor(e.getBoundingClientRect().height / (1.6 * parseFloat(getComputedStyle(e).fontSize))) + 1, mark: cs.content !== "none" && parseFloat(cs.width) > 0 }; });
  expect(r.mark, "its cloud drawn").toBe(true);
  expect(r.lines, "one line").toBeLessThanOrEqual(1);
  panel.status({ awake: false, mind: false, hearing: false, replying: false, speaking: false, ears: "local" });
  await expect(line).not.toHaveClass(/\bcloud\b/);
  await expect(line).toHaveText(exact("asleep"));
  await expect(line).not.toHaveAttribute("title", /./);
});
