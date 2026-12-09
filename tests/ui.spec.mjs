// Her page owns the look (nina-ui.js): every card wears her one sheet, adopted first; the catalog of elements is drawn.
// NOT_YET lists the cards still on their own style: each step of the refactor moves cards off it (the list only
// shrinks: a card leaving it is a test to update here, a card added to it is a regression).
import { test, expect } from "./nina.mjs";

const NOT_YET = new Set([
  "nina-home-control-card", // the Home Assistant plugin's: its own CSS, not on her frame
]);
// the cards not in her frame (Nina.Base: .head, then .content) yet: the same rule, a list that only shrinks
const NOT_FRAMED = new Set([
  "nina-weather-card", // the forecast graph: content in other cards' frames, not a card of its own
  "nina-home-control-card", "nina-photos-card", "nina-video-card", "nina-media-card", "nina-stage-card",
]);

const PAGES = ["home", "communication", "music", "agenda", "weather", "surprises", "settings"];

test("every card on her pages wears her sheet, first", async ({ page, nina }) => {
  const seen = {};
  for (const path of PAGES) {
    await nina.side(path);
    await expect(page.locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
    await page.waitForFunction(() => !!window.Nina?.ui);
    const cards = await page.evaluate((p) => {
      const out = [], walk = (root) => root.querySelectorAll("*").forEach((e) => {
        if (e.tagName.startsWith("NINA-") && e.shadowRoot) {
          out.push({ tag: e.localName, first: e.shadowRoot.adoptedStyleSheets[0] === window.Nina.ui.sheet,
            styles: e.shadowRoot.querySelectorAll("style").length });
          walk(e.shadowRoot);
        }
      });
      walk(document.querySelector(`section.page[data-path="${p}"]`));
      return out;
    }, path);
    for (const c of cards) (seen[c.tag] ||= []).push(c);
  }
  const off = Object.entries(seen).filter(([, cs]) => cs.some((c) => !c.first || c.styles)).map(([t]) => t).sort();
  const on = Object.keys(seen).filter((t) => !off.includes(t)).sort();
  test.info().annotations.push({ type: "on her sheet", description: on.join(", ") });
  expect(off.filter((t) => !NOT_YET.has(t)), "cards off her sheet (not in NOT_YET)").toEqual([]);
  expect([...NOT_YET].filter((t) => on.includes(t)), "cards on her sheet now: take them out of NOT_YET").toEqual([]);
  expect(on.length).toBeGreaterThan(10);
});

test("her catalog: each element drawn in her frame", async ({ page, panel }) => {
  await page.goto(panel.url + "/nina/catalog.html");
  const cards = page.locator("nina-catalog-card");
  const names = await page.evaluate(async () => (await import("/nina/nina-ui.js")).CATALOG.filter((x) => x.part !== "frame").map((x) => x.name));
  await expect(cards).toHaveCount(names.length);
  for (const n of names) await expect(page.locator(`nina-catalog-card[data-name="${n}"] .title`)).toHaveText(n);
});

test("her catalog's look", async ({ page, panel }) => {
  await page.clock.install({ time: new Date("2026-12-08T10:00:00+01:00") });
  await page.goto(panel.url + "/nina/catalog.html");
  await expect(page.locator("nina-catalog-card")).not.toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await page.clock.runFor(4000);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot("catalog.png", { fullPage: true });
});

// every card of her pages, every page, wide and narrow: the generic rules, card by card
const LAYOUTS = [{ width: 1280, height: 800 }, { width: 450, height: 800 }];
const cardsOn = (page, path) => page.evaluate((p) => {
  const out = [];
  const walk = (root) => root.querySelectorAll("*").forEach((e) => { if (e.tagName.startsWith("NINA-") && e.shadowRoot) { out.push(e); walk(e.shadowRoot); } });
  walk(document.querySelector(`section.page[data-path="${p}"]`));
  return out.map((e, i) => { e.dataset.t = i; return { i, tag: e.localName }; });
}, path);

for (const vp of LAYOUTS) test.describe(`${vp.width}×${vp.height}`, () => {
  test.use({ viewport: vp });

  test("a card whose slot limits its height keeps its head and scrolls its content, thin", async ({ page, nina }) => {
    const framed = new Set(), checked = [];
    for (const path of PAGES) {
      await nina.side(path);
      await expect(page.locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
      await page.waitForTimeout(400);
      for (const { i, tag } of await cardsOn(page, path)) {
        const r = await page.evaluate((i) => {
          const host = document.querySelector(`[data-t="${i}"]`) || [...document.querySelectorAll("*")].flatMap((e) => e.shadowRoot ? [...e.shadowRoot.querySelectorAll(`[data-t="${i}"]`)] : [])[0];
          const sr = host.shadowRoot, card = [...sr.children].find((e) => e.localName === "ha-card"), body = card && [...card.children].find((e) => e.classList.contains("body"));
          const head = body && [...body.children].find((e) => e.classList.contains("head")), content = body && [...body.children].find((e) => e.classList.contains("content"));
          if (!head || !content) return null;
          if (!host.getClientRects().length) return { hidden: true }; // not shown on this page (the sensors card without rooms)
          // its head never over what its content shows (beside it, at a small card's corner, or above it)
          const hb0 = head.getBoundingClientRect(), over = (r) => r.width > 0 && r.height > 0 && r.left < hb0.right - 1 && r.right > hb0.left + 1 && r.top < hb0.bottom - 1 && r.bottom > hb0.top + 1;
          const apart = ![...content.querySelectorAll("*")].some((e) => !e.closest("svg *") && getComputedStyle(e).opacity !== "0" && over(e.getBoundingClientRect())); // an svg: its own box (it clips its shapes)
          // long content in a short slot
          const filler = document.createElement("div"); filler.className = "note"; filler.style.height = "600px"; filler.textContent = "…";
          content.appendChild(filler);
          const filled = host.hasAttribute("data-fill"); host.removeAttribute("data-fill"); // a card its page fills: as in any slot here (its page: pages.spec)
          host.style.setProperty("--card-max-height", "160px");
          const cs = getComputedStyle(content), hb = head.getBoundingClientRect(), cb = content.getBoundingClientRect();
          const out = { scrolls: content.scrollHeight > content.clientHeight, overflow: cs.overflowY, thin: cs.scrollbarWidth,
            headShown: hb.height > 0, apart, fits: Math.round(cb.bottom - hb.top) <= 160 + 1 };
          content.scrollTop = 200; out.scrolled = content.scrollTop > 0;
          filler.remove(); host.style.removeProperty("--card-max-height"); if (filled) host.setAttribute("data-fill", "");
          return out;
        }, i);
        if (!r) continue;
        framed.add(tag);
        if (r.hidden) continue;
        checked.push(tag);
        expect(r, `${path}: ${tag}`).toEqual({ scrolls: true, overflow: "auto", thin: "thin", headShown: true, apart: true, fits: true, scrolled: true });
      }
    }
    test.info().annotations.push({ type: "framed", description: [...framed].sort().join(", ") });
    expect(checked.length).toBeGreaterThan(10);
    const all = new Set(); for (const path of PAGES) { await nina.side(path); await page.waitForTimeout(300); (await cardsOn(page, path)).forEach((c) => all.add(c.tag)); }
    const unframed = [...all].filter((t) => !framed.has(t) && !NOT_FRAMED.has(t));
    expect(unframed, "cards not in her frame (not in NOT_FRAMED)").toEqual([]);
    expect([...NOT_FRAMED].filter((t) => framed.has(t)), "cards in her frame now: take them out of NOT_FRAMED").toEqual([]);
  });

  test("no card cuts its content: what does not fit scrolls", async ({ page, nina }) => {
    const cut = [];
    for (const path of PAGES) {
      await nina.side(path);
      await expect(page.locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
      await page.waitForTimeout(600);
      cut.push(...await page.evaluate((p) => {
        const out = [], roots = [];
        const walk = (root) => root.querySelectorAll("*").forEach((e) => { if (e.shadowRoot) { roots.push([e.localName, e.shadowRoot]); walk(e.shadowRoot); } });
        walk(document.querySelector(`section.page[data-path="${p}"]`));
        for (const [, r] of roots) r.querySelectorAll(".bg, .gimgs").forEach((b) => (b.style.display = "none")); // her scenes: background, not content
        for (const [tag, r] of roots) r.querySelectorAll("*").forEach((el) => {
          const cs = getComputedStyle(el);
          if (/hidden|clip/.test(cs.overflowY) && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2 && cs.textOverflow !== "ellipsis")
            out.push(`${p}: ${tag} ${el.localName}.${[...el.classList].join(".")} ${el.scrollHeight}>${el.clientHeight}`);
        });
        for (const [, r] of roots) r.querySelectorAll(".bg, .gimgs").forEach((b) => (b.style.display = ""));
        return out;
      }, path));
    }
    expect(cut).toEqual([]);
  });
});

// her frame's parts are hers: no card's own rule reaches them (the controller, 2026-12-09: a card's ".on" matched the
// scene's frames, then class "on", and its section never showed); every card, every page
test("no card's own style reaches her frame's parts", async ({ page, nina }) => {
  const hits = [];
  for (const path of PAGES) {
    await nina.side(path);
    await expect(page.locator(`section.page[data-path="${path}"]`)).toHaveClass(/\bon\b/);
    if (path === "home") await page.evaluate(() => { // a canary: a card with a state named as a card would ("on")
      class Canary extends window.Nina.Base {
        get css() { return ".on { outline: 2px solid red; }"; }
        setConfig(c) { this.c = c || {}; if (this.root) return; this.frame("weather", 2, "mdi:shape", "canary", "").innerHTML = `<div class="on">a state</div>`; }
      }
      if (!customElements.get("nina-canary-card")) customElements.define("nina-canary-card", Canary);
      const el = document.createElement("nina-canary-card"); el.setConfig({});
      document.querySelector('section.page[data-path="home"]').append(el);
    });
    await page.waitForTimeout(600);
    hits.push(...await page.evaluate((p) => {
      const out = [], hosts = [];
      const walk = (root) => root.querySelectorAll("*").forEach((e) => { if (e.tagName.startsWith("NINA-") && e.shadowRoot) { hosts.push(e); walk(e.shadowRoot); } });
      walk(document.querySelector(`section.page[data-path="${p}"]`));
      for (const h of hosts) {
        const sr = h.shadowRoot, card = [...sr.children].find((e) => e.localName === "ha-card");
        const bg = card && [...card.children].find((e) => e.classList.contains("bg"));
        if (!bg) continue;
        const parts = [bg, ...bg.querySelectorAll("*")];
        const own = sr.adoptedStyleSheets.slice(1); // after her sheet: the card's own
        const rules = (list) => [...list].flatMap((r) => r.cssRules && !r.selectorText ? rules(r.cssRules) : [r]);
        for (const s of own) for (const r of rules(s.cssRules)) {
          if (!r.selectorText) continue;
          for (const sel of r.selectorText.split(",")) {
            let m = false; try { m = parts.some((e) => e.matches(sel.trim())); } catch { /* a pseudo-element */ }
            if (m && !/(^|\s|>)\.bg\b/.test(sel)) out.push(`${p}: ${h.localName} ${sel.trim()}`); // a card may style its scene layer on purpose (.bg …): named, not by chance
          }
        }
      }
      return out;
    }, path));
  }
  expect([...new Set(hits)]).toEqual([]);
});
