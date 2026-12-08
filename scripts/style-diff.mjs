// Her pages' computed styles, element by element, between two copies of her www (a refactor's "no change of look"
// where the screenshots cannot see: a card the fixture draws small or empty, a part off the screen, a hover's colour).
//   node scripts/style-diff.mjs BEFORE_WWW AFTER_WWW [page ...]
// Pages: side.html paths (home, weather, settings, surprises, communication by default). Each copy is served by its own
// fake panel (fixtures/state.json); every element in every shadow root is listed by its path, and its computed style
// compared, property by property. Prints the differences; exits 1 when there are any.
import { chromium } from "@playwright/test";
import { startPanel } from "../fake/panel.mjs";
import { paths } from "../fake/paths.mjs";

const [before, after, ...pages] = process.argv.slice(2);
if (!before || !after) { console.error("usage: style-diff.mjs BEFORE_WWW AFTER_WWW [page ...]"); process.exit(2); }
const PAGES = pages.length ? pages : ["home", "weather", "settings", "surprises", "communication"];

async function styles(www, path) {
  const panel = await startPanel({ port: 0, dirs: { ...paths(), www } });
  const browser = await chromium.launch({ args: ["--mute-audio"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: "en-GB", timezoneId: "Europe/Berlin" });
    await page.clock.install({ time: new Date("2026-12-08T10:00:00+01:00") });
    await page.route((u) => !u.href.startsWith(panel.url), (r) => r.abort());
    await page.goto(`${panel.url}/nina/side.html?page=${path}`);
    await page.clock.runFor(4000);
    await page.waitForTimeout(300);
    return await page.evaluate(() => {
      const out = {};
      const walk = (root, prefix) => {
        const counts = {};
        for (const el of root.children) {
          const k = el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "");
          counts[k] = (counts[k] || 0) + 1;
          const id = `${prefix}/${k}[${counts[k]}]`;
          if (!["style", "script", "link"].includes(el.tagName.toLowerCase())) {
            const cs = getComputedStyle(el), o = {};
            for (const p of cs) if (!p.startsWith("transition") && !p.startsWith("animation")) o[p] = cs.getPropertyValue(p);
            out[id] = o;
          }
          if (el.shadowRoot) walk(el.shadowRoot, id + "#");
          walk(el, id);
        }
      };
      walk(document.body, "");
      return out;
    });
  } finally { await browser.close(); await panel.close(); }
}

let diffs = 0;
for (const p of PAGES) {
  const [a, b] = [await styles(before, p), await styles(after, p)];
  const lines = [];
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!a[id] || !b[id]) { lines.push(`  ${a[id] ? "-" : "+"} ${id}`); continue; }
    for (const prop of Object.keys(a[id])) if (a[id][prop] !== b[id][prop]) lines.push(`  ${id} ${prop}: ${a[id][prop]} -> ${b[id][prop]}`);
  }
  console.log(`${p}: ${Object.keys(b).length} elements, ${lines.length} differences`);
  lines.slice(0, 60).forEach((l) => console.log(l.length > 220 ? l.slice(0, 220) + "…" : l));
  if (lines.length > 60) console.log(`  … ${lines.length - 60} more`);
  diffs += lines.length;
}
process.exit(diffs ? 1 : 0);
