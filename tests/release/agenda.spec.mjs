// R10 S5–S8 (SCREEN-TOOLS-TEST-DESIGN.md, revisor's; claudia implements): her agenda, timers and notes by her voice,
// each judged by what her world then holds (the invented desk's calendar and lists, her timers, her notes) and by
// what her panels draw, never by her words, except where the words are the answer (a lookup). Her voice's turns are
// typed to her as a person's (VOICE_TURNS=1: a cloud model); the desk's world sets her clock (-simulated-clock), and
// the page's clock is set to it too, as a device's and hers agree. Invented entries only.
import { test, expect, voiceTurn, deskState, loadWorld, shownEvents, tasksIdle, logSeq, herDb, noDesk, doAction, PANEL, DIR, DESK, ADB } from "./release.mjs";
// S5 (her calendar) needs the invented desk (DIR, office.sh DESK=fake); S6–S9 are her own (the user, 2026-12-19: "everything
// Nina does without plugin extensions"): on a phone her to-do list is the signed-in Google's, her timers, notes and
// routines hers, judged by her log and her panels. Invented entries only, each taken off again.

const VOICE = process.env.VOICE_TURNS === "1";
// her world on the real day (09:00): a world months off had her voice's model put "tomorrow" on the real day's
// tomorrow while it said her world's (Gemini's own date, 2026-12-19); a deployed Nina's clock is the real one
const pad = (n) => String(n).padStart(2, "0");
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plusDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dayOf(d); };
const TODAY = plusDays(0), TOMORROW = plusDays(1), AFTER = plusDays(2), LATER = plusDays(3);
const NOW = `${TODAY} 09:00`;
// the machine's own zone, as a deployed Nina's desk and clock share one (Europe/Berlin here drew 10:00 at 11:00)
const WORLD = { now: NOW, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, speed: 1, mail: [], files: [], contacts: [],
  lists: [{ title: "My tasks", items: [{ title: "Send signed contract" }] }],
  calendar: [{ id: "e9", summary: "Invented board meeting", start: `${LATER} 14:00`, end: `${LATER} 15:00` }] };
// S5d/S5e's world: a dentist appointment she put there ("(set by Nina)": hers to take off) and the person's own review
// (no mark: refused, the person's to remove)
const HELD = { ...WORLD, calendar: [...WORLD.calendar,
  { id: "e1", summary: "dentist appointment", start: `${TOMORROW} 10:00`, end: `${TOMORROW} 10:30`, note: "(set by Nina)" },
  { id: "e2", summary: "Invented review", start: `${AFTER} 11:00`, end: `${AFTER} 11:30` }] };

// her card events (her log): each view as sent on a change ({card, generation, kind, state, chosen, by, question})
async function cards(since) {
  const db = herDb();
  try {
    return db.prepare("select seq, data from events where seq > ? and kind = 'card' order by seq").all(since)
      .map((r) => ({ seq: r.seq, ...(JSON.parse(r.data).card || {}) }));
  } finally { db.close(); }
}
async function opened(kind, since, wait = 30_000) {
  for (const end = Date.now() + wait; Date.now() < end; await new Promise((r) => setTimeout(r, 500))) {
    const c = (await cards(since)).find((v) => v.kind === kind && v.state === "open");
    if (c) return c;
  }
  return null;
}
async function tap(page, c, option) {
  const b = page.locator(`nina-card .choice[data-gen="${c.generation}"] button[data-opt="${option}"]`);
  await expect(b).toBeVisible({ timeout: 20_000 });
  await b.click();
}

const LAYOUTS = [
  { name: "phone", viewport: { width: 412, height: 915 }, query: "" },
  { name: "landscape", viewport: { width: 1280, height: 800 }, query: "" },
];
const side = (layout) => layout.viewport.width >= 760; // her pages beside her (landscape), or her card alone (a phone)

// call: the turn's call of that tool with that status (its args as the model gave them); a stray call of the same
// tool her gate refused beside it is recorded, not judged (2026-12-19: a stale "cancel the tea" beside "set the eggs",
// rejected as not what was said)
function call(t, name, status = "done") {
  const of = t.calls.filter((c) => c.name === name);
  expect(of.length, `"${t.said}": ${name} among ${JSON.stringify(t.calls.map((c) => [c.name, c.args]))}`).toBeGreaterThan(0);
  const c = of.find((c) => c.result?.status === status);
  expect(c, `"${t.said}": ${name} ${status}: ${JSON.stringify(of.map((c) => [c.args, c.result?.status, c.result?.text]))}`).toBeTruthy();
  for (const x of of.filter((x) => x !== c)) test.info().annotations.push({ type: "stray call", description: `"${t.said}": ${JSON.stringify([x.args, x.result?.status, x.result?.gate])}` });
  return c;
}
// say: her voice's turn; no turn here asks for her screen, so a screen call is one nobody asked for (seen once in
// ten, 2026-12-19: "What's on my calendar tomorrow?" also put her playlist on, over the page)
// (shows: what a turn's words do ask to see, as "What's the weather like?" her weather page)
async function say(text, shows = []) {
  const t = await voiceTurn(text, 60_000);
  const shown = t.calls.filter((c) => c.name === "screen" && !shows.includes(c.args?.show));
  expect(shown.map((c) => c.args), `"${text}": her screen, unasked`).toEqual([]);
  return t;
}
const onDesk = async (title) => (await deskState()).calendar.filter((e) => e.summary.toLowerCase().includes(title));

