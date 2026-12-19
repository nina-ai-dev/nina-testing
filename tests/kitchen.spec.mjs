// The kitchen plugin's card (nina-kitchen-plugin web/kitchen-card.js; nina-narratives docs/design/KITCHEN.md section 6,
// s-e9fa3bef): on her Home page what runs low and how many are on the list; opened large, the shopping list too,
// ticked off and added to. Its state comes as the plugin's kitchen_state event (a change her voice made shows too);
// a tap is a plugin_call to its module's /ui/....
import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./nina.mjs";
import { pluginWeb, repoOf } from "../fake/paths.mjs";

const web = pluginWeb("kitchen");
const absent = !web || !fs.existsSync(path.join(web, "kitchen-card.js"))
  ? `the kitchen plugin's card is not here (no ../${repoOf("kitchen")}/web/kitchen-card.js; NINA_PLUGINS_WEB)` : "";

// the kitchen among her plugins, its cards.json as its folder has it (what her panel's plugins list carries)
function withKitchen(panel) {
  const cards = JSON.parse(fs.readFileSync(path.join(web, "cards.json"), "utf8"));
  panel.state.facts.settings.plugins.push({ name: "kitchen", title: cards.title, web: "/plugins/kitchen/", cards });
}
const state = (o) => ({ ev: "plugin", plugin: "kitchen", event: "kitchen_state", lists: "", stores: "fridge, freezer, cupboard", ...o });
const STATE = state({
  stock: { stock: [], short: [{ product: "milk", level: "low" }, { product: "eggs", level: "out" }], due: [] },
  list: { list: "own:shopping", items: [{ id: "1", name: "flour" }, { id: "2", name: "eggs" }, { id: "3", name: "lemons", checked: true }] },
});
const calls = (panel) => panel.did("plugin_call").map((c) => JSON.parse(c.arg)).filter((a) => a.plugin === "kitchen");

test.describe("the kitchen card", () => {
  test.skip(!!absent, absent);

  test("on her Home page: what runs low and how many are on the list, from its state", async ({ page, nina, panel }) => {
    withKitchen(panel);
    await nina.side("home");
    const card = page.locator('section.page[data-path="home"] nina-kitchen-card');
    await expect(card).toHaveCount(1);
    await expect.poll(() => calls(panel).map((a) => a.path), { message: "it asks its module for its state" }).toContain("/ui/state");
    panel.emit(STATE);
    await expect(card.locator(".sub")).toHaveText("running low: milk, eggs · 2 on the list");
    await expect(card.locator(".low .item")).toHaveCount(2);
    // eggs are on the list already: only milk offers "on the list"
    await expect(card.locator('.low .item[data-name="milk"] button.onlist')).toHaveCount(1);
    await expect(card.locator('.low .item[data-name="eggs"] button.onlist')).toHaveCount(0);
    await card.locator('.low .item[data-name="milk"] button.onlist').click();
    await expect.poll(() => calls(panel).at(-1)).toEqual({ plugin: "kitchen", path: "/ui/add", body: { name: "milk" } });
    // collapsed: no list and no typing
    await expect(card.locator(".shopping")).toBeHidden();
    await expect(card.locator(".add")).toBeHidden();
    // a change her voice made comes the same way
    panel.emit(state({ stock: { stock: [], short: [], due: [] }, list: { list: "own:shopping", items: [] } }));
    await expect(card.locator(".sub")).toHaveText("nothing running low · 0 on the list");
  });

  test("opened large: the list, ticked off as bought and added to by typing", async ({ page, nina, panel }) => {
    withKitchen(panel);
    await nina.side("home");
    const small = page.locator('section.page[data-path="home"] nina-kitchen-card');
    await expect(small).toHaveCount(1);
    panel.emit(STATE);
    await expect(small.locator(".sub")).toContainText("running low");
    await small.locator(".icon").click();
    const big = page.locator("#nina-expand nina-kitchen-card");
    await expect(big).toHaveCount(1);
    panel.emit(STATE);
    // the bought lemons are not on it
    await expect(big.locator(".shopping .item .what")).toHaveText(["flour", "eggs"]);
    await big.locator('.shopping .item[data-id="1"] button.tick').click();
    await expect.poll(() => calls(panel).at(-1)).toEqual({ plugin: "kitchen", path: "/ui/tick", body: { item: "1" } });
    await big.locator("input.name").fill("basil");
    await big.locator("input.name").press("Enter");
    await expect.poll(() => calls(panel).at(-1)).toEqual({ plugin: "kitchen", path: "/ui/add", body: { name: "basil" } });
    await expect(big.locator("input.name")).toHaveValue("");
  });

  test("CONTROL: a list kept in Mealie is not drawn as its own, and nothing can be added here", async ({ page, nina, panel }) => {
    withKitchen(panel);
    await nina.side("home");
    const small = page.locator('section.page[data-path="home"] nina-kitchen-card');
    await expect(small).toHaveCount(1);
    await small.locator(".icon").click();
    const big = page.locator("#nina-expand nina-kitchen-card");
    panel.emit(state({ stock: { stock: [], short: [{ product: "milk", level: "low" }], due: [] }, list: null, lists: "Mealie" }));
    await expect(big.locator(".shopping .note")).toHaveText("Your shopping list is in Mealie.");
    await expect(big.locator(".shopping .item")).toHaveCount(0);
    await expect(big.locator(".add")).toBeHidden();
    await expect(big.locator("button.onlist")).toHaveCount(0);
    await expect(big.locator(".sub")).toHaveText("running low: milk · the list is in Mealie");
  });

  test("without the kitchen plugin, no kitchen card", async ({ page, nina }) => {
    await nina.side("home");
    await expect(page.locator('section.page[data-path="home"] nina-sensors-card, section.page[data-path="home"] > *').first()).toBeAttached();
    await expect(page.locator("nina-kitchen-card")).toHaveCount(0);
  });
});
