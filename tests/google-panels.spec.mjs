// Her Google panels (nina-live docs/design/google-panels.md): Calendar, Tasks and Keep from her Agenda card's head;
// People and Mail from her Communication card's head. Each panel opened large, with one head (.head: .label, .title,
// a search, ↗ to the provider's own app in its own window, ×), one quick action (.quick), one list (.list > .item);
// every list read and every write made through her panel's actions (her host's), never Google from the page. A
// facility no plugin provides shows no button (CONTROL). Invented lists, tasks, notes and calendars only.
import { test, expect } from "./nina.mjs";

const arg = (c) => (typeof c.arg === "string" && c.arg ? JSON.parse(c.arg) : c.arg);
const args = (panel, action) => panel.did(action).map(arg);
const plugin = (panel, name) => panel.state.facts.settings.plugins.find((p) => p.name === name);
const unprovide = (panel, key) => { for (const p of panel.state.facts.settings.plugins) if (p.provides) delete p.provides[key]; };

// opened: the panel a button opens, large over her page
const opened = (page, tag) => page.locator(`#nina-expand ${tag}`);

// the one head every panel has; app: the provider's own app's address (↗), null where there is none (Keep)
async function oneHead(panel, app, { search = true } = {}) {
  await expect(panel.locator(".head .label")).toBeVisible();
  await expect(panel.locator(".head .title")).toBeVisible();
  if (search) await expect(panel.locator('input[type="search"]')).toBeVisible();
  if (app) {
    const open = panel.locator("a.open");
    await expect(open).toHaveAttribute("target", "_blank");
    await expect(open).toHaveAttribute("href", new RegExp("^https://" + app.replace(/\./g, "\\.")));
  } else await expect(panel.locator("a.open")).toHaveCount(0);
  await expect(panel.locator("button.close")).toBeVisible();
}

// Her calendar: her own code on every screen, drawn as Google's embed shows one (nina-kiosk aefe68e, nina-calendar.js;
// the user, 2026-12-18: "use the same design"); it reads the days a view shows (calendar_read {from, days}) and adds
// with calendar_add. None of Google's code: no frame (CONTROL).
test.describe("Calendar", () => {
  test("her calendar drawn by her own code: the week read, an event shown, the month read, an event added", async ({ page, nina, panel }) => {
    await nina.side("agenda");
    await nina.connected();
    await page.locator("button.calendar").first().click();
    const cal = opened(page, "nina-calendar-card");
    await oneHead(cal, "calendar.google.com", { search: false });
    await expect.poll(() => args(panel, "calendar_read").length).toBeGreaterThan(0);
    const week = args(panel, "calendar_read")[0];
    expect(week.days).toBe(7);
    panel.emit({ ev: "calendar", from: week.from, days: 7, calendar: "Invented office calendar",
      events: [{ date: week.from, time: "10:00", end: "11:00", title: "Invented standup", where: "Invented room" }] });
    await expect(cal.locator(".gc-ev", { hasText: "Invented standup" })).toHaveCount(1);
    await expect(cal.locator(".gc-name")).toHaveText("Invented office calendar");
    // CONTROL: an answer for another view's days, coming after, is not drawn over it
    panel.emit({ ev: "calendar", from: "2020-01-05", days: 7, calendar: "Invented office calendar",
      events: [{ date: "2020-01-06", time: "09:00", end: "10:00", title: "Not this week" }] });
    await page.waitForTimeout(300);
    await expect(cal.getByText("Not this week")).toHaveCount(0);
    await expect(cal.locator(".gc-ev", { hasText: "Invented standup" })).toHaveCount(1);
    await expect(cal.locator("iframe")).toHaveCount(0); // CONTROL: none of Google's code

    await cal.locator(".gc-mode select").selectOption("month");
    await expect.poll(() => args(panel, "calendar_read").some((q) => q.days >= 28)).toBe(true);

    await cal.locator(".gc-add").click();
    await cal.locator(".gc-form input[name=title]").fill("Invented dentist");
    await cal.locator(".gc-save").click();
    await expect.poll(() => args(panel, "calendar_add")).toContainEqual(expect.objectContaining({ title: "Invented dentist" }));
    expect(args(panel, "calendar_add")).toHaveLength(1); // CONTROL: reading views added nothing

    await cal.locator("button.close").click();
    await expect(page.locator("#nina-expand")).toHaveCount(0);
  });

  test("before her host answers: no event, no frame", async ({ page, nina }) => {
    await nina.side("agenda");
    await nina.connected();
    await page.locator("button.calendar").first().click();
    const cal = opened(page, "nina-calendar-card");
    await expect(cal.locator(".head .title")).toBeVisible();
    await expect(cal.locator(".gc-ev, .gc-mi, .gc-si")).toHaveCount(0);
    await expect(cal.locator("iframe")).toHaveCount(0); // CONTROL
  });
});

