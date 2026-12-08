// Her status line under her name, for each state of hers (fsttm-live's status: awake, hearing, replying, speaking, mind,
// ears). The user, 2026-12-08: asleep is just "asleep"; the Google wording only when her name is listened for there.
import { test, expect } from "./nina.mjs";

const asleep = { awake: false, mind: false, hearing: false, replying: false, speaking: false, ears: "local" };
const cases = [
  ["asleep", asleep],
  ["asleep · listening for her name through Google", { ...asleep, ears: "cloud" }],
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
    panel.status(s);
    await expect(line, JSON.stringify(s)).toHaveText(text);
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
