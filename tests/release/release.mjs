// release.mjs: the release check's fixture (npm run release-check, scripts/release-check.sh): a throwaway Nina built
// from the release (nina-live scripts/harness/office.sh on this machine, her tasks on a local model; or a VM's
// install), driven through her own interface. Unlike live/, these tests change her (her settings, a turn, every
// action her screens send), so they run only against a Nina made for them: RELEASE_PANEL names her, and
// RELEASE_THROWAWAY=1 says she may be changed. The house's Nina (port 8770) is refused whatever is said.
import { test as base, expect } from "@playwright/test";

export { expect };
export const PANEL = (process.env.RELEASE_PANEL || "").replace(/\/$/, "");
export const THROWAWAY = process.env.RELEASE_THROWAWAY === "1" && PANEL !== "" && !/:8770$/.test(PANEL);
export const why = PANEL === "" ? "no RELEASE_PANEL: the release check's own Nina (npm run release-check)"
  : /:8770$/.test(PANEL) ? `${PANEL} is a house's Nina: the release check changes her` : "RELEASE_THROWAWAY=1 not given";

export const state = async () => (await fetch(PANEL + "/api/state")).json();
export const doAction = async (action, arg = "") =>
  (await fetch(PANEL + "/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, arg }) })).json();
export const settings = async () => (await state()).facts?.settings || {};

export const test = base.extend({
  page: async ({ page }, use) => {
    test.skip(!THROWAWAY, why);
    await page.route((u) => !u.href.startsWith(PANEL), (r) => r.abort("blockedbyclient"));
    const errors = [];
    page.on("pageerror", (e) => errors.push(`${e.name}: ${e.message}`));
    await use(page);
    if (errors.length) throw new Error("errors in her pages:\n" + errors.join("\n"));
  },
});

// her screen opened, her side page's frame and tabs (each tab's data-path)
export async function open(page) {
  await page.goto(PANEL + "/nina/shell.html?parallax=0");
  await expect(page.locator("nina-card .top .state")).toHaveText(/^(asleep|here|listening|thinking|speaking)/);
  const nav = page.frameLocator("#ha").locator("nav button[data-path]");
  await expect(nav.first()).toBeVisible();
  const side = () => page.frames().find((f) => f.url().includes("/nina/side.html"));
  await expect.poll(() => !!side()).toBe(true);
  return { nav, side, tabs: await nav.evaluateAll((bs) => bs.map((b) => b.dataset.path)) };
}
