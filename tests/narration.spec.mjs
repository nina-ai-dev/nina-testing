// narration.spec: her narration card's commands (what her tools were asked, and how it went), on her Home beside her.
// The user, 2026-12-14: "What I am doing and why … 13:59:05 TV: play": there is no TV, nothing played. Her voice had
// called home_media, a tool it was not given; its result said only {error: "no such tool"}, and the card showed the
// call as done. A command that failed says so, in either form of its result.
import { test, expect } from "./nina.mjs";

const commands = (nina) => nina.frame.locator("nina-narration-card").evaluate((c) =>
  [...c.shadowRoot.querySelectorAll("li.cmd")].map((li) => ({ cls: li.className, text: li.textContent.replace(/^\d\d:\d\d:\d\d/, "") })));

test("a tool call that failed is shown failed, never done", async ({ nina, panel }) => {
  await nina.open("landscape");
  await nina.sideReady();
  panel.emit({ ev: "tool", name: "home_media", args: { act: "request", intent: "PLAY" }, result: { error: "no such tool" } });
  panel.emit({ ev: "tool", name: "home_lights", args: { act: "request", intent: "OFF", room: "office" },
    result: { status: "error", text: "no such tool here: home_lights: nothing was done" } });
  panel.emit({ ev: "tool", name: "home_scenes", args: { act: "request", intent: "NIGHT" }, result: { status: "done", text: "The home is in night mode." } });
  await expect.poll(() => commands(nina).then((c) => c.length)).toBe(3);
  const all = await commands(nina), of = (w) => all.find((c) => c.text.startsWith(w)); // newest first
  const [tv, lights, scene] = [of("TV"), of("lights"), of("the home's scene")];
  expect(tv).toEqual({ cls: "cmd error", text: "TV: play (failed) · no such tool" });
  expect(lights).toEqual({ cls: "cmd error", text: "lights: off office (failed) · no such tool here: home_lights: nothing was done" });
  expect(scene).toEqual({ cls: "cmd done", text: "the home's scene: night · The home is in night mode." }); // CONTROL: one done is done
});
