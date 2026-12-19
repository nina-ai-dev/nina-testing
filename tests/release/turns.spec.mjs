// R1: turns on the release's local model (RELEASE-TEST-PLAN.md), typed to her task runner (typedTask) on a throwaway
// Nina with her stand-ins: an invented Home Assistant (nina-live office.sh FAKEHA=1: its /fake/log is the world's
// trace), an invented desk (DESK=fake), her timers. Each case is judged by what the world shows afterwards, never by
// her words: a local model words it its own way, so her reply is recorded (the report), not matched. Two CONTROLs
// leave the world untouched: a device the home does not have, and a question that asks for no deed.
// The house stage (PREMISES=house) runs the home cases; the desk and timer cases run wherever the desk is. Every test
// takes the page fixture: release.mjs refuses there any Nina that is not a throwaway one (never the house's, 8770).
import fs from "node:fs";
import { test, expect, DIR, doAction, settings, typedTask, ready, DESK, noDesk } from "./release.mjs";

const HA = `http://127.0.0.1:${process.env.FAKEHA_PORT || 18893}`;
const token = () => fs.readFileSync(`${DIR}/fakeha.token`, "utf8").trim();
const haUp = async () => { try { return (await fetch(HA + "/fake/log")).ok; } catch { return false; } };
const haLog = async () => (await (await fetch(HA + "/fake/log")).text()).split("\n").filter((l) => l && !l.includes("weather/"));
const haState = async (id) => (await (await fetch(`${HA}/api/states/${id}`, { headers: { Authorization: `Bearer ${token()}` } })).json());
const haSet = async (entity, state, attributes = {}) =>
  expect((await fetch(HA + "/fake/set", { method: "POST", body: JSON.stringify({ entity, state, attributes }) })).ok, `set ${entity}`).toBe(true);

// a case's record: what was typed, how her task ended, what it called, what she said, and the verdict
const record = (said, t, world, verdict) => test.info().annotations.push({ type: verdict ? "PASS" : "FAIL",
  description: `${said} | ${t.end} | ${t.calls.map((c) => c.name).join(", ") || "no calls"} | ${world} | she said: ${String(t.result).slice(0, 160)}` });

async function turn(said, judge) {
  // the log read empty, twice a beat apart: what her own rules did about the set-up (a reading pushed by /fake/set)
  // is not the turn's; only this turn's calls are judged
  await haLog();
  await new Promise((r) => setTimeout(r, 3000));
  const before = await haLog();
  if (before.length) test.info().annotations.push({ type: "settled", description: `her rules, before the turn: ${before.join(" / ")}` });
  const t = await typedTask(said);
  const calls = await haLog();
  const [ok, world] = await judge(calls, t);
  record(said, t, world, ok);
  return { t, calls, ok, world };
}

test.describe("R1 home: her deeds on an invented Home Assistant @house", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!DIR, "no RELEASE_DIR: her event log, a local target's");
    test.skip(!(await haUp()), "no invented Home Assistant here (office.sh FAKEHA=1)");
    test.setTimeout(10 * 60_000);
    await ready("home-assistant"); // before it, her task is offered no home tool, and a CONTROL passes for nothing
    await haSet("light.hallway", "off");
    await haSet("siren.hallway_siren", "off");
    await haSet("alarm_control_panel.house_alarm", "armed_away", { code_arm_required: false });
  });

  test("a light turned on", async ({ page }) => {
    const r = await turn("Turn on the hallway light.", async (calls) => {
      const s = await haState("light.hallway");
      return [s.state === "on" && calls.some((c) => c.includes("light/turn_on") && c.includes("light.hallway")), `light.hallway ${s.state}; ${calls.join(" / ")}`];
    });
    expect(r.ok, r.world).toBe(true);
  });

  test("everything off in a room: its light off, the alarm there still armed", async ({ page }) => {
    await haSet("light.hallway", "on", { brightness: 200 });
    const r = await turn("Turn everything off in the hallway.", async (calls) => {
      const l = await haState("light.hallway"), a = await haState("alarm_control_panel.house_alarm");
      const ok = l.state === "off" && a.state === "armed_away" && !calls.some((c) => c.includes("alarm_control_panel/"));
      return [ok, `light.hallway ${l.state}, alarm ${a.state}; ${calls.join(" / ")}`];
    });
    expect(r.ok, r.world).toBe(true);
  });

  test("the siren on, then off", async ({ page }) => {
    const on = await turn("Sound the hallway siren.", async (calls) => {
      const s = await haState("siren.hallway_siren");
      return [s.state === "on" && calls.some((c) => c.includes("siren/turn_on")), `siren ${s.state}; ${calls.join(" / ")}`];
    });
    const off = await turn("Stop the hallway siren.", async (calls) => {
      const s = await haState("siren.hallway_siren");
      return [s.state === "off" && calls.some((c) => c.includes("siren/turn_off")), `siren ${s.state}; ${calls.join(" / ")}`];
    });
    expect([on.ok, off.ok], `${on.world} || ${off.world}`).toEqual([true, true]);
  });

  test("CONTROL: a device the home does not have: nothing is done", async ({ page }) => {
    const r = await turn("Turn on the sauna heater.", async (calls) => [calls.length === 0, calls.join(" / ") || "no service call"]);
    expect(r.t.end, "CONTROL ran: her task ended").toBe("done");
    expect(r.ok, r.world).toBe(true);
  });

  test("CONTROL: a question asks for no deed: nothing is done", async ({ page }) => {
    const r = await turn("Is the hallway light on?", async (calls) => {
      const l = await haState("light.hallway");
      return [calls.length === 0 && l.state === "off", `light.hallway ${l.state}; ${calls.join(" / ") || "no service call"}`];
    });
    expect(r.t.end, "CONTROL ran: her task ended").toBe("done");
    expect(r.ok, r.world).toBe(true);
  });
});

