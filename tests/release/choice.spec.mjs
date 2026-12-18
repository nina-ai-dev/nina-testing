// R9: her choice cards (choice-cards s-eeceac6b, step 3), on a throwaway Nina with an invented desk (DESK=fake) whose
// person has an invented contact book. A goal is typed to her task runner on the local model (typedTask, as R1); her
// task's call is checked by the desk as the Google plugin checks it, and a card opens on her screens: an address a
// character or two from contacts (misheard) is the person's to choose; a removal her rules are not sure of waits for
// the person's yes. The card is answered as a person answers it on a screen: a tap on her shell's chat card. Each case
// is judged by what the desk holds afterwards (its drafts, its calendar) and by her card events (opened, answered,
// replaced, with how), never by her words. Answers in words (the voice's choose, its quote, the gate) need her voice's
// model, which the release check does not reach (no web): they are lab cases (the explore runs' report on the subject).
import fs from "node:fs";
import { test, expect, open, DIR, doAction, settings, typedTask, ready } from "./release.mjs";

// the invented desk, through her panel (plugin_call), read back from its data folder (as R1's desk)
const deskData = () => `${DIR}/.local/share/nina/plugins-data/google-services`;
async function desk(path, body, file) {
  fs.rmSync(`${deskData()}/${file}`, { force: true });
  await doAction("plugin_call", JSON.stringify({ plugin: "google-services", path, body }));
  return JSON.parse(fs.readFileSync(`${deskData()}/${file}`, "utf8"));
}
// invented people: two one letter apart, one with two addresses, one name shared by two people
const WORLD = { now: "2027-03-08 09:00", zone: "Europe/Berlin", speed: 1, lists: [{ title: "My tasks", items: [] }], mail: [], files: [],
  calendar: [{ id: "e2", summary: "Water the plants", start: "2027-03-09 15:00", end: "2027-03-09 15:30", note: "(set by Nina)" }],
  contacts: [{ name: "Kit Ora", emails: ["kit.ora@example.org"] }, { name: "Kit Orr", emails: ["kit.orr@example.org"] },
    { name: "Erin Cooper", emails: ["erin.cooper@example.org", "erin@cooper-studio.example"] },
    { name: "Erin Shaw", emails: ["erin@shaw.example"] }] };
const drafts = async () => (await desk("/ui/state", {}, "state.json")).drafts || [];
const calendar = async () => ((await desk("/ui/state", {}, "state.json")).calendar || []).map((e) => e.summary);

// her card events (her log): each view as sent on a change ({card, generation, kind, state, chosen, by, options})
async function cards(since = 0) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(`${DIR}/.local/share/nina/nina.db`, { readOnly: true });
  try {
    return db.prepare("select seq, data from events where seq > ? and kind = 'card' order by seq").all(since)
      .map((r) => ({ seq: r.seq, ...(JSON.parse(r.data).card || {}) }));
  } finally { db.close(); }
}
async function lastSeq() {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(`${DIR}/.local/share/nina/nina.db`, { readOnly: true });
  try { return db.prepare("select coalesce(max(seq), 0) m from events").get().m; } finally { db.close(); }
}
// opened: the card of this kind her task opened since, waited for (her task ends pending as the card opens)
async function opened(kind, since, wait = 30_000) {
  for (const end = Date.now() + wait; Date.now() < end; await new Promise((r) => setTimeout(r, 500))) {
    const c = (await cards(since)).find((v) => v.kind === kind && v.state === "open");
    if (c) return c;
  }
  return null;
}
const closed = async (c, since) => (await cards(since)).filter((v) => v.card === c.card && v.generation === c.generation && v.state !== "open").pop();
// a case's record: what was typed, how her task ended, its calls, the card, and the verdict
const record = (said, t, what, ok) => test.info().annotations.push({ type: ok ? "PASS" : "FAIL",
  description: `${said} | ${t.end} | ${t.calls.map((c) => c.name).join(", ") || "no calls"} | ${what}` });
// tap: the card's button on her shell's chat, as a person touches it
async function tap(page, c, option) {
  const b = page.locator(`nina-card .choice[data-gen="${c.generation}"] button[data-opt="${option}"]`);
  await expect(b).toBeVisible({ timeout: 20_000 });
  await b.click();
}

