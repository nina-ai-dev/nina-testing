// Her pages' scrolling, three kinds (the user, 2026-12-09):
//   home: many cards, collapsed: the page scrolls, no card does (none of its parts, however long);
//   one: a card opened as its page (music, agenda, weather, communication): the page does not scroll, the card fills
//        it, its head stays, its content scrolls inside (her thin scrollbar);
//   many: settings, surprises: the page scrolls, a card may scroll its own part.
// On every page her top bar stays where it is (the window never scrolls: her page does, under it); Home's clock and
// date scroll away with its cards (the user, 2026-12-09: a clock held in place was not natural).
// Exhaustive: every element of a page's cards that could scroll (overflow auto or scroll) is given more than it shows.
import { test, expect } from "./nina.mjs";

const KIND = { home: "home", music: "one", agenda: "one", weather: "one", communication: "one", surprises: "many", settings: "many" };
const LAYOUTS = [{ name: "landscape", width: 1280, height: 800 }, { name: "portrait", width: 450, height: 800 }];

// in the page: every element under the section, through shadow roots
const ALL = `(sec) => { const out = []; const walk = (r) => { for (const e of r.querySelectorAll("*")) { out.push(e); if (e.shadowRoot) walk(e.shadowRoot); } }; walk(sec); return out; }`;

// a page made long (2000 px more at its end), then scrolled to its end: the window never scrolls, the page (its section)
// does, its cards move; her top bar stays where it was; headStays: whether the given head (Home's clock) stayed too
const scrolled = (page, path, headSel) => page.evaluate(([p, hs]) => {
  const sec = document.querySelector(`section.page[data-path="${p}"]`), nav = document.querySelector("nav");
  const f = document.createElement("div"); f.style.height = "2000px"; sec.append(f);
  const head = hs ? sec.querySelector(hs) : null, card = [...sec.children].find((c) => !c.matches(hs || "x-none"));
  const at = () => ({ nav: nav.getBoundingClientRect().top, head: head ? head.getBoundingClientRect().top : 0, card: card.getBoundingClientRect().top });
  const a = at(); scrollTo(0, 99999); sec.scrollTop = 99999; const b = at();
  const out = { window: scrollY > 0, page: sec.scrollTop > 0, cardsMoved: b.card < a.card - 100, navStays: Math.abs(b.nav - a.nav) < 1, headStays: Math.abs(b.head - a.head) < 1 };
  f.remove(); sec.scrollTop = 0; scrollTo(0, 0); return out;
}, [path, headSel]);

const ready = async (page, nina, path) => {
  await nina.side(path);
  const sec = page.locator(`section.page[data-path="${path}"]`);
  await expect(sec).toHaveClass(/\bon\b/);
  await page.waitForLoadState("networkidle");
  return sec;
};

for (const L of LAYOUTS) {
  test.describe(`her pages' scrolling (${L.name})`, () => {
    test.use({ viewport: { width: L.width, height: L.height } });

    for (const [path, kind] of Object.entries(KIND)) {
      test(`the ${path} page is of the kind ${kind}`, async ({ page, nina }) => {
        const sec = await ready(page, nina, path);
        await expect(sec).toHaveAttribute("data-fit", kind);
        const fills = await page.evaluate((p) => [...document.querySelector(`section.page[data-path="${p}"]`).children].map((c) => c.hasAttribute("data-fill")), path);
        expect(fills).toEqual(kind === "one" ? [true] : fills.map(() => false)); // only a one-card page's card fills it
      });
    }

    test("Home: no card scrolls, however long its parts; the page does", async ({ page, nina }) => {
      await ready(page, nina, "home");
      const r = await page.evaluate(`(() => {
        const all = (${ALL})(document.querySelector('section.page[data-path="home"]'));
        const could = all.filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY));
        for (const e of could) { const f = document.createElement("div"); f.style.height = "1500px"; f.className = "filler"; e.append(f); }
        const scrolls = could.filter((e) => e.scrollHeight > e.clientHeight + 1)
          .map((e) => (e.getRootNode().host?.localName || "page") + " " + e.localName + "." + [...e.classList].join("."));
        return { could: could.length, scrolls };
      })()`);
      expect(r.could, "the parts that could scroll were found").toBeGreaterThan(0);
      expect(r.scrolls, "a part of a card on Home scrolls by itself").toEqual([]);
      const m = await scrolled(page, "home", ".clock");
      expect(m, "Home's clock and cards scroll under her top bar, which stays").toEqual({ window: false, page: true, cardsMoved: true, navStays: true, headStays: false });
    });

    for (const path of Object.keys(KIND).filter((p) => KIND[p] === "one")) {
      test(`${path}: the card fills the page, the page never scrolls, the card's content does`, async ({ page, nina }) => {
        await ready(page, nina, path);
        const measure = () => page.evaluate((p) => {
          const card = document.querySelector(`section.page[data-path="${p}"]`).firstElementChild;
          const R = card.getBoundingClientRect(), H = document.documentElement.clientHeight;
          const c = card.shadowRoot.querySelector(".content"), head = card.shadowRoot.querySelector(".head").getBoundingClientRect();
          const cs = getComputedStyle(c);
          const sec = card.parentElement;
          return { pageScrolls: document.documentElement.scrollHeight > H + 1 || sec.scrollHeight > sec.clientHeight + 1, bottom: Math.round(R.bottom), H, height: Math.round(R.height),
            headIn: head.top >= 0 && head.bottom <= H, contentScrolls: c.scrollHeight > c.clientHeight + 1,
            overflow: cs.overflowY, thin: cs.scrollbarWidth, bodyScrolls: document.body.scrollHeight > document.body.clientHeight + 1 };
        }, path);
        await expect.poll(async () => (await measure()).pageScrolls, { message: "the page scrolls" }).toBe(false);
        const before = await measure();
        expect(before.bottom, "the card reaches down to the page's bottom").toBeGreaterThan(before.H - 32);
        expect(before.bottom, "and not past it").toBeLessThanOrEqual(before.H);
        // a long content: the card keeps its height, its head in view, its content scrolls, the page still does not
        await page.evaluate((p) => { const c = document.querySelector(`section.page[data-path="${p}"]`).firstElementChild.shadowRoot.querySelector(".content");
          const f = document.createElement("div"); f.style.height = "2000px"; c.append(f); }, path);
        const after = await measure();
        expect(after).toMatchObject({ pageScrolls: false, headIn: true, contentScrolls: true, overflow: "auto", thin: "thin", height: before.height });
        // the window changing: the card follows it
        await page.setViewportSize({ width: L.width, height: L.height - 200 });
        await expect.poll(async () => { const m = await measure(); return [m.pageScrolls, m.bottom <= m.H, m.bottom > m.H - 32]; }).toEqual([false, true, true]);
      });
    }

    for (const path of Object.keys(KIND).filter((p) => KIND[p] === "many")) {
      test(`${path}: the page scrolls through its cards`, async ({ page, nina }) => {
        await ready(page, nina, path);
        await page.evaluate((p) => { const f = document.createElement("div"); f.style.height = "2000px";
          document.querySelector(`section.page[data-path="${p}"]`).append(f); }, path);
        const m = await scrolled(page, path);
        expect(m, "the page scrolls its cards under her top bar, which stays").toEqual({ window: false, page: true, cardsMoved: true, navStays: true, headStays: true });
      });
    }
  });
}
