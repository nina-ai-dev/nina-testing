// A plugin's card as data (nina-live docs/design/qt-view.md step 5): the host plugin's settings card is no code of its
// own (nina-host-plugin web/cards.json names her nina-plugin-card); its card comes as a plugin event "ui_card" (the
// plugin's plugin/testdata/card.golden.json), drawn with her catalog's elements; a tap calls the plugin with the
// card's values; a value being typed is kept through a redraw; the pairing's code comes in its own event, not the card.
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./nina.mjs";
import { pluginWeb, repoOf } from "../fake/paths.mjs";

const web = pluginWeb("host");
const golden = web && path.join(web, "..", "plugin", "testdata", "card.golden.json");
const absent = !web || !fs.existsSync(golden || "")
  ? `the host plugin's card as data is not here (no ../${repoOf("host")}/plugin/testdata/card.golden.json; NINA_PLUGINS_WEB)` : "";

function withHost(panel) {
  const cards = JSON.parse(fs.readFileSync(path.join(web, "cards.json"), "utf8"));
  const pl = panel.state.facts.settings.plugins;
  pl.splice(pl.findIndex((p) => p.name === "host"), 1, { name: "host", title: cards.title, web: "/plugins/host/", cards });
}
const CARD = () => JSON.parse(fs.readFileSync(golden, "utf8"));
const cardEvent = (c) => ({ ev: "plugin", plugin: "host", event: "ui_card", ...c });
const calls = (panel) => panel.did("plugin_call").map((c) => JSON.parse(c.arg)).filter((a) => a.plugin === "host");

test.describe("a plugin's card as data", () => {
  test.skip(!!absent, absent);

  test("the host's card drawn from its data; Save sends the card's values; a list item's Remove its own", async ({ page, nina, panel }) => {
    withHost(panel);
    await nina.side("settings");
    const card = page.locator('section.page[data-path="settings"] nina-plugin-card');
    await expect(card).toHaveCount(1);
    await expect.poll(() => calls(panel).map((a) => a.path), { message: "it asks the plugin for its card" }).toContain("/ui/card");
    panel.emit(cardEvent(CARD()));
    await expect(card.locator(".title")).toHaveText("This machine");
    await expect(card.locator(".sub")).toContainText("72.5 °C (coretemp Package id 0)");
    await expect(card.locator('input[data-name="supervise"]')).toBeChecked();
    await expect(card.locator('input[data-name="limit"]')).toHaveValue("75");
    await expect(card.locator('select[data-name="zone"] option')).toHaveCount(4);
    await expect(card.locator(".item.chosen b")).toHaveText("coretemp Package id 0");
    await expect(card.locator("h4")).toHaveText(["Its sensors", "The owner's phone"]);
    await card.locator('input[data-name="limit"]').fill("70");
    await card.locator('select[data-name="zone"]').selectOption("acpitz");
    await card.locator("button", { hasText: "Save" }).click();
    await expect.poll(() => calls(panel).at(-1)).toEqual({ plugin: "host", path: "/ui/settings",
      body: { supervise: "true", limit: "70", stop: "85", every: "30", zone: "acpitz", name: "" } });
    await card.locator(".item", { hasText: "Ana's phone" }).locator("button", { hasText: "Remove" }).click();
    await expect.poll(() => calls(panel).at(-1)?.body?.name).toBe("Ana's phone");
    expect(calls(panel).at(-1).path).toBe("/ui/unpair");
  });

  test("a value being typed outlasts a reading's redraw; the code shows from its own event", async ({ page, nina, panel }) => {
    withHost(panel);
    await nina.side("settings");
    const card = page.locator('section.page[data-path="settings"] nina-plugin-card');
    await expect.poll(() => calls(panel).length).toBeGreaterThan(0);
    panel.emit(cardEvent(CARD()));
    await expect(card.locator('input[data-name="limit"]')).toHaveValue("75");
    await card.locator('input[data-name="limit"]').fill("71");
    const next = CARD(); next.sub = next.sub.replace("72.5", "73.0");
    panel.emit(cardEvent(next)); // a reading 30 s later
    await expect(card.locator(".sub")).toContainText("73.0 °C");
    await expect(card.locator('input[data-name="limit"]')).toHaveValue("71");
    // the code: hidden until its event, never from the card
    await expect(card.locator(".code")).toBeHidden();
    panel.emit({ ev: "plugin", plugin: "host", event: "host_pairing", text: "nina-pair:abc", qr: "data:image/png;base64,UVI=" });
    await expect(card.locator(".code .ctext")).toHaveText("nina-pair:abc");
    panel.emit(cardEvent(next)); // a redraw keeps it
    await expect(card.locator(".code .ctext")).toHaveText("nina-pair:abc");
    panel.emit({ ev: "plugin", plugin: "host", event: "host_pairing" });
    await expect(card.locator(".code")).toBeHidden();
  });
});