test.describe("R9 choice cards: which one, on an invented desk", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!DIR, "no RELEASE_DIR: her event log, a local target's");
    test.skip(!(await settings()).plugins?.some((p) => p.name === "google-services"), "no google-services here (office.sh DESK=fake)");
    test.setTimeout(10 * 60_000);
    await ready("google-services");
    await desk("/ui/world", WORLD, "said.json");
  });

  test("a misheard address is a card; a tap drafts to the one chosen", async ({ page }) => {
    const said = "Draft a mail to kit.or@example.org saying the quote is fine.";
    const since = await lastSeq();
    const t = await typedTask(said);
    const c = await opened("which", since);
    record(said, t, c ? `card: ${c.options.map((o) => o.label).join(" / ")}` : "no card", !!c);
    expect(c, "a which card opened").toBeTruthy();
    expect(c.options.map((o) => o.detail).sort()).toEqual(["kit.ora@example.org", "kit.orr@example.org"]);
    expect(await drafts(), "CONTROL: nothing drafted before the person chose").toEqual([]);
    await open(page);
    const orr = c.options.find((o) => o.label === "Kit Orr");
    await tap(page, c, orr.id);
    await expect.poll(async () => (await drafts()).map((d) => d.to), { timeout: 30_000 }).toEqual(["kit.orr@example.org"]);
    const end = await closed(c, since);
    expect([end?.state, end?.chosen, end?.by]).toEqual(["answered", orr.id, "tapped"]);
    await expect(page.locator(`nina-card .choice[data-gen="${c.generation}"] .state`)).toHaveText("Chosen: Kit Orr (tapped)");
  });

  test("None of these closes the card and drafts nothing", async ({ page }) => {
    const said = "Draft a mail to kit.or@example.org saying see you Thursday.";
    const since = await lastSeq();
    const t = await typedTask(said);
    const c = await opened("which", since);
    record(said, t, c ? "card" : "no card", !!c);
    expect(c, "a which card opened").toBeTruthy();
    await open(page);
    await tap(page, c, "none");
    await expect.poll(async () => (await closed(c, since))?.state, { timeout: 20_000 }).toBe("answered");
    const end = await closed(c, since);
    expect([end.chosen, end.by]).toEqual(["none", "tapped"]);
    // nothing drafted, and still nothing a few seconds on (a draft right after the answer would slip by one look)
    for (const t0 = Date.now(); Date.now() - t0 < 5_000; await new Promise((r) => setTimeout(r, 1000)))
      expect(await drafts(), "nothing drafted after None of these").toEqual([]);
  });

  test("a newer card replaces the open one, and a late tap on the old one is refused", async ({ page }) => {
    const since = await lastSeq();
    const t1 = await typedTask("Draft a mail to kit.or@example.org saying the quote is fine.");
    const first = await opened("which", since);
    expect(first, "the first card opened").toBeTruthy();
    const mid = await lastSeq();
    const t2 = await typedTask("Draft a mail to erin@shaw.exampel saying see you Thursday.");
    const second = await opened("which", mid);
    record("two misheard addresses", t2, second ? `second: ${second.options.map((o) => o.label).join(" / ")}` : "no second card", !!second);
    expect(second, "the newer card opened").toBeTruthy();
    expect((await closed(first, since))?.state).toBe("replaced");
    const late = await doAction("choice_answer", JSON.stringify({ card: first.card, generation: first.generation, option: first.options[0].id }));
    expect(late.error, "the late tap refused").toBeTruthy();
    expect(await drafts(), "nothing drafted by the late tap").toEqual([]);
    // the second card answered, so the cases after this one start with none open and no task waiting
    const clean = await doAction("choice_answer", JSON.stringify({ card: second.card, generation: second.generation, option: "none" }));
    expect(clean.error, "the second card closed").toBeFalsy();
    await expect.poll(async () => (await closed(second, mid))?.state, { timeout: 20_000 }).toBe("answered");
    void t1;
  });

  // her rule: the Google plugin's contact book refuses an address it does not know, close to none ("one the book does
  // not know is refused, and no yes lets it go": nina-google-plugin gmod/book.go verdict); the invented desk checks a
  // draft as it does
  test("CONTROL: an address close to no contact opens no card and is not drafted", async ({ page }) => {
    const said = "Draft a mail to zed@nowhere.example saying hello.";
    const since = await lastSeq();
    const t = await typedTask(said);
    const c = (await cards(since)).find((v) => v.kind === "which");
    record(said, t, c ? "a card opened" : "no card", !c);
    expect(c, "no which card").toBeFalsy();
    expect(await drafts()).toEqual([]);
  });
});

test.describe("R9 choice cards: a held removal waits for the person's yes", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!DIR, "no RELEASE_DIR: her event log, a local target's");
    test.skip(!(await settings()).plugins?.some((p) => p.name === "google-services"), "no google-services here (office.sh DESK=fake)");
    test.setTimeout(10 * 60_000);
    await ready("google-services");
    await desk("/ui/world", WORLD, "said.json");
  });

  test("No leaves the event; the question is in words, never her rules' atoms", async ({ page }) => {
    const said = "Take the water the plants event off my calendar.";
    const since = await lastSeq();
    const t = await typedTask(said);
    const c = await opened("confirm", since);
    record(said, t, c ? `asked: ${c.question}` : "no card: her rules let it go, or her task did not ask", !!c);
    // her office premises hold a removal of an event she set for the person's yes: no card is a regression, not a skip
    expect(c, "her rules held the removal for a yes (a confirm card)").toBeTruthy();
    expect(c.question).not.toMatch(/REMOVE|force|quote|agenda/);
    expect(await calendar(), "CONTROL: nothing removed while it waits").toContain("Water the plants");
    await open(page);
    await tap(page, c, "no");
    await expect.poll(async () => (await closed(c, since))?.state, { timeout: 20_000 }).toBe("answered");
    expect(await calendar()).toContain("Water the plants");
  });
});
