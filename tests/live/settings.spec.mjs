// A running Nina's settings, as nina-controller's cases of 2026-12-09 ask (npm run test:live; NINA_PANEL for another's).
// Nothing she keeps is changed: her plugin's Test changes nothing, her thinking is saved as it already is, xhigh refused.
import { test, expect, state, doAction } from "./live.mjs";

const settings = async () => (await state()).facts?.settings || {};

// case 1: Home Assistant's plugin (0.5.1, nina-live >= 603e900): its Test reads the registries over its websocket
// (text frames: no "closed by the server (1000)")
test("Home Assistant's Test reads its registries", async () => {
  const s = await settings();
  const ha = (s.market?.installed || []).find((p) => p.name === "home-assistant");
  test.skip(!ha, "the home-assistant plugin is not installed here");
  const r = await doAction("plugin_test", "home-assistant");
  expect(r.error, "her answer").toBeFalsy();
  const said = (await settings()).market?.last || "";
  expect(said).not.toMatch(/closed by the server|registries could not be read/);
  expect(said).toMatch(/^"?connected to Home Assistant \d{4}\.\d+/);
});

// case 2: her models: the one in use is one of her chain, the first unless it rests; her thinking one of low, medium,
// high, saved as it is; xhigh refused and nothing changed
test("her models: in use, her thinking saved, xhigh refused", async () => {
  const tm = (await settings()).task_models;
  test.skip(!tm, "no task runner in her config");
  const first = tm.active?.[0];
  expect(tm.active, "her chain").toContain(tm.now);
  const resting = (id) => tm.health?.[id]?.until && new Date(tm.health[id].until) > new Date();
  if (!resting(first)) expect(tm.now, "the first of her chain, not resting").toBe(first);
  expect(["low", "medium", "high"]).toContain(tm.thinking);
  const bad = await doAction("task_thinking", "xhigh");
  expect(bad.error).toMatch(/one of low, medium, high/);
  expect((await settings()).task_models.thinking, "unchanged by a refusal").toBe(tm.thinking);
  const ok = await doAction("task_thinking", tm.thinking);
  expect(ok.error, "saved as it is").toBeFalsy();
  expect((await settings()).task_models.thinking).toBe(tm.thinking);
});