test.describe("Tasks", () => {
  const LISTS = [{ id: "l-mine", title: "My Tasks" }, { id: "l-shop", title: "Invented shop" }];
  const ITEMS = [
    { id: "t1", title: "Water the invented ferns", due: "2026-12-14", done: false },
    { id: "t2", title: "Call the invented plumber", due: "", done: false },
  ];

  test("her lists, a task added, a task ticked done, another list read", async ({ page, nina, panel }) => {
    await nina.side("agenda");
    await nina.connected();
    await page.locator("button.tasks").first().click();
    const tasks = opened(page, "nina-tasks-card");
    await expect.poll(() => panel.did("tasks_read").length).toBeGreaterThan(0);
    panel.emit({ ev: "tasks", list: "l-mine", lists: LISTS, items: ITEMS });
    await oneHead(tasks, "tasks.google.com");
    await expect(tasks.locator("select.lists option")).toHaveCount(2);
    const items = tasks.locator(".list > .item");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toHaveAttribute("data-id", "t1");
    await expect(items.nth(0)).toContainText("Water the invented ferns");

    await tasks.locator(".quick").fill("Buy invented bulbs");
    await tasks.locator(".quick").press("Enter");
    await expect.poll(() => args(panel, "task_add")).toContainEqual(expect.objectContaining({ list: "l-mine", title: "Buy invented bulbs" }));

    await items.nth(1).locator(".tick").click();
    await expect.poll(() => args(panel, "task_done")).toEqual([{ list: "l-mine", id: "t2" }]);

    await tasks.locator("select.lists").selectOption("l-shop");
    await expect.poll(() => args(panel, "tasks_read")).toContainEqual({ list: "l-shop" });
    expect(args(panel, "task_done")).toHaveLength(1); // CONTROL: reading another list did nothing to a task
  });

  test("no plugin provides an agenda: no Calendar or Tasks button; Keep stays (hers)", async ({ page, nina, panel }) => {
    unprovide(panel, "agenda");
    await nina.side("agenda");
    await nina.connected();
    await expect(page.locator("button.keep").first()).toBeVisible();
    await expect(page.locator("button.tasks")).toBeHidden();
    await expect(page.locator("button.calendar")).toBeHidden();
  });
});

test.describe("Keep", () => {
  const NOTES = [
    { id: "n1", text: "The invented fern likes the east window", at: 1797000000 },
    { id: "n2", text: "Invented gate code is with the neighbour", at: 1797000100 },
  ];

  test("her notes: one taken, one found, one removed; no Google app to open", async ({ page, nina, panel }) => {
    unprovide(panel, "agenda"); // hers, in her home: shown whatever the plugins provide
    await nina.side("agenda");
    await nina.connected();
    await page.locator("button.keep").first().click();
    const keep = opened(page, "nina-keep-card");
    await expect.poll(() => panel.did("notes_read").length).toBeGreaterThan(0);
    panel.emit({ ev: "notes", items: NOTES });
    await oneHead(keep, null);
    const items = keep.locator(".list > .item");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toHaveAttribute("data-id", "n1");

    await keep.locator(".quick").fill("Invented: the boiler's service is in March");
    await keep.locator(".quick").press("Enter");
    await expect.poll(() => args(panel, "note_add")).toEqual([{ text: "Invented: the boiler's service is in March" }]);

    await keep.locator('input[type="search"]').fill("fern");
    await expect.poll(() => args(panel, "notes_read")).toContainEqual({ words: "fern" });

    await items.nth(1).locator(".remove").click();
    await expect.poll(() => args(panel, "note_remove")).toEqual([{ id: "n2" }]);
  });
});

test.describe("People and Mail", () => {
  const providing = (panel) => { plugin(panel, "google-services").provides = { ...plugin(panel, "google-services").provides, contacts: ["find", "read"] }; };

  test("her Communication card's head: People opens her People panel, Mail Google's app in its own window", async ({ page, nina, panel }) => {
    providing(panel);
    await nina.side("communication");
    await nina.connected();
    const mail = page.locator("a.mail").first();
    await expect(mail).toHaveAttribute("href", "https://mail.google.com/");
    await expect(mail).toHaveAttribute("target", "_blank");
    await page.locator("button.people").first().click();
    const people = opened(page, "nina-people-card");
    await expect.poll(() => panel.did("contacts_find").length).toBeGreaterThan(0);
    await oneHead(people, "contacts.google.com");
    await expect(page.locator("#nina-expand iframe")).toHaveCount(0); // never Google in a frame
  });

  test("no plugin provides contacts or mail: no People button, no Mail link", async ({ page, nina, panel }) => {
    unprovide(panel, "contacts");
    unprovide(panel, "mail");
    await nina.side("communication");
    await nina.connected();
    await expect(page.locator("nina-chat-card")).toBeVisible();
    await expect(page.locator("button.people")).toBeHidden();
    await expect(page.locator("a.mail")).toBeHidden();
  });
});
