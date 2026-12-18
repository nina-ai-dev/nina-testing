// Her People card (nina-live docs/design/card-gestures.md, step 2): the People button on her Communication card's head
// while some plugin provides contacts (her top bar has none since nina-kiosk 3f49a20, the user 2026-12-17); the card asks her host (contacts_find, contacts_read) and draws what it answers: two entries of
// one name under that name, never merged; a touch on an address is a "nina-gesture" naming the entry by its id.
// Invented people only.
import { test, expect } from "./nina.mjs";

const ENTRIES = [
  { id: "g-00000000e1", provider: "google-services", class: "person", name: "Erin Cooper", mail: ["erin.cooper"], parts: ["mail"] },
  { id: "wa-000000e101", provider: "communication", class: "person", name: "Erin Cooper", number: "…1111", groups: ["Studio"], parts: ["whatsapp"] },
  { id: "wa-000000b201", provider: "communication", class: "person", name: "Bo Lind", number: "…2222", groups: ["Studio"], parts: ["whatsapp"] },
  { id: "wa-0000005701", provider: "communication", class: "group", name: "Studio", members: 2, parts: ["whatsapp"] },
];

const providing = (panel) => {
  for (const p of panel.state.facts.settings.plugins) if (p.name === "google-services" || p.name === "communication") p.provides = { ...p.provides, contacts: ["find", "read"] };
};

// where she opens People: her Communication page; CONTROL: no plugin provides contacts, no button
const people = async (page, nina) => {
  await nina.side("communication");
  await nina.connected();
  return page.locator("nina-chat-card button.people").first();
};

test("no People button on her top bar, even while a plugin provides contacts", async ({ nina, panel }) => {
  providing(panel);
  await nina.open();
  await nina.connected();
  await expect(nina.card.locator(".top")).toBeVisible();
  await expect(nina.card.locator("button.people")).toHaveCount(0);
});

test("no plugin provides contacts: no People button", async ({ page, nina }) => {
  await nina.side("communication");
  await nina.connected();
  await expect(page.locator("nina-chat-card")).toBeVisible();
  await expect(page.locator("button.people")).toHaveCount(0);
});

test("her People card: every book's entries, a name's two kept two, a touch names the entry by its id", async ({ page, nina, panel }) => {
  providing(panel);
  const btn = await people(page, nina);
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
  await expect(mail).toHaveText("✉ erin.cooper");
  await mail.click();
  await expect.poll(() => page.evaluate(() => window.__gestures)).toEqual([
    { card: "people", kind: "touch", item: { skill: "contacts", class: "person", id: "g-00000000e1", part: "mail" } },
  ]);
  await card.locator(".back").click();
  await expect(card.locator(".list")).toBeVisible();
});

test("her People card with no book answering", async ({ page, nina, panel }) => {
  providing(panel);
  await (await people(page, nina)).click();
  const card = page.locator("#nina-expand nina-people-card");
  await expect.poll(() => panel.did("contacts_find").length).toBeGreaterThan(0);
  panel.emit({ ev: "contacts", words: "", entries: [], unread: [], providers: [] });
  await expect(card.locator(".list .empty")).toContainText("No book yet");
});

// The user, 2026-12-14: on the tablet the card was filled from the whole Google book and "displays only domains, no
// names"; "if contacts from the calendar we display only favorites, and mark them like favorite contacts", "only mail
// part before at sign". With no words her host gives Google's favourites (starred in Google Contacts), each
// favourite: true: marked ★ by its name; a mail address shown only to its @, even one her host sent whole; an entry
// with no name named by that. CONTROL: a search's entry that is no favourite is not marked.
test("her People card: the person's favourites, marked, each mail shown only to its @ and a nameless entry named by it", async ({ page, nina, panel }) => {
  providing(panel);
  await (await people(page, nina)).click();
  const card = page.locator("#nina-expand nina-people-card");
  await expect.poll(() => panel.did("contacts_find").map((c) => c.arg)).toContainEqual(JSON.stringify({ words: "" }));
  panel.emit({ ev: "contacts", words: "", unread: [], providers: ["google-services"], entries: [
    { id: "g-00000000a1", provider: "google-services", class: "person", name: "Ana Example", mail: ["ana"], parts: ["mail"], favourite: true },
    { id: "g-00000000c1", provider: "google-services", class: "person", name: "", mail: ["kit.ora77b"], parts: ["mail"], favourite: true },
    { id: "g-00000000d1", provider: "google-services", class: "person", name: "", mail: ["dana.lee@example.org"], parts: ["mail"], favourite: true }, // an older host's, whole
  ] });
  const who = card.locator(".list .who");
  await expect(who).toHaveCount(3);
  await expect(who.locator("b")).toHaveText(["Ana Example★", "kit.ora77b★", "dana.lee★"]);
  await expect(who.locator("b .fav")).toHaveCount(3);
  await expect(who.nth(1).locator(".entry")).toContainText("✉ kit.ora77b");
  await expect(who.nth(2).locator(".entry")).toHaveText("Google✉ dana.lee");
  await expect(card.locator(".list")).not.toContainText("@");
  await expect(card.locator(".list")).not.toContainText("example.");

  await card.locator(".find").fill("erin");
  await expect.poll(() => panel.did("contacts_find").map((c) => c.arg)).toContainEqual(JSON.stringify({ words: "erin" }));
  panel.emit({ ev: "contacts", words: "erin", entries: ENTRIES.slice(0, 1), unread: [], providers: ["google-services"] });
  await expect(who).toHaveCount(1);
  await expect(who.locator("b")).toHaveText("Erin Cooper");
  await expect(who.locator(".fav")).toHaveCount(0); // CONTROL: no favourite, no mark

  await who.locator(".entry").click();
  await expect.poll(() => panel.did("contacts_read").map((c) => c.arg)).toContainEqual(JSON.stringify({ id: "g-00000000e1" }));
  panel.emit({ ev: "contact", entry: { id: "g-00000000e1", provider: "google-services", class: "person", name: "", mail: ["erin.cooper@example.net"], parts: ["mail"], favourite: true } });
  await expect(card.locator(".one-who b")).toHaveText("erin.cooper★");
  await expect(card.locator('.addr button[data-part="mail"]')).toHaveText("✉ erin.cooper");
});
