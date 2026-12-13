// Her People card (nina-live docs/design/card-gestures.md, step 2): her top bar's People button while some plugin
// provides contacts; the card asks her host (contacts_find, contacts_read) and draws what it answers: two entries of
// one name under that name, never merged; a touch on an address is a "nina-gesture" naming the entry by its id.
// Invented people only.
import { test, expect } from "./nina.mjs";

const ENTRIES = [
  { id: "g-00000000e1", provider: "google-services", class: "person", name: "Erin Cooper", mail: ["e…@example.net"], parts: ["mail"] },
  { id: "wa-000000e101", provider: "communication", class: "person", name: "Erin Cooper", number: "…1111", groups: ["Studio"], parts: ["whatsapp"] },
  { id: "wa-000000b201", provider: "communication", class: "person", name: "Bo Lind", number: "…2222", groups: ["Studio"], parts: ["whatsapp"] },
  { id: "wa-0000005701", provider: "communication", class: "group", name: "Studio", members: 2, parts: ["whatsapp"] },
];

const providing = (panel) => {
  for (const p of panel.state.facts.settings.plugins) if (p.name === "google-services" || p.name === "communication") p.provides = { ...p.provides, contacts: ["find", "read"] };
};

test("no plugin provides contacts: no People button", async ({ nina }) => {
  await nina.open();
  await nina.connected();
  await expect(nina.card.locator("button.people")).toBeHidden();
});

test("her People card: every book's entries, a name's two kept two, a touch names the entry by its id", async ({ page, nina, panel }) => {
  providing(panel);
  await nina.open();
  await nina.connected();
  const btn = nina.card.locator("button.people");
  await expect(btn).toBeVisible();
  await page.evaluate(() => { window.__gestures = []; document.addEventListener("nina-gesture", (e) => window.__gestures.push(e.detail)); });
  await btn.click();
  const card = page.locator("#nina-expand nina-people-card");
  await expect(card).toBeVisible();
  // her events as the page received them, after the card's own listener (registered before): a stale answer checked
  // once it has arrived, not before
  await page.evaluate(() => { window.__evs = 0; window.Nina.stream().addEventListener("ev", () => window.__evs++); });
  const arrived = async (e) => { const n = await page.evaluate(() => window.__evs); panel.emit(e); await expect.poll(() => page.evaluate(() => window.__evs)).toBeGreaterThan(n); };
  await expect.poll(() => panel.did("contacts_find").map((c) => c.arg)).toContainEqual(JSON.stringify({ words: "" }));
  panel.emit({ ev: "contacts", words: "", entries: ENTRIES, unread: [], providers: ["communication", "google-services"] });
  const who = card.locator(".list .who");
  await expect(who).toHaveCount(3); // Erin Cooper (two entries), Bo Lind, the group Studio
  await expect(who.nth(0).locator("b")).toHaveText("Erin Cooper");
  await expect(who.nth(0).locator(".entry")).toHaveCount(2);
  await expect(who.nth(0).locator(".entry").nth(0)).toContainText("Google");
  await expect(who.nth(0).locator(".entry").nth(1)).toContainText("WhatsApp");
  await expect(who.nth(0).locator(".entry").nth(1)).toContainText("…1111");
  await expect(card.locator(".hd")).toHaveText("Groups");

  await card.locator(".find").fill("erin");
  await expect.poll(() => panel.did("contacts_find").map((c) => c.arg)).toContainEqual(JSON.stringify({ words: "erin" }));
  await arrived({ ev: "contacts", words: "", entries: [], unread: [], providers: ["google-services"] }); // CONTROL: an older search's answer
  await expect(who).toHaveCount(3);
  panel.emit({ ev: "contacts", words: "erin", entries: ENTRIES.slice(0, 2), unread: ["google-services"], providers: ["communication", "google-services"] });
  await expect(who).toHaveCount(1);
  await expect(card.locator(".unread")).toHaveText("Not read now: Google.");

  await who.nth(0).locator(".entry").nth(0).click();
  await expect.poll(() => panel.did("contacts_read").map((c) => c.arg)).toContainEqual(JSON.stringify({ id: "g-00000000e1" }));
  await arrived({ ev: "contact", entry: ENTRIES[1] }); // CONTROL: another entry's answer is not this one's
  await expect(card.locator(".one")).toBeHidden();
  panel.emit({ ev: "contact", entry: ENTRIES[0] });
  await expect(card.locator(".one")).toBeVisible();
  const mail = card.locator('.addr button[data-part="mail"]');
  await expect(mail).toHaveText("✉ e…@example.net");
  await mail.click();
  await expect.poll(() => page.evaluate(() => window.__gestures)).toEqual([
    { card: "people", kind: "touch", item: { skill: "contacts", class: "person", id: "g-00000000e1", part: "mail" } },
  ]);
  await card.locator(".back").click();
  await expect(card.locator(".list")).toBeVisible();
});

test("her People card with no book answering", async ({ page, nina, panel }) => {
  providing(panel);
  await nina.open();
  await nina.connected();
  await nina.card.locator("button.people").click();
  const card = page.locator("#nina-expand nina-people-card");
  await expect.poll(() => panel.did("contacts_find").length).toBeGreaterThan(0);
  panel.emit({ ev: "contacts", words: "", entries: [], unread: [], providers: [] });
  await expect(card.locator(".list .empty")).toContainText("No book yet");
});
