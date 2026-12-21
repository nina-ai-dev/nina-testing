// Her side page (side.html): its tabs, its pages, and each page's cards drawn, her own and her plugins'.
import { test, expect } from "./nina.mjs";
import { pluginWeb, repoOf } from "../fake/paths.mjs";

const TABS = ["home", "communication", "music", "agenda", "weather", null /* Home Assistant's */, "surprises", "settings"];

test("her tabs, each opening its page", async ({ nina }) => {
  await nina.open();
  const nav = nina.frame.locator("nav button");
  await expect(nav).toHaveCount(TABS.length);
  for (const [i, path] of TABS.entries()) {
    if (!path) { await expect(nav.nth(i)).toHaveAttribute("title", /^Home Assistant/); continue; }
    await expect(nav.nth(i)).toHaveAttribute("data-path", path);
    await nav.nth(i).click();
    await expect(nina.frame.locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
    await expect(nav.nth(i)).toHaveClass(/\bon\b/);
  }
});

// every card on every page is a defined element and drew something (a plugin's module that failed to load leaves its
// tag undefined: an empty box)
for (const path of TABS.filter(Boolean)) {
  test(`the ${path} page's cards are all drawn`, async ({ page, nina }) => {
    await nina.side(path);
    await expect(page.locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
    await expect.poll(() => page.evaluate((p) => [...document.querySelectorAll(`section.page[data-path="${p}"] *`)]
      .filter((e) => e.tagName.includes("-") && e.tagName.startsWith("NINA-"))
      .filter((e) => !customElements.get(e.tagName.toLowerCase()) || !e.shadowRoot?.childElementCount)
      .map((e) => e.tagName.toLowerCase()), path), { message: "cards not defined or not drawn" }).toEqual([]);
  });
}

const PLUGIN_SETTINGS = { "home-assistant": "nina-home-control-card", host: "nina-plugin-card", prana: "nina-prana-card",
  tuya: "nina-tuya-card", communication: "nina-whatsapp-card" };

// a plugin's card is drawn from its own web folder (its checkout beside this one, else this machine's installed copy:
// fake/paths.mjs pluginWeb); without the folder its card cannot be drawn here, and its check skips, saying why
const absent = (plugin) => !pluginWeb(plugin) &&
  `the ${plugin} plugin's web folder is not here (no ../${repoOf(plugin)} checkout, none installed; NINA_PLUGINS_WEB)`;

for (const [plugin, tag] of Object.entries(PLUGIN_SETTINGS)) {
  test(`the ${plugin} plugin's settings card is on her Settings, from its own module`, async ({ page, nina }) => {
    test.skip(!!absent(plugin), absent(plugin));
    await nina.side("settings");
    await expect(page.locator('section.page[data-path="settings"]').locator(tag)).toHaveCount(1);
  });
}

test("her plugins' settings cards come after her own, the backups last", async ({ page, nina }) => {
  test.skip(!!absent("host"), absent("host"));
  await nina.side("settings");
  const s = page.locator('section.page[data-path="settings"]');
  await expect(s.locator("nina-plugin-card")).toHaveCount(1); // the host's: its card as data
  const order = await s.evaluate((sec) => [...sec.children].map((c) => c.tagName.toLowerCase()));
  expect(order.at(-1)).toBe("nina-backups-card");
  expect(order.indexOf("nina-plugin-card")).toBeGreaterThan(order.indexOf("nina-settings-card"));
});

for (const [plugin, tag] of Object.entries(PLUGIN_SETTINGS)) {
  test(`without the ${plugin} plugin, no ${tag}`, async ({ page, nina, panel }) => {
    const st = panel.state.facts.settings;
    st.plugins = st.plugins.filter((p) => p.name !== plugin);
    await nina.side("settings");
    const s = page.locator('section.page[data-path="settings"]');
    await expect(s.locator("nina-backups-card")).toHaveCount(1);
    await expect(s.locator(tag)).toHaveCount(0);
  });
}

test("her plugins card has no Restart Nina, even with a change waiting (her plugins are modules she loads herself)", async ({ page, nina, panel }) => {
  panel.state.facts.settings.market.restart = true; // an older panel's word: a plugin waiting for her restart
  await nina.side("settings");
  const card = page.locator('section.page[data-path="settings"] nina-plugins-card');
  await expect(card.locator("button.refresh")).toBeVisible(); // the card drawn, its market taken
  await expect(card.getByRole("button", { name: /^Restart Nina$/ })).toHaveCount(0); // each plugin's own Restart stays
});

// the plugins by category (the user, 2026-12-12): branches closed at first, one opened stays open over her next settings
test("her plugins card is a tree of categories; a branch opened stays open when her settings come again", async ({ page, nina, panel }) => {
  const st = panel.state.facts.settings, cat = { "google-services": "services/google", communication: "services/messaging",
    "home-assistant": "management/devices", host: "management/machines", household: "skills/home", "office-worker": "skills/office" };
  for (const p of st.market.available) p.category = cat[p.name] || "";
  const G = (...n) => n.map((name) => ({ name, title: name[0].toUpperCase() + name.slice(1) })); // the marketplace's enumeration
  st.market.categories = [{ name: "skills", title: "Skills", groups: G("home", "office") }, { name: "services", title: "Services", groups: G("google", "messaging") },
    { name: "management", title: "Management", groups: G("devices", "machines") }];
  await nina.side("settings");
  const card = page.locator('section.page[data-path="settings"] nina-plugins-card'), services = card.locator('details[data-branch="services"]');
  await expect(services.locator("summary b")).toHaveText("Services");
  expect(await card.locator("details").evaluateAll((d) => d.map((x) => x.dataset.branch))).toEqual(["skills", "services", "management", ""]);
  await expect(services.getByText("google-services", { exact: true })).toBeHidden();
  await services.locator("summary").click();
  await expect(services.getByText("google-services", { exact: true })).toBeVisible();
  await expect(services.locator("h4")).toHaveText(["Google", "Messaging"]);
  st.market.last = "told again";
  panel.emit({ ev: "settings", ...st });
  await expect(card.locator(".msg")).toHaveText("told again");
  await expect(services).toHaveAttribute("open", "");
  await expect(card.locator('details[data-branch="skills"]')).not.toHaveAttribute("open", "");
});

test("without Home Assistant's plugin, no Home Assistant tab", async ({ nina, panel }) => {
  const st = panel.state.facts.settings;
  st.plugins = st.plugins.filter((p) => p.name !== "home-assistant");
  await nina.open();
  await expect(nina.frame.locator('nav button[data-path="settings"]')).toBeVisible();
  await expect(nina.frame.locator("nav button.ext")).toHaveCount(0);
});

test("without the communication plugin, no communication tab", async ({ nina, panel }) => {
  const st = panel.state.facts.settings;
  st.plugins = st.plugins.filter((p) => p.name !== "communication");
  await nina.open();
  await expect(nina.frame.locator('nav button[data-path="settings"]')).toBeVisible();
  await expect(nina.frame.locator('nav button[data-path="communication"]')).toHaveCount(0);
});

test("a plugin's tool brings its page up, and the page goes home after", async ({ page, nina, panel }) => {
  await page.clock.install();
  await nina.open();
  await nina.connected(); // her side page in its frame shares the shell's stream
  await nina.sideReady();
  panel.emit({ ev: "tool", name: "whatsapp_read", args: {} });
  await expect(nina.frame.locator('section.page[data-path="communication"]')).toHaveClass(/\bon\b/);
  await page.clock.runFor(95_000); // views.json return_after: 90 s
  await expect(nina.frame.locator('section.page[data-path="home"]')).toHaveClass(/\bon\b/);
});
