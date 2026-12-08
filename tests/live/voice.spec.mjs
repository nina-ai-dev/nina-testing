// Her ears, live: a recording said to her through a remote screen (Chromium's microphone is the WAV; her panel's
// /api/audio takes it as a terminal's microphone, in place of the room's), and what she made of it, from her own
// events: her wake word, her transcript. Her voice goes to that screen (its voice switched on first): nothing is
// played in the room. She is sent back to sleep after each.
//
// It talks to her for real (her wake word, her ears, a reply from her model): only with NINA_VOICE=1, and to an isolated
// Nina (NINA_VOICE_PANEL, default http://127.0.0.1:18872: nina-live scripts/harness/office.sh with WAKE=local), never
// the house's unless named:
//   DIR=~/nina-harness/voice PANEL_PORT=18872 MPD_PORT=6612 WAKE=local METIS_LANG_DIR=… office.sh prepare && … start
//   NINA_VOICE=1 npm run test:live -- voice
import { test as base, expect, VOICE_PANEL as PANEL, listen as listen0, state as state0, doAction as do0 } from "./live.mjs";

const test = base.extend({ panelUrl: PANEL });
const listen = () => listen0(PANEL), state = () => state0(PANEL), doAction = (a, arg = "") => do0(a, arg, PANEL);
import { mic, readWav } from "../audio.mjs";

test.skip(!process.env.NINA_VOICE, "talks to her for real: NINA_VOICE=1");
test.beforeAll(async () => {
  const up = await fetch(PANEL + "/api/state").then((r) => r.ok).catch(() => false);
  test.skip(!up, `no Nina at ${PANEL}: start the voice harness (office.sh, WAKE=local), or NINA_VOICE_PANEL`);
});
test.describe.configure({ mode: "serial" }); // one terminal at a time: she takes turns

const awake = (ev) => ev.evs().some((e) => e.ev === "attention" && e.awake === true) || ev.got.some((g) => g.kind === "status" && g.data.awake);

// her remote screen, its voice then its microphone on (the recording starts playing when the microphone opens)
async function say(page) {
  await page.goto(PANEL + "/nina/shell.html?parallax=0&remote");
  const card = page.locator("nina-card");
  await expect(card.locator(".top .state")).toHaveText(/./);
  await card.locator('button[data-p="voice"]').click();
  await card.locator('button[data-p="mic"]').click();
  return card;
}

// the screen's microphone off; her reply goes on to this screen (its voice still on) until she is quiet; then she sleeps,
// and only then its voice off: her voice never falls back to the room's speakers (the first run, 2026-12-08 21:31:
// the voice switched off before her reply, three "It is…" in the room)
async function rest(page) {
  const card = page.locator("nina-card"), sw = (p) => card.locator(`button[data-p="${p}"]`);
  const on = (p) => sw(p).evaluate((e) => e.classList.contains("on")).catch(() => false);
  if (await on("mic")) await sw("mic").click();
  let quiet = 0;
  for (let i = 0; i < 60 && quiet < 3; i++) { // quiet for 1.5 s, at most 30 s
    const s = (await state()).status;
    quiet = s.replying || s.speaking || s.pending ? 0 : quiet + 1;
    await page.waitForTimeout(500);
  }
  await doAction("sleep");
  await page.waitForTimeout(500);
  if (await on("voice")) await sw("voice").click();
  await page.waitForTimeout(500);
}

test.beforeEach(async () => {
  const s = await state();
  test.skip(s.status.awake, "she is awake (someone may be talking to her): not now");
});

for (const file of ["speech/hey-nina-what-time-slt.wav", "speech/hey-nina-what-time-bdl.wav", "speech/hey-nina-what-time-noisy.wav"]) {
  test.describe(file, () => {
    test.use(mic(file));
    test("wakes her and is heard", async ({ page }) => {
      test.setTimeout(60_000);
      const ev = await listen();
      try {
        const t0 = Date.now();
        await say(page);
        await expect.poll(() => awake(ev), { timeout: 15_000, message: "her wake word took her name" }).toBe(true);
        const woke = ev.got.find((g) => (g.kind === "ev" && g.data.ev === "attention" && g.data.awake) || (g.kind === "status" && g.data.awake));
        await expect.poll(() => ev.evs().filter((e) => (e.ev === "heard" || e.ev === "turn") && /what time/i.test(e.text || "")).length,
          { timeout: 20_000, message: "her ears heard the request" }).toBeGreaterThan(0);
        const heard = ev.evs().find((e) => e.ev === "turn" && /what time/i.test(e.text || ""))
          || ev.evs().find((e) => e.ev === "heard" && /what time/i.test(e.text || ""));
        test.info().annotations.push({ type: "heard", description: `${heard?.text} (awake ${woke ? woke.at - t0 : "?"} ms after the mic opened)` });
      } finally {
        await rest(page);
        ev.stop();
      }
    });
  });
}

for (const file of ["negative/meeting-bdl.wav", "negative/pink-noise.wav"]) {
  test.describe(file, () => {
    test.use(mic(file));
    test("does not wake her", async ({ page }) => {
      test.setTimeout(30_000);
      const ev = await listen();
      try {
        await say(page);
        const secs = readWav(file).pcm.length / 16000;
        await page.waitForTimeout((secs + 3) * 1000);
        expect(awake(ev), "awake for words not for her").toBe(false);
      } finally {
        await rest(page);
        ev.stop();
      }
    });
  });
}