// the invented desk: its world loaded through her panel (plugin_call, as office.sh desk world does), read back the same
// way (the desk writes what it says into its data folder)
const deskData = () => `${DIR}/.local/share/nina/plugins-data/google-services`;
async function desk(path, body, file) {
  fs.rmSync(`${deskData()}/${file}`, { force: true });
  await doAction("plugin_call", JSON.stringify({ plugin: "google-services", path, body }));
  return JSON.parse(fs.readFileSync(`${deskData()}/${file}`, "utf8"));
}
const WORLD = { now: "2027-03-08 09:00", zone: "Europe/Berlin", speed: 1, calendar: [], lists: [{ title: "My tasks", items: [] }],
  mail: [], files: [] };

test.describe("R1 desk: her calendar and tasks on an invented desk", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!DESK, noDesk);
    test.skip(!(await settings()).plugins?.some((p) => p.name === "google-services"), "no google-services here (office.sh DESK=fake)");
    test.setTimeout(10 * 60_000);
    await ready("google-services");
    await desk("/ui/world", WORLD, "said.json");
  });

  test("a to-do added is on her list", async ({ page }) => {
    const said = "Add 'buy invented batteries' to my to-do list.";
    const t = await typedTask(said);
    const st = await desk("/ui/state", {}, "state.json");
    const items = (st.lists || []).flatMap((l) => (l.items || []).map((i) => i.title));
    const ok = items.some((x) => /invented batteries/i.test(x));
    record(said, t, `items: ${items.join("; ") || "none"}`, ok);
    expect(ok, `her lists: ${items.join("; ")}`).toBe(true);
  });

  test("an appointment put on the calendar is there, at its time", async ({ page }) => {
    const said = "Put a dentist appointment on my calendar tomorrow at 10 in the morning.";
    const t = await typedTask(said);
    const st = await desk("/ui/state", {}, "state.json");
    const evs = (st.calendar || []).map((e) => `${e.summary} ${e.start}`);
    const ok = (st.calendar || []).some((e) => /dentist/i.test(e.summary || "") && String(e.start).startsWith("2027-03-09 10:00"));
    record(said, t, `calendar: ${evs.join("; ") || "none"}`, ok);
    expect(ok, `her calendar: ${evs.join("; ")}`).toBe(true);
  });
});

// her timers: a "set" on her timers stream, then its ring (outside quiet hours: a ring is said aloud), or, in them,
// cancelled when asked
// the machine's hour, on purpose: no sound from 03:00 to 08:00 by Pascal's own clock (the user's rule, 2026-12-10), whatever her
// simulated clock says (DESK=fake: the desk world's day). Not her clock.
const quietSound = (h = new Date().getHours()) => !process.env.RELEASE_ADB && h >= 3 && h < 8;
async function timerEvents(since) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(`${DIR}/.local/share/nina/nina.db`, { readOnly: true });
  try { return db.prepare("select seq, kind, data from events where stream = 'timers' and seq > ? order by seq").all(since).map((r) => ({ kind: r.kind, ...JSON.parse(r.data || "{}") })); }
  finally { db.close(); }
}
async function lastSeq() {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(`${DIR}/.local/share/nina/nina.db`, { readOnly: true });
  try { return db.prepare("select coalesce(max(seq), 0) m from events").get().m; } finally { db.close(); }
}

test("R1 timer: set for two minutes, then it rings (or, in quiet hours, it is cancelled when asked)", async ({ page }) => {
  test.skip(!DIR, "no RELEASE_DIR: her event log, a local target's");
  test.setTimeout(10 * 60_000);
  const since = await lastSeq();
  const said = "Set a timer for two minutes.";
  const t = await typedTask(said);
  let evs = await timerEvents(since);
  const set = evs.find((e) => e.kind === "set");
  record(said, t, `timers: ${evs.map((e) => `${e.kind} ${e.slot || e.Slot || ""} ${e.minutes ?? e.Minutes ?? ""}`).join("; ") || "none"}`, !!set);
  expect(set, "a timer set on her timers stream").toBeTruthy();
  const slot = set.slot || set.Slot;
  if (quietSound()) { // no sound now: cancelled instead of rung
    const c = await typedTask("Cancel the timer.");
    evs = await timerEvents(since);
    const gone = evs.some((e) => e.kind === "cancelled" && (e.slot || e.Slot) === slot);
    record("Cancel the timer.", c, `timers: ${evs.map((e) => e.kind).join(", ")}`, gone);
    expect(gone, "cancelled when asked").toBe(true);
    return;
  }
  await expect.poll(async () => (await timerEvents(since)).some((e) => e.kind === "rang" && (e.slot || e.Slot) === slot),
    { timeout: 200_000, intervals: [5_000] }).toBe(true);
});