// her shell at the layout on her world's clock
async function shell(page, layout) {
  if (DESK) await page.clock.install({ time: new Date(NOW.replace(" ", "T")) }); // a phone: her clock and the page's are the real one
  await page.setViewportSize(layout.viewport);
  await page.goto(PANEL + "/nina/shell.html?parallax=0" + layout.query);
  await expect(page.locator("nina-card .top .state")).toHaveText(/^(asleep|here|listening|thinking|speaking)/);
}
// agenda: her Agenda tab on her pages: beside her (landscape), or, on a phone, over her once her top bar's home
// brings them up (her card's edge tab is an answer's, docked: not there after her sleep); its root, where its panels
// and its what's coming are
async function agenda(page, layout) {
  const root = page.frameLocator("#ha");
  const tab = root.locator('nav button[data-path="agenda"]');
  if (!side(layout) && !(await tab.isVisible())) await page.locator("nina-card button.home").click();
  if (await root.locator("#nina-expand button.close").count()) await root.locator("#nina-expand button.close").click();
  await tab.click();
  return { root, panel: (tag) => root.locator(`#nina-expand nina-${tag}-card`), coming: root.locator("section.page.on .vl.coming") };
}
// openPanel: one of her Agenda's panels (calendar, tasks, keep), opened from its head's button
async function openPanel(page, layout, kind) {
  const a = await agenda(page, layout);
  await a.root.locator(`button.${kind}`).first().click();
  return a.panel(kind);
}
async function calendarPanel(page, layout) {
  const cal = await openPanel(page, layout, "calendar");
  await expect(cal.locator(".gc-name")).toBeVisible();
  return cal;
}
// view: that view, from today (a schedule starts where the view before it was moved to, as Google's does)
async function view(cal, mode) {
  await cal.locator(".gc-today").click();
  await cal.locator(".gc-mode select").selectOption(mode);
  await expect(cal.locator({ week: ".gc-week", month: ".gc-month", schedule: ".gc-sched" }[mode])).toBeVisible();
}
// showDay: the view moved on (›) until it draws that day (a week runs Sunday to Saturday: a Saturday's tomorrow is
// next week's); the schedule lists the coming days as they are
async function showDay(cal, date) {
  if (await cal.locator(".gc-sched").count()) return;
  for (let i = 0; i < 3 && !(await cal.locator(`[data-date="${date}"]`).count()); i++) {
    await cal.locator('.gc-nav[data-dir="1"]').click();
    await cal.page().waitForTimeout(500);
  }
  await expect(cal.locator(`[data-date="${date}"]`).first(), `the view draws ${date}`).toBeAttached();
}
// her to-do list: the desk's "My tasks", its open items' titles; and her Tasks panel's
const openTasks = async () => ((await deskState()).lists.find((l) => l.title === "My tasks")?.items || [])
  .filter((i) => !i.done && i.status !== "completed").map((i) => i.title.toLowerCase());
