// R2: her settings, changed and restored through her own cards (RELEASE-TEST-PLAN.md R2). Each setting is changed by
// its card's own control on her Settings page; her state shows the change; the page opened again draws it; the card's
// own control changes it back, and her state is as before. Her memory: a copy made with Back up now, a setting changed
// after it, Restore and Restart her: the setting is as it was at the copy (CONTROL: before her restart it is still
// the changed one: a restore waits for her next start). Nothing here asks a model or makes a sound (office.sh: no
// sink, no PulseAudio). Whatever a case changed is put back in its finally, through her actions, if it failed half way.
import fs from "node:fs";
import { test, expect, open, PANEL, DIR, doAction, state, settings, endsSoon } from "./release.mjs";

// a restart is not done in quiet hours (03:00-08:00 by this machine's clock: RELEASE-TEST-PLAN.md)
const QUIET_RESTART = (() => { const h = new Date().getHours(); return h >= 3 && h < 8; })();

// her Settings page: the card by its tag, in her side page's frame
async function settingsPage(page) {
  await open(page);
  const f = page.frameLocator("#ha");
  await f.locator('nav button[data-path="settings"]').click();
  const sec = f.locator('section.page[data-path="settings"]');
  await expect(sec).toHaveClass(/\bon\b/);
  return sec;
}
// a range input set as a person drags it: its value, then its input event (the card shows the number on input)
const slide = (loc, v) => loc.evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
// a duration as her settings give it ("1h30m0s", "90m") in minutes
const minutes = (d) => {
  const m = String(d || "").match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/);
  return m ? (+m[1] || 0) * 60 + (+m[2] || 0) + (+m[3] || 0) / 60 : NaN;
};
// sent: the actions her pages post to her panel while a case runs (each still goes to her panel)
async function record(page) {
  const sent = [];
  await page.route(`${PANEL}/api/do`, (route) => { sent.push(JSON.parse(route.request().postData() || "{}").action); return route.continue(); });
  return sent;
}
const personas = async () => (await state()).facts?.personas || {};
const nina = async () => { const p = await personas(); return (p.list || []).find((x) => x.name === (p.active || "nina")) || {}; };

