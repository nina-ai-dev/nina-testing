// inventory.mjs: what her screens show with a state, as a list (the top bar's buttons, her side page's tabs, each page's
// cards and whether each drew something). For looking around while writing tests, and for the refactor's notes.
//
//   node scripts/inventory.mjs                 against a fake panel with the fixture
//   node scripts/inventory.mjs http://…:8770   against a running Nina (read only: nothing is clicked)
import { chromium } from "@playwright/test";
import { startPanel } from "../fake/panel.mjs";

const live = process.argv[2];
const panel = live ? null : await startPanel();
const base = live || panel.url;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.route((u) => !u.href.startsWith(base), (r) => r.abort());
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(base + "/nina/shell.html?parallax=0");
await page.waitForTimeout(2500);
const card = await page.evaluate(() => {
  const c = document.querySelector("nina-card"), r = c?.shadowRoot;
  const vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== "none" && e.getClientRects().length > 0;
  return {
    state: r?.querySelector(".state")?.textContent,
    toggles: [...(r?.querySelectorAll(".toggles > *") || [])].map((b) => ({ key: b.dataset.p || b.className || b.textContent.trim(), shown: vis(b), title: b.title || b.textContent.trim() })),
  };
});
const side = page.frames().find((f) => f.url().includes("side.html"));
const pages = side ? await side.evaluate(() => {
  const vis = (e) => !!e && getComputedStyle(e).display !== "none";
  return {
    tabs: [...document.querySelectorAll("nav button")].map((b) => b.dataset.path || "(" + b.title + ")"),
    pages: Object.fromEntries([...document.querySelectorAll("section.page")].map((s) => [s.dataset.path,
      [...s.children].map((c) => {
        const tag = c.tagName.toLowerCase(), r = c.shadowRoot;
        const inner = tag === "div" ? [...c.children].map((x) => x.tagName.toLowerCase()).join("+") : "";
        return tag + (inner ? `[${inner}]` : "") + (r ? (r.childElementCount ? "" : " (empty)") : customElements.get(tag) ? "" : " (undefined)") + (vis(c) ? "" : " (hidden)");
      })])),
  };
}) : null;
console.log(JSON.stringify({ card, side: pages, errors }, null, 1));
await browser.close();
await panel?.close();