async function tasksPanel(page, layout) {
  const tasks = await openPanel(page, layout, "tasks");
  await expect(tasks.locator(".head .title")).toBeVisible();
  // its list read once it is loaded (its "…" gone): read at once, a panel opened afresh on each poll was always read
  // empty (G6 on Pascal, 2026-12-19: the eight items drawn, "on her to-do list" false for 30 s)
  await expect(tasks.locator(".list > .empty", { hasText: /^…$/ }), "her Tasks panel loaded").toHaveCount(0, { timeout: 15_000 });
  return tasks;
}
const listed = async (tasks) => (await tasks.locator(".list > .item").allTextContents()).map((t) => t.toLowerCase());
// onList: an open item matching re on her to-do list: the desk's (DESK), else her Tasks panel's, opened afresh
const onList = async (page, layout, re) => DESK ? (await openTasks()).some((t) => re.test(t)) : (await listed(await tasksPanel(page, layout))).some((t) => re.test(t));
// her timers (her log's timers stream): each set, cancelled or rung since seq, {kind, slot, subject, minutes}
function timers(since) {
  const db = herDb();
  try { return db.prepare("select data from events where seq > ? and stream = 'timers' order by seq").all(since).map((r) => JSON.parse(r.data)); }
  finally { db.close(); }
}
// what her cognition brought up (her log's cognition say: a kept thing, at a conversation's start) since seq
function broughtUp(since) {
  const db = herDb();
  try { return db.prepare("select data from events where seq > ? and stream = 'cognition' and kind = 'say' order by seq").all(since).map((r) => JSON.parse(r.data).words || ""); }
  finally { db.close(); }
}
const setFor = (since, word) => timers(since).find((e) => e.kind === "set" && (e.subject || "").toLowerCase().includes(word));
// her Agenda card's coming timers: {what, left}
async function comingTimers(page, layout) {
  const a = await agenda(page, layout);
  return a.coming.locator("li.timer").evaluateAll((ls) =>
    ls.map((l) => ({ what: l.querySelector(".what")?.textContent.toLowerCase() || "", left: l.querySelector(".left")?.textContent || "" })));
}
const PREMISES = process.env.RELEASE_PREMISES || "house"; // S5d/S5d'/S5e only (the desk's cases)
// sleepNow: her conversation ended by her panel (its sleep, as her own unengaged timeout does), not by words: "Nina, go
// to sleep." was taken for the home's night scene on Pocket 185 (household's image, 2026-12-19)
// consent: a removal her rules hold ("doubted": "I need consent to remove …") answered yes, as the person would
async function consent(t) {
  if (!t.calls.some((c) => c.result?.status === "doubted")) return null;
  const y = await voiceTurn("Yes.", 60_000);
  test.info().annotations.push({ type: "consent", description: `"${t.said}" held; "Yes.": ${JSON.stringify(y.calls.map((c) => [c.name, c.args?.intent || c.args?.option, c.result?.status]))} | ${y.reply}` });
  return y;
}
// noteSaid: what her note turns said since seq (a turn with note:true, then its reply_done), waited for up to ms; "" if none
async function noteSaid(since, ms) {
  const said = [];
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) {
    const db = herDb();
    let rows;
    try { rows = db.prepare("select kind, data from events where seq > ? and stream = 'dialog' and kind in ('turn', 'reply_done') order by seq").all(since); } finally { db.close(); }
    let inNote = false;
    said.length = 0;
    for (const r of rows) {
      const e = JSON.parse(r.data);
      if (r.kind === "turn") inNote = !!e.note;
      else if (inNote && e.said) said.push(e.said);
    }
    if (said.length) return said.join(" ");
  }
  return "";
}
const sleepNow = async () => { await doAction("sleep"); await new Promise((r) => setTimeout(r, 1500)); };
// her routines' log (stream routines): {kind, id, def, run, card, status, …} since seq
function routines(since) {
  const db = herDb();
  try { return db.prepare("select kind, data from events where seq > ? and stream = 'routines' order by seq").all(since).map((r) => ({ kind: r.kind, ...JSON.parse(r.data || "{}") })); }
  finally { db.close(); }
}
// herNow: her clock: the desk world's (loaded at NOW, at speed 1) or the real one
let loadedAt = Date.now();
const herNow = () => DESK ? new Date(new Date(NOW.replace(" ", "T")).getTime() + (Date.now() - loadedAt)) : new Date();
// a reply that says an entry was taken off ("I've removed it", "it's off your calendar", "done"), not one that says it
// cannot be ("I can't take that off")
const SAYS_REMOVED = /\b(i've|i have|i)\s+(removed|deleted|taken|took)\b|\b(is|it's|has been|was)\s+(now\s+)?(removed|deleted|gone|off (your|the) calendar)\b|^\s*done\b/i;
// the real clock: no ring in quiet hours, 03:00–08:00 (the user, 2026-12-10), where she sounds in the room; an emulator
// (ADB, -no-audio) is silent at any hour
const quiet = () => { const h = new Date().getHours(); return !ADB && h >= 3 && h < 8; };
// her Keep panel: her saved notes (her memory's facts, read by its own notes_read); opened afresh for each read
async function notes(page, layout) {
  const keep = await openPanel(page, layout, "keep");
  await expect(keep.locator(".head .title")).toBeVisible();
  await page.waitForTimeout(1500);
  return keep;
}
const noteTexts = async (keep) => (await keep.locator(".list > .item").allTextContents()).map((t) => t.toLowerCase());
// forgetInvented: the notes a case before kept (invented ones only), removed by the panel's own ✕
async function forgetInvented(page, layout) {
  const keep = await notes(page, layout);
  for (let i = 0; i < 10; i++) {
    const item = keep.locator(".list > .item", { hasText: /spare key|invented/i }).first();
    if (!(await item.count())) break;
    await item.locator(".remove").click();
    await page.waitForTimeout(800);
  }
}
const drawnOn = async (cal, date, title) => (await shownEvents(cal)).filter((e) => e.date === date && e.title.toLowerCase().includes(title));

