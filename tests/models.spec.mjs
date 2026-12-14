// Her models card (nina-kiosk nina-cards.js nina-models-card) on the fake panel: nina-controller's case 2 (2026-12-09).
// What the card shows and asks; the refusals and the rests themselves are nina-live's (tasks/health_test.go,
// core/thinking_test.go) and the live project's (tests/live/settings.spec.mjs).
import { test, expect } from "./nina.mjs";

const MODELS = {
  active: ["google/gemini-4-hydrogen", "google/gemini-3.5-flash", "google/gemini-3.8-flash"],
  all: ["google/gemini-4-hydrogen", "google/gemini-3.5-flash", "google/gemini-3.8-flash", "ollama/gpt-oss:20b"],
  now: "google/gemini-3.5-flash", thinking: "medium",
  health: { "google/gemini-4-hydrogen": { until: null, why: "silent 20 s" } },
};

test.beforeEach(async ({ panel }) => {
  const until = new Date(Date.now() + 7 * 60_000 + 20_000).toISOString(); // its rest: about 7 min left
  panel.state.facts.settings.task_models = { ...MODELS, health: { "google/gemini-4-hydrogen": { until, why: "silent 20 s" } } };
});

const card = (page) => page.locator('section.page[data-path="settings"] nina-models-card');
const row = (page, name) => card(page).locator(".m", { hasText: name });

test("her models card: the one in use, the one resting and for how long, her thinking as kept", async ({ page, nina }) => {
  await nina.side("settings");
  await expect(row(page, "gemini-3.5-flash")).toContainText("in use");
  await expect(row(page, "gemini-4-hydrogen")).toContainText(/resting [78] min/);
  await expect(row(page, "gemini-4-hydrogen")).not.toContainText("in use");
  await expect(row(page, "gemini-3.8-flash")).not.toContainText(/in use|resting/);
  await expect(card(page).locator('input[name=t][value=medium]')).toBeChecked();
  await expect(card(page).locator('input[name=t]'), "low, medium, high: no xhigh to choose").toHaveCount(3);
});

test("her thinking saved at a tap (task_thinking), each of low, medium, high", async ({ page, nina }) => {
  await nina.side("settings");
  for (const t of ["high", "low", "medium"]) {
    await card(page).locator(`input[name=t][value=${t}]`).check();
    await expect(card(page).locator(".msg")).toHaveText("thinking: " + t);
  }
  expect(nina.panel.did("task_thinking").map((c) => c.arg)).toEqual(["high", "low", "medium"]);
  expect(nina.panel.did("task_models"), "the chain not saved by a thinking change").toEqual([]);
});

test("Refresh models asks her for the key's models (task_models_refresh), nothing saved", async ({ page, nina }) => {
  await nina.side("settings");
  await card(page).locator("button.refresh").click();
  await expect(card(page).locator(".msg")).toHaveText("models read: turn on the ones to try");
  expect(nina.panel.did("task_models_refresh")).toHaveLength(1);
  expect(nina.panel.did("task_models")).toEqual([]);
});