test.describe("R2 settings: changed and restored through her cards", () => {
  test("do not disturb: the switch, and a time of day it turns on by itself", async ({ page }) => {
    const s0 = (await settings()).dnd;
    expect(s0?.on, "CONTROL: do-not-disturb off before").toBe(false);
    const sent = await record(page);
    try {
      let card = (await settingsPage(page)).locator("nina-settings-card");
      await expect(card.locator(".dndw")).not.toBeChecked();
      await card.locator(".dndw").click();
      await expect.poll(async () => (await settings()).dnd?.on, "her state: on").toBe(true);
      await card.locator(".dndadd").click();
      await expect.poll(async () => (await settings()).dnd?.spans, "her state: the time added")
        .toEqual([...(s0.spans || []), expect.objectContaining({ from: "22:00", to: "07:00" })]);
      // the page opened again draws both
      card = (await settingsPage(page)).locator("nina-settings-card");
      await expect(card.locator(".dndw"), "drawn again: on").toBeChecked();
      // a person's own spans stay (a real Nina's: Pascal's 12:00–07:00, switched off); the added one is the last
      const n0 = (s0.spans || []).length, added = card.locator(".dndspan").nth(n0);
      await expect(card.locator(".dndspan"), "drawn again: the time added").toHaveCount(n0 + 1);
      await expect(added.locator(".from")).toHaveValue("22:00");
      await expect(added.locator(".to")).toHaveValue("07:00");
      // back, by the same controls
      await added.locator(".rm").click();
      await expect.poll(async () => (await settings()).dnd?.spans || [], "her state: the time taken out").toEqual(s0.spans || []);
      await card.locator(".dndw").click();
      await expect.poll(async () => (await settings()).dnd?.on, "her state: off again").toBe(false);
      expect(sent, "the card's actions").toEqual(expect.arrayContaining(["dnd", "dnd_spans"]));
    } finally {
      // as before: her spans as they were (it once set "[]" and wiped Pascal's own, G6 2026-12-19), do-not-disturb off
      await doAction("dnd_spans", JSON.stringify(s0.spans || []));
      await doAction("dnd", "off");
    }
  });

  test("her look and her temperament: Save, then Defaults keeps her look", async ({ page }) => {
    const s0 = await settings();
    const look = (s0.personas || [])[0]?.split(":")[0];
    test.skip(!look, "no artworks for her look on this Nina");
    const w0 = s0.weights[0] === 0.6 ? 0.7 : 0.6;
    const sent = await record(page);
    try {
      let card = (await settingsPage(page)).locator("nina-settings-card");
      await expect(card.locator(".persona"), "her look as loaded").toHaveValue(s0.persona || "auto");
      await card.locator(".persona").selectOption(look);
      await slide(card.locator(".w0"), w0);
      await expect(card.locator(".v0"), "the slider's number").toHaveText(w0.toFixed(2));
      await card.locator(".save").click();
      await expect(card.locator(".msg")).toHaveText("saved");
      await expect.poll(async () => { const s = await settings(); return [s.persona, s.weights?.[0]]; }, "her state").toEqual([look, w0]);
      const s1 = await settings();
      expect(s1.weights.slice(1), "the other weights kept").toEqual(s0.weights.slice(1));
      expect(minutes(s1.min_stay), "a mood holds as before").toBe(minutes(s0.min_stay));
      expect(s1.advantage, "the swing as before").toBe(s0.advantage);
      // the page opened again draws both
      card = (await settingsPage(page)).locator("nina-settings-card");
      await expect(card.locator(".persona"), "drawn again: her look").toHaveValue(look);
      await expect(card.locator(".w0"), "drawn again: the temperament").toHaveValue(String(w0));
      // Defaults: her character's own tuning back; her look kept (CONTROL: the button's own promise)
      await card.locator(".reset").click();
      await expect(card.locator(".msg")).toHaveText("back to her own tuning");
      await expect.poll(async () => (await settings()).weights, "her state: her own tuning").toEqual(s0.weights);
      expect((await settings()).persona, "CONTROL: Defaults keeps her look").toBe(look);
      // her look back to automatic, by the card
      await expect(card.locator(".w0"), "drawn after Defaults").toHaveValue(String(s0.weights[0]));
      await card.locator(".persona").selectOption("auto");
      await card.locator(".save").click();
      await expect(card.locator(".msg")).toHaveText("saved");
      await expect.poll(async () => (await settings()).persona || "auto", "her look automatic again").toBe("auto");
      const s2 = await settings();
      expect(s2.weights, "her weights as before").toEqual(s0.weights);
      expect(minutes(s2.min_stay), "a mood holds as before").toBe(minutes(s0.min_stay));
      expect(sent, "the card's actions").toEqual(expect.arrayContaining(["look", "temperament"]));
    } finally {
      await doAction("temperament", "{}");
      await doAction("look", s0.persona || "");
    }
  });

  test("the sound bubble: + carries her further, − brings it back", async ({ page }) => {
    const b0 = (await state()).prefs?.bubble;
    expect(typeof b0, "her prefs give the bubble").toBe("number");
    const sent = await record(page);
    try {
      let card = (await settingsPage(page)).locator("nina-bubble-card");
      await expect(card.locator(".r"), "drawn: its size").toContainText(`${b0.toFixed(1)} m`);
      // at her farthest (a calibrated bubble's limit: Pascal's 2.56 m, 2026-12-19) + has nowhere to go: − first, then +
      await card.locator(".plus").click();
      await new Promise((r) => setTimeout(r, 1500));
      const atMax = Math.abs((await state()).prefs?.bubble - b0) < 0.01;
      test.info().annotations.push({ type: "bubble", description: `${b0} m${atMax ? ": her farthest, so − then +" : ""}` });
      const [there, back] = atMax ? [".minus", ".plus"] : [".plus", ".minus"];
      if (atMax) await card.locator(there).click();
      await expect.poll(async () => (await state()).prefs?.bubble, `her prefs: ${atMax ? "nearer" : "further"}`)[atMax ? "toBeLessThan" : "toBeGreaterThan"](b0);
      const b1 = (await state()).prefs.bubble;
      card = (await settingsPage(page)).locator("nina-bubble-card");
      await expect(card.locator(".r"), "drawn again: the new size").toContainText(`${b1.toFixed(1)} m`);
      await card.locator(back).click();
      await expect.poll(async () => Math.abs((await state()).prefs?.bubble - b0), "her prefs: as before").toBeLessThan(0.01);
      expect(sent, "the card's actions").toEqual(expect.arrayContaining(["louder", "quieter"]));
    } finally {
      for (let i = 0; i < 3 && (await state()).prefs?.bubble > b0 + 0.01; i++) await doAction("quieter");
      for (let i = 0; i < 3 && (await state()).prefs?.bubble < b0 - 0.01; i++) await doAction("louder");
    }
  });

  test("the sound bubble's distance: Save keeps a point, Reset forgets the points", async ({ page }) => {
    const p0 = (await state()).prefs || {};
    test.skip((p0.bubble_points || []).length > 0, "her bubble is calibrated already: Reset would forget a person's points");
    const sent = await record(page);
    try {
      const card = (await settingsPage(page)).locator("nina-bubble-card");
      await card.locator(".d").fill("2.5");
      await card.locator(".here").click();
      await expect(card.locator(".msg")).toHaveText("saved");
      await expect.poll(async () => (await state()).prefs?.bubble_points, "her prefs: the point kept").toEqual([[2.5, expect.any(Number)]]);
      expect((await state()).prefs.bubble, "the bubble at the point").toBe(2.5);
      await card.locator(".reset").click();
      await expect.poll(async () => (await state()).prefs?.bubble_points || [], "her prefs: no points").toEqual([]);
      expect((await state()).prefs.bubble_slope, "the slope as uncalibrated").toBe(p0.bubble_slope);
      expect(sent, "the card's actions").toEqual(expect.arrayContaining(["bubble_here", "bubble_reset"]));
    } finally {
      if ((await state()).prefs?.bubble_points?.length) await doAction("bubble_reset");
      await fetch(PANEL + "/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bubble: p0.bubble }) });
    }
  });

  test("who is here: her voice, and her mood held where she has moods", async ({ page }) => {
    const p0 = await nina();
    const ps = await personas();
    const voice = (ps.voices || []).find((v) => v !== p0.voice && v !== p0.alternative);
    test.skip(!voice, "no other voice offered on this Nina");
    const named = (ps.list || []).filter((p) => p.name !== p0.name).map((p) => p.name);
    test.info().annotations.push({ type: "who is here", description: named.length ? `others listed: ${named.join(", ")}` :
      "she alone is listed: switching to another persona is not tried here (a persona plugin installed: R5's)" });
    const sent = await record(page);
    try {
      let card = (await settingsPage(page)).locator("nina-persona-card");
      await expect(card.locator(".who"), "who is here, as loaded").toHaveValue(p0.name);
      await card.locator(".pvoice").selectOption(voice);
      await expect(card.locator(".pmsg")).toHaveText("her voice kept");
      await expect.poll(async () => (await nina()).chosen_voice, "her state: the voice chosen").toBe(voice);
      const mood = (p0.moods || [])[0];
      if (mood) {
        await card.locator(".hold").selectOption(mood);
        await expect(card.locator(".pmsg")).toHaveText("her mood held, kept");
        await expect.poll(async () => (await nina()).hold, "her state: the mood held").toBe(mood);
      } else test.info().annotations.push({ type: "hold", description: `${p0.name} has no moods to hold: only "follow her days" offered` });
      card = (await settingsPage(page)).locator("nina-persona-card");
      await expect(card.locator(".pvoice"), "drawn again: the voice").toHaveValue(voice);
      if (mood) await expect(card.locator(".hold"), "drawn again: the mood held").toHaveValue(mood);
      // back, by the same controls: her own voice (the option " "), following her days ("")
      await card.locator(".pvoice").selectOption(" ");
      await expect.poll(async () => (await nina()).chosen_voice || "", "her own voice again").toBe(p0.chosen_voice || "");
      if (mood) {
        await card.locator(".hold").selectOption("");
        await expect.poll(async () => (await nina()).hold || "", "she follows her days again").toBe(p0.hold || "");
      }
      expect(sent, "the card's actions").toEqual(expect.arrayContaining(mood ? ["persona_voice", "persona_hold"] : ["persona_voice"]));
    } finally {
      await doAction("persona_voice", `${p0.name} ${p0.chosen_voice || ""}`);
      await doAction("persona_hold", `${p0.name} ${p0.hold || ""}`);
    }
  });

  test("her answering switch on her chat card", async ({ page }) => {
    const sent = await record(page);
    await open(page);
    const tab = page.frameLocator("#ha").locator('nav button[data-path="communication"]');
    test.skip(!(await tab.count()), "no Communication page: no plugin on this Nina provides messaging (its switch is on that card)");
    await tab.click();
    const sw = page.frameLocator("#ha").locator('section.page[data-path="communication"] nina-chat-card .sw input');
    test.skip(!(await sw.isVisible()), "her chat card shows no answering switch: its channel has none");
    const was = await sw.isChecked();
    try {
      await sw.click();
      await expect(sw).toBeChecked({ checked: !was });
      await page.reload();
      await open(page);
      await tab.click();
      await expect(sw, "drawn again").toBeChecked({ checked: !was });
      await sw.click();
      await expect(sw, "back").toBeChecked({ checked: was });
      expect(sent, "the card's action").toEqual(expect.arrayContaining(["chat_set"]));
    } finally {
      if ((await sw.isChecked().catch(() => was)) !== was) await sw.click().catch(() => {});
    }
  });

  test("her memory: Back up now, a change, Restore, and her next start brings the copy back", async ({ page }) => {
    test.skip(QUIET_RESTART, "a restore takes her restart: none from 03:00 to 08:00 (this machine's clock)");
    const s0 = await settings();
    test.skip(!Array.isArray(s0.backups), "no backups in her config");
    expect(s0.dnd?.on, "CONTROL: do-not-disturb off before").toBe(false);
    const newest = (bs) => [...(bs || [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    const was = newest(s0.backups);
    const pid = () => (DIR ? fs.readFileSync(`${DIR}/nina.pid`, "utf8").trim() : "");
    const sent = await record(page);
    try {
      const card = (await settingsPage(page)).locator("nina-backups-card");
      await card.locator(".now").click();
      await expect(card.locator(".msg")).toHaveText("copied");
      await expect.poll(async () => Date.parse(newest((await settings()).backups)?.at || 0), "her state: a newer copy")
        .toBeGreaterThan(was ? Date.parse(was.at) : 0);
      const copy = newest((await settings()).backups);
      // a change after the copy, by her settings card's switch
      await (await settingsPage(page)).locator("nina-settings-card .dndw").click();
      await expect.poll(async () => (await settings()).dnd?.on, "changed after the copy").toBe(true);
      // Restore, on the copy's row (its date as the card draws it; the newest is the card's first row)
      const backups = (await settingsPage(page)).locator("nina-backups-card");
      const rows = backups.locator(".bl .b");
      await expect(rows).toHaveCount((await settings()).backups.length);
      const at = await page.frameLocator("#ha").locator("body").evaluate((_, iso) =>
        new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }), copy.at);
      const row = rows.filter({ hasText: at }).first();
      await row.locator("button").click();
      await expect(backups.locator(".msg")).toHaveText(`restored at her next start: ${at}`);
      // CONTROL: nothing restored before her next start
      expect((await settings()).dnd?.on, "CONTROL: before her start the change stands").toBe(true);
      await expect(backups.locator(".rst"), "Restart her offered").toBeVisible();
      const pid0 = pid(), down = endsSoon(90_000);
      await new Promise((r) => setTimeout(r, 500)); // her stream open before she is asked
      await backups.locator(".rst").click();
      expect(await down, "she did not start again: her event stream never ended").toBe(true);
      await expect.poll(async () => { try { return !!(await settings()).dnd; } catch { return false; } },
        { message: "her panel back", timeout: 120_000, intervals: [2000] }).toBe(true);
      if (DIR) expect(pid(), "she did not start again: her pid is the same").not.toBe(pid0);
      expect((await settings()).dnd?.on, "her memory as at the copy: do-not-disturb off").toBe(false);
      expect(sent, "the cards' actions").toEqual(expect.arrayContaining(["backup_now", "dnd", "backup_restore", "plugin_restart"]));
    } finally {
      await doAction("dnd", "off").catch(() => {});
    }
  });
});