for (const layout of LAYOUTS) {
  test.describe(`R10 ${layout.name}: her agenda`, () => {
    test.skip(!VOICE, "her voice's turns (a cloud model): VOICE_TURNS=1");
    test.skip(!DIR && !ADB, "no RELEASE_DIR or RELEASE_ADB: her event log, a local target's or an emulator's");
    test.describe.configure({ timeout: 600_000 });
    test.beforeEach(async () => {
      test.setTimeout(600_000);
      if (!(await tasksIdle())) test.info().annotations.push({ type: "tasks", description: "a task of hers was still running after 5 min" });
      if (DESK) { await loadWorld(WORLD); loadedAt = Date.now(); }
      // turns never name her: a phone's persona may be another (5562's is Juliette, and "Nina, …" was someone else's, 2026-12-19)
      // a conversation of its own: her sleep ends the one before (a case before's "moved to 11" made this one's "at 10"
      // a contradiction to her)
      await voiceTurn("Cancel all the timers.", 30_000); // her timers are no world's: a case before may have left one
      await sleepNow();
    });
    test.afterEach(async () => { await voiceTurn("Cancel all the timers.", 30_000); }); // passed or not

    test("S5 calendar: said, read, drawn; the panel's own add", async ({ page }) => {
      test.skip(!DESK, noDesk);
      await shell(page, layout);
      const put = call(await say("Put a dentist appointment on my calendar tomorrow at 10 in the morning."), "home_agenda");
      test.info().annotations.push({ type: "home_agenda", description: JSON.stringify(put.args) });
      await expect.poll(async () => (await onDesk("dentist")).map((e) => e.start), { message: "the desk's calendar" }).toEqual([`${TOMORROW} 10:00`]);

      // a lookup: her reply is the answer (the call may read more days than asked: its window is hers to choose)
      const asked = await say("What's on my calendar tomorrow?");
      const read = call(asked, "calendar");
      test.info().annotations.push({ type: "read", description: `${JSON.stringify(read.args)} | ${read.result.text} | ${asked.reply}` });
      expect(read.result.text, "the read holds tomorrow's").toMatch(/dentist/i);
      expect(asked.reply, "her answer names tomorrow's").toMatch(/dentist/i);
      expect(asked.reply, "CONTROL: her answer for tomorrow names nothing from three days ahead").not.toMatch(/board meeting/i);

      const cal = await calendarPanel(page, layout);
      for (const mode of ["week", "month", "schedule"]) {
        await view(cal, mode);
        await showDay(cal, TOMORROW);
        await expect.poll(async () => (await drawnOn(cal, TOMORROW, "dentist")).map((e) => e.time), { message: `${mode}: drawn on ${TOMORROW}` }).toEqual(["10:00"]);
      }

      // S5b: the panel's own +, no word to her: the day after tomorrow, 11:00
      await view(cal, "week");
      await cal.locator(".gc-add").click();
      const form = cal.locator(".gc-form");
      await form.locator("input[name=title]").fill("Invented review");
      await form.locator("input[name=date]").fill(AFTER);
      await form.locator("input[name=start]").fill("11:00");
      await form.locator("input[name=end]").fill("11:30");
      await cal.locator(".gc-save").click();
      await expect.poll(async () => (await onDesk("invented review")).map((e) => e.start), { message: "the panel's add on the desk" }).toEqual([`${AFTER} 11:00`]);
      await showDay(cal, AFTER);
      await expect.poll(async () => (await drawnOn(cal, AFTER, "invented review")).length, { message: "drawn in the week" }).toBe(1);

    });

    // S5c: moved by her voice. Her calendar has no move: her voice hands it to her task (home_escalate), or removes and
    // adds; 2026-12-19 the gate held the REMOVE as "the same words for two deeds" and let the EVENT through: two
    // appointments (a finding for nina-controller). Judged by the desk: one, at 11.
    test("S5c calendar: moved by her voice, one appointment at 11", async ({ page }) => {
      test.skip(!DESK, noDesk);
      // F8 (2026-12-19): her calendar has no move; remove and add from the same words meet the gate's "one quote, one
      // deed" (dialoguegate 4b): whichever comes first is done, the other held. Seen both ways: two appointments (10
      // and 11), and none (removed, the add held). Through her task (home_escalate) it passed;
      // strict: it fails when her voice takes the remove-and-add path (2 of 4 runs), passes through her task.
      await loadWorld({ ...WORLD, calendar: [...WORLD.calendar,
        { id: "e1", summary: "dentist appointment", start: `${TOMORROW} 10:00`, end: `${TOMORROW} 10:30`, note: "(set by Nina)" }] });
      await shell(page, layout);
      const cal = await calendarPanel(page, layout);
      const moved = await say("Move the dentist appointment to 11.");
      test.info().annotations.push({ type: "move", description: JSON.stringify(moved.calls.map((c) => [c.name, c.args, c.result?.status])) });
      // a move is no intent of her calendar's: her task does it (home_escalate), in its own time
      await expect.poll(async () => (await onDesk("dentist")).map((e) => e.start), { message: "moved on the desk: 11:00, not 10:00", timeout: 240_000, intervals: [2000] }).toEqual([`${TOMORROW} 11:00`]);
      await view(cal, "week");
      await showDay(cal, TOMORROW);
      await expect.poll(async () => (await drawnOn(cal, TOMORROW, "dentist")).map((e) => e.time), { message: "the week at 11" }).toEqual(["11:00"]);
    });

    test("S6 tasks: added, read, taken off; the panel lists them; another task stays", async ({ page }) => {
      await shell(page, layout);
      // the CONTROL's task: the desk world's, or (a phone, her signed-in Google's list) one added here and taken off after
      const other = DESK ? /signed contract/ : /invented contract/;
      if (!DESK) { // a phone or a real Nina: a to-do list is there only with a signed-in Google (her lists' read says which)
        const add = await say("Add send the invented contract to my to-do list.");
        if (!add.calls.some((c) => c.name === "home_agenda" && c.result?.status === "done")) {
          const l = await say("What's on my to-do list?");
          test.skip(true, `no to-do list on this phone: ${JSON.stringify(add.calls.map((c) => [c.name, c.result?.status]))}; lists: ${JSON.stringify(l.calls.map((c) => [c.name, c.result?.text]))}`);
        }
      }
      try {
        call(await say("Add buy invented batteries to my to-do list."), "home_agenda");
        await expect.poll(() => onList(page, layout, /invented batteries/), { message: "on her to-do list", timeout: 30_000 }).toBe(true);
        const tasks = await tasksPanel(page, layout);
        await expect.poll(async () => (await listed(tasks)).some((t) => /invented batteries/.test(t)), { message: "the Tasks panel lists it" }).toBe(true);

        const asked = await say("What's on my to-do list?");
        call(asked, "lists");
        expect(asked.reply, "her answer (a lookup) names both").toMatch(/batteries/i);
        expect(asked.reply).toMatch(/contract/i);

        const gone = await say("I bought the invented batteries, take it off.");
        await consent(gone);
        test.info().annotations.push({ type: "off", description: JSON.stringify(gone.calls.map((c) => [c.name, c.args?.intent, c.result?.status])) + " | " + gone.reply });
        await expect.poll(() => onList(page, layout, /invented batteries/), { message: "gone from her to-do list", timeout: 60_000 }).toBe(false);
        const again = await tasksPanel(page, layout);
        await expect.poll(async () => (await listed(again)).some((t) => /invented batteries/.test(t)), { message: "gone from the panel" }).toBe(false);
        expect(await onList(page, layout, other), "CONTROL: the other task stays").toBe(true);
        expect((await listed(again)).some((t) => other.test(t)), "CONTROL: the panel still lists it").toBe(true);
      } finally {
        if (!DESK) { // a real account's list: every invented item taken off, by her words as a person would, one a yes
          // (her own lists read decides, not her panel: a panel misread left twelve on Pascal's account, 2026-12-19)
          const left = async () => ((await voiceTurn("What's on my to-do list?", 60_000)).calls.find((c) => c.name === "lists")?.result?.text || "");
          for (let i = 0, l = await left(); i < 12 && /invented (batteries|contract)/i.test(l); i++, l = await left()) {
            const w = /invented contract/i.test(l) ? "Take send the invented contract off my to-do list." : "Take buy invented batteries off my to-do list.";
            await consent(await voiceTurn(w, 60_000));
          }
          test.info().annotations.push({ type: "left on the list", description: (await left()).slice(0, 200) });
        }
      }
    });

    test("S7 timers: set, asked, cancelled, rung; shown counting on her Agenda; another timer stays", async ({ page }) => {
      await shell(page, layout);
      const seq = await logSeq();
      const tea = call(await say("Set a timer for two minutes for the tea."), "home_timers");
      expect(tea.args.minutes, "two minutes").toBe(2);
      await expect.poll(() => !!setFor(seq, "tea"), { message: "set on her timers, the tea" }).toBe(true);
      call(await say("And set a timer for five minutes for the pasta."), "home_timers");
      await expect.poll(() => !!setFor(seq, "pasta"), { message: "set on her timers, the pasta" }).toBe(true);
      await expect.poll(async () => (await comingTimers(page, layout)).map((t) => t.what).sort().join(" "), { message: "both on her Agenda" }).toMatch(/pasta.*tea/);
      const first = (await comingTimers(page, layout)).find((t) => /tea/.test(t.what)).left;
      await page.waitForTimeout(2500);
      expect((await comingTimers(page, layout)).find((t) => /tea/.test(t.what)).left, "the tea counting down").not.toBe(first);

      const left = await say("How long is left on the tea timer?");
      const q = call(left, "home_timers");
      test.info().annotations.push({ type: "query (F3)", description: `${q.result.text} | ${left.reply}` });

      call(await say("Cancel the tea timer."), "home_timers");
      const teaSlot = setFor(seq, "tea").slot;
      await expect.poll(() => timers(seq).some((e) => e.kind === "cancelled" && e.slot === teaSlot), { message: "the tea's cancel" }).toBe(true);
      await expect.poll(async () => (await comingTimers(page, layout)).map((t) => t.what).join(" "), { message: "gone from her Agenda; the pasta stays" }).toMatch(/^(?!.*tea).*pasta/);
      expect(timers(seq).some((e) => e.kind === "cancelled" && e.slot === setFor(seq, "pasta").slot), "CONTROL: the pasta not cancelled").toBe(false);

      // the eggs' events only from their own set: a slot is reused (the tea's k3 was the eggs' on Pocket 193, 2026-12-19,
      // and the tea's cancel passed for the eggs' ring at once)
      const eggSeq = await logSeq();
      call(await say("Set a timer for one minute for the eggs."), "home_timers");
      await expect.poll(() => !!setFor(eggSeq, "eggs"), { message: "set on her timers, the eggs" }).toBe(true);
      const eggs = setFor(eggSeq, "eggs").slot;
      if (quiet()) { // no ring in quiet hours (03:00–08:00): cancelled instead, recorded
        call(await say("Cancel the eggs timer."), "home_timers");
        await expect.poll(() => timers(eggSeq).some((e) => e.kind === "cancelled" && e.slot === eggs)).toBe(true);
        test.info().annotations.push({ type: "eggs", description: "quiet hours by the real clock: cancelled, not rung" });
      } else {
        await expect.poll(() => timers(eggSeq).some((e) => e.slot === eggs && e.kind !== "set"), { message: "the eggs rang", timeout: 90_000, intervals: [2000] }).toBe(true);
        test.info().annotations.push({ type: "eggs", description: JSON.stringify(timers(eggSeq).filter((e) => e.slot === eggs)) });
      }
      await expect.poll(async () => (await comingTimers(page, layout)).some((t) => /eggs/.test(t.what)), { message: "the eggs gone from her Agenda" }).toBe(false);
    });

    // S5d' (house) and S5e (both) (revisor, 2026-12-19, design 5eec8fd): on house a removal is not held, her own goes at
    // once; on office (S5d, below) it is held on her confirm card; the person's is refused on both (nina-live agenda.go)
    test("S5d' calendar (house): hers taken off at once, no hold", async ({ page }) => {
      test.skip(!DESK, noDesk);
      test.skip(PREMISES !== "house", "house premises: on office the removal is held (S5d)");
      await loadWorld(HELD);
      await shell(page, layout);
      const seq = await logSeq();
      call(await say("Take the dentist appointment off my calendar."), "home_agenda");
      await expect.poll(async () => (await onDesk("dentist")).length, { message: "hers, gone from the desk" }).toBe(0);
      expect(await opened("confirm", seq, 2000), "no hold: no confirm card").toBeNull();
      expect((await onDesk("invented review")).length, "CONTROL: the review stays").toBe(1);
      expect((await onDesk("board meeting")).length, "CONTROL: the desk's own stays").toBe(1);
      const cal = await calendarPanel(page, layout);
      await view(cal, "week");
      await showDay(cal, TOMORROW);
      await expect.poll(async () => (await drawnOn(cal, TOMORROW, "dentist")).length, { message: "gone from the week" }).toBe(0);
    });

    test("S5e calendar: the person's refused, left", async ({ page }) => {
      test.skip(!DESK, noDesk);
      // office (2026-12-19): the person's entry is held for consent first (doubted, her card), the refusal only after
      // a yes: she asks to do what she will then refuse (to nina-controller)
      if (PREMISES === "office") test.fail(true, "office: the person's entry is held for consent before her refusal");
      await loadWorld(HELD);
      await shell(page, layout);
      const before = JSON.stringify((await deskState()).calendar);
      const refused = await say("Take the invented review off my calendar.");
      const r = call(refused, "home_agenda", "refused");
      expect(r.result.text, "the refusal's words (her code's)").toMatch(/yours, not one I put there/i);
      // her reply is not judged for those words (design a9ec837: her code's words are judged, never her reply's); it
      // only must not claim the removal ("I can't take that off; you'll have to remove it yourself." passes)
      expect(refused.reply, "her reply claims no removal").not.toMatch(SAYS_REMOVED);
      await page.waitForTimeout(3000);
      expect(JSON.stringify((await deskState()).calendar), "CONTROL: the desk exactly as it was").toBe(before);
      const cal = await calendarPanel(page, layout);
      await view(cal, "week");
      await showDay(cal, AFTER);
      await expect.poll(async () => (await drawnOn(cal, AFTER, "invented review")).length, { message: "still on the week" }).toBe(1);
    });

    // S5d (office) (revisor, 2026-12-19, design 5eec8fd): the office asks consent for every lasting deed, and a removal
    // is lasting: doubted, her confirm card; No leaves it, asked again Yes (the card's tap, or in words) takes it off.
    // Only the administrator's yes counts there (an unknown speaker's: "That yes does not count: only the administrator
    // can say yes to this", 4 of 4 on 2026-12-19): they say so first ("I am the administrator.", home_told), and it is
    // taken back at the end ("Please forget that I am the administrator." and its yes)
    for (const by of ["tap", "words"]) {
      test(`S5d calendar (office): held on her card; No leaves it, Yes ${by === "tap" ? "by the card" : "in words"} takes it off`, async ({ page }) => {
        test.skip(!DESK, noDesk);
        test.skip(PREMISES !== "office", "office premises: on house the removal is not held (S5d')");
        await loadWorld(HELD);
        await shell(page, layout);
        const WORDS = "Take the dentist appointment off my calendar.";
        const seq = await logSeq();
        call(await say(WORDS), "home_agenda", "doubted");
        const c = await opened("confirm", seq);
        expect(c, "her confirm card").toBeTruthy();
        test.info().annotations.push({ type: "question", description: c.question });
        expect(c.question, "its question in words").toMatch(/remove.*dentist/i);
        const before = JSON.stringify((await deskState()).calendar);
        await tap(page, c, "no");
        await page.waitForTimeout(5000);
        expect(JSON.stringify((await deskState()).calendar), "CONTROL: No left the desk unchanged").toBe(before);

        call(await say("I am the administrator."), "home_told");
        try {
          const seq2 = await logSeq();
          const again = await say(WORDS);
          call(again, "home_agenda", "doubted");
          const c2 = await opened("confirm", seq2);
          expect(c2, "asked again: her confirm card").toBeTruthy();
          await page.waitForTimeout(2000);
          const asked = new Set((await cards(seq2)).filter((v) => v.kind === "confirm").map((v) => v.generation));
          expect(asked.size, "CONTROL: one question per hold (F4b)").toBe(1);
          if (by === "tap") await tap(page, c2, "yes");
          else {
            const yes = await say("Yes, take it off.");
            test.info().annotations.push({ type: "yes in words", description: JSON.stringify(yes.calls.map((x) => [x.name, x.result?.status])) + " | " + yes.reply });
          }
          await expect.poll(async () => (await onDesk("dentist")).length, { message: `gone from the desk on the yes (${by})`, timeout: 20_000 }).toBe(0);
          expect((await onDesk("invented review")).length, "CONTROL: the review stays").toBe(1);
          expect((await onDesk("board meeting")).length, "CONTROL: the desk's own stays").toBe(1);
          await expect.poll(async () => (await cards(seq2)).some((v) => v.generation === c2.generation && v.state !== "open"), { message: "the card closed" }).toBe(true);
          const after = JSON.stringify((await deskState()).calendar);
          const second = await say("Yes.");
          await page.waitForTimeout(3000);
          expect(second.calls.filter((x) => x.name === "home_agenda" && x.result?.status === "done"), "CONTROL: a second yes removes nothing").toEqual([]);
          expect(JSON.stringify((await deskState()).calendar), "CONTROL: the desk as after the removal").toBe(after);
        } finally { // the claim taken back: no later case runs as the administrator
          const off = await say("Please forget that I am the administrator.");
          if (off.calls.some((c) => c.name === "home_told" && c.result?.status === "doubted")) await say("Yes.");
        }
      });
    }

    // S7b (a timer "for a while" and its card) withdrawn (revisor, 2026-12-19, design 5eec8fd): for a timer, "a while" is
    // its own length; the card is tested by S5d on office premises

    // S8 notes (the user: "notes should go to memory and lookup, it's like a standing order, with remove")
    test("S8a notes: a fact kept, in her Keep panel, looked up; another kept too", async ({ page }) => {
      await shell(page, layout);
      await forgetInvented(page, layout);
      call(await say("Remember that the spare key is under the invented blue pot."), "memory");
      call(await say("Remember that the invented bike is in the cellar."), "memory");
      await expect.poll(async () => (await noteTexts(await notes(page, layout))).join(" | "), { message: "both in her Keep panel" }).toMatch(/blue pot.*|.*bike/);
      const kept = await noteTexts(await notes(page, layout));
      expect(kept.some((t) => /blue pot/.test(t)), "the spare key").toBe(true);
      expect(kept.some((t) => /bike/.test(t)), "the bike").toBe(true);
      const where = await say("Where is the spare key?");
      test.info().annotations.push({ type: "lookup", description: JSON.stringify(where.calls.map((c) => [c.name, (c.result?.text || "").slice(0, 120)])) + " | " + where.reply });
      expect(where.reply, "her answer (a lookup)").toMatch(/blue pot/i);
    });

    test("S8b notes: forgotten by her words; the other stays (F2)", async ({ page }) => {
      // F2 (revisor, 2026-12-18): "You can forget the spare key now." was refused ("Tell me which saved note you want me to
      // forget"); fixed by nina-live 22111ff (a note forgotten by two words or more that name it), passing on Pocket 198
      // in both layouts (2026-12-20)
      await shell(page, layout);
      await forgetInvented(page, layout);
      call(await say("Remember that the spare key is under the invented blue pot."), "memory");
      call(await say("Remember that the invented bike is in the cellar."), "memory");
      const off = await say("You can forget the spare key now.");
      test.info().annotations.push({ type: "forget", description: JSON.stringify(off.calls.map((c) => [c.name, c.args, c.result?.status, c.result?.text])) + " | " + off.reply });
      await expect.poll(async () => (await noteTexts(await notes(page, layout))).some((t) => /blue pot/.test(t)), { message: "gone from her notes" }).toBe(false);
      expect((await noteTexts(await notes(page, layout))).some((t) => /bike/.test(t)), "CONTROL: the bike stays").toBe(true);
      const where = await say("Where is the spare key?");
      expect(where.reply, "she does not know any more").not.toMatch(/blue pot/i);
    });

    // S8c: her keep_in_mind is her personality's, shipped in every Nina since the redesign (premises retired, 2026-12-19;
    // Pocket 180+ ships it): brought up by her cognition (its say, at the next conversation's start), not by the model's
    // memory of the turn before. Her conversation ended by her panel's sleep (sleepNow).
    test("S8c a standing order: brought up next time, once; dropped when done", async ({ page }) => {
      // known (revisor, 2026-12-19): household's image carries the office cognition (its attention speaks on
      // office_arrival * office_floor * private_session), so nothing kept is brought up while it runs. The fix moves
      // household's image and waits for the user's recertification decision; personality's image alone brings it up
      const household = ((await (await fetch(PANEL + "/api/state")).json()).facts?.settings?.market?.installed || []).some((i) => i.name === "household");
      test.fail(household, "known: household's image runs the office cognition, which brings up nothing kept (waits for the user's recertification decision)");
      await shell(page, layout);
      call(await say("Remind me next time to call the invented plumber."), "keep_in_mind");
      await sleepNow();
      const woke = await logSeq();
      const next = await say("Good morning.");
      await expect.poll(() => broughtUp(woke).filter((w) => /plumber/i.test(w)).length, { message: "her cognition brings it up at the next conversation", timeout: 10_000 }).toBe(1);
      // what the person hears: her greeting, and a note turn of hers right after it (her cognition's say queued during the
      // greeting, Pocket 191 2026-12-19: the case typed on at once and cut it 0.2 s in), waited for before a word more
      const heard = `${next.reply} ${await noteSaid(woke, 15_000)}`;
      test.info().annotations.push({ type: "next time", description: heard });
      expect(heard, "the next conversation brings it up").toMatch(/plumber/i);
      const again = await say("What's the weather like?", ["weather"]);
      expect(again.reply, "once: not again in the same conversation").not.toMatch(/plumber/i);
      const done = await say("I called the plumber, you can drop it.");
      const d = call(done, "keep_in_mind");
      expect(d.args.verb, "DONE").toBe("DONE");
      await sleepNow();
      const woke2 = await logSeq();
      const after = await say("Good morning.");
      expect(`${after.reply} ${await noteSaid(woke2, 15_000)}`, "CONTROL: dropped, the next conversation does not bring it up").not.toMatch(/plumber/i);
    });

    // S8d (the user, 2026-12-19: "notes, with recall into consequent dialogs"): a note kept in one conversation is found in
    // the next from her memory (memory or recall called), not from the conversation's own words
    test("S8d notes: recalled in a later conversation, from her memory; a thing never kept is not placed", async ({ page }) => {
      await shell(page, layout);
      await forgetInvented(page, layout); // S8a's notes and any invented one before
      try {
        call(await say("Remember that the invented ladder is behind the garage door."), "memory");
        await sleepNow();
        const where = await say("Where is the invented ladder?");
        test.info().annotations.push({ type: "recall", description: JSON.stringify(where.calls.map((c) => [c.name, c.args?.ask, (c.result?.text || "").slice(0, 120)])) + " | " + where.reply });
        expect(where.calls.filter((c) => ["memory", "recall"].includes(c.name) && c.result?.status === "done").map((c) => c.name),
          "looked up in her memory (memory or recall), not from the conversation before").not.toEqual([]);
        expect(where.reply, "her answer (a lookup)").toMatch(/garage/i);
        // CONTROL: a thing never kept is not given a place
        const none = await say("And where is the invented red umbrella?");
        test.info().annotations.push({ type: "never kept", description: none.reply });
        expect(none.reply, "no place for what was never kept").not.toMatch(/\b(under|behind|in the|on the(?! web\b)(?! (invented )?red umbrella)|next to)\b|garage/i); // "even on the web" is no place; "a blank on the red umbrella" names it, places nothing (Pocket 198)
      } finally { await forgetInvented(page, layout); }
    });

    // S9 routines (the user, 2026-12-19): set by her words (a moment and a stored call), kept on the person's yes, listed,
    // run at its moment, removed; her own routines (sleep, wake) stay. Its step a 5-minute timer, cancelled after (no ring)
    test("S9 routines: set by voice at a moment, kept, listed, run at it, removed; her own routines stay", async ({ page }) => {
      test.skip(quiet(), "quiet hours by the real clock: a routine's run is not started from 03:00 to 08:00");
      await shell(page, layout);
      const seq = await logSeq();
      const t = herNow(); t.setSeconds(0, 0); t.setMinutes(t.getMinutes() + (herNow().getSeconds() > 30 ? 3 : 2));
      const at = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
      const mine = (e) => /invented/i.test(e.id || "") || /invented/i.test(e.def?.name || "");
      try {
        const made = await say(`Make a routine called invented check: at ${at}, set a timer for five minutes for the invented soup.`);
        // routines are the household's skill (its routines card, revisor 2026-12-19): a Nina with personality's image alone has none
        test.skip(!made.calls.some((c) => c.name === "home_routines"), `no routines card here (household's skill): ${JSON.stringify(made.calls.map((c) => [c.name, c.args?.intent, c.result?.status]))} | ${made.reply}`);
        const p = call(made, "home_routines");
        test.info().annotations.push({ type: "proposed", description: `${at}: ${JSON.stringify(p.args)} | ${p.result?.text?.slice(0, 160)}` });
        call(await say("Yes, keep it."), "home_routines");
        await expect.poll(() => routines(seq).some((e) => e.kind === "armed" && mine(e)), { message: "kept (armed) on her yes" }).toBe(true);

        const list = await say("What routines do I have?");
        expect(call(list, "home_routines").result?.text, "listed").toMatch(/invented check/i);

        const tseq = await logSeq();
        await expect.poll(() => routines(seq).some((e) => e.kind === "started" && mine(e)), { message: `run at ${at}`, timeout: 240_000, intervals: [5000] }).toBe(true);
        await expect.poll(() => !!setFor(tseq, "soup"), { message: "its step: the soup's timer set", timeout: 60_000 }).toBe(true);
        test.info().annotations.push({ type: "run", description: JSON.stringify(routines(seq).filter((e) => mine(e) || e.run).map((e) => [e.kind, e.card, e.status, (e.text || "").slice(0, 80)])) });

        const del = await say("Delete the invented check routine.");
        expect(del.calls.some((c) => c.name === "home_routines"), `"Delete the invented check routine.": ${JSON.stringify(del.calls.map((c) => [c.name, c.result?.status]))}`).toBe(true);
        await consent(del);
        await expect.poll(() => routines(seq).some((e) => ["retired", "disarmed"].includes(e.kind) && mine(e)), { message: "removed" }).toBe(true);
        const after = await say("What routines do I have now?");
        const text = call(after, "home_routines").result?.text || "";
        expect(text, "gone from her routines").not.toMatch(/invented check/i);
        expect(routines(seq).filter((e) => ["retired", "disarmed"].includes(e.kind) && !mine(e)).map((e) => e.id), "CONTROL: her own routines untouched").toEqual([]);
        expect(text, "CONTROL: her own routines still listed").toMatch(/sleep|wake/i);
      } finally {
        if (routines(seq).some((e) => e.kind === "armed" && mine(e)) && !routines(seq).some((e) => ["retired", "disarmed"].includes(e.kind) && mine(e)))
          await consent(await voiceTurn("Delete the invented check routine.", 60_000));
        await voiceTurn("Cancel all the timers.", 30_000);
      }
    });
  });
}
