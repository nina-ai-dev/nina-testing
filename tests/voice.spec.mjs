// Her voice on a remote screen (her screen away from her: a phone, a tablet; ?remote): this device's microphone up to
// her panel and her voice down (nina-presenter.js remote, her panel's /api/audio). Chromium's microphone is a recording
// (audio/), so what reached the fake panel is compared with it.
import { test, expect } from "./nina.mjs";
import { mic, readWav, samples, envelope, likeness, tone } from "./audio.mjs";

const RATE = 16000, FRAME = 640; // 20 ms of s16le mono at 16 kHz

// her mic button on a remote screen, and her panel's socket taking it
async function micOn(nina, panel) {
  await nina.open("remote");
  await nina.connected();
  await nina.card.locator('button[data-p="mic"]').click();
  await expect.poll(() => panel.audio.last?.texts.some((t) => t.mic === true), { message: "the socket told mic on" }).toBe(true);
  return panel.audio.last;
}

test.describe("a request said to her remote screen", () => {
  const FILE = "speech/hey-nina-what-time-slt.wav";
  test.use(mic(FILE));

  test("reaches her panel whole: 20 ms frames at 16 kHz, the recording's sound", async ({ nina, panel }) => {
    const s = await micOn(nina, panel);
    const want = readWav(FILE), secs = want.pcm.length / want.rate;
    await expect.poll(() => s.frames.length, { timeout: (secs + 4) * 1000, message: "the recording's length in frames" })
      .toBeGreaterThanOrEqual(Math.ceil((secs + 0.5) * 50));
    expect(new Set(s.frames), "every frame 20 ms").toEqual(new Set([FRAME]));
    // paced as a microphone: ~50 frames a second
    const rate = s.frames.length / ((Date.now() - s.at) / 1000);
    expect(rate).toBeGreaterThan(35);
    expect(rate).toBeLessThan(65);
    // the sound is the recording's (its level over time; the browser's own echo cancelling and gain change the samples)
    const got = envelope(samples(s.pcm()), RATE), ref = envelope(want.pcm, want.rate);
    const { r, shift } = likeness(ref, got);
    test.info().annotations.push({ type: "likeness", description: `r ${r.toFixed(3)} at ${shift * 20} ms` });
    expect(r, "what arrived sounds like the recording").toBeGreaterThan(0.8);
    // CONTROL: another recording is not alike (the measure tells them apart)
    const other = readWav("negative/meeting-bdl.wav"), c = likeness(envelope(other.pcm, other.rate).slice(0, ref.length), got);
    test.info().annotations.push({ type: "control", description: `another recording: r ${c.r.toFixed(3)}` });
    expect(c.r, "another recording").toBeLessThan(r - 0.2);
  });

  test("mic off: the socket told, and no more sound sent", async ({ page, nina, panel }) => {
    const s = await micOn(nina, panel);
    await expect.poll(() => s.frames.length).toBeGreaterThan(25);
    await nina.card.locator('button[data-p="mic"]').click();
    await expect.poll(() => s.texts.at(-1)).toEqual({ mic: false, voice: false });
    const n = s.frames.length;
    await page.waitForTimeout(500);
    expect(s.frames.length, "frames after mic off").toBeLessThanOrEqual(n + 1);
    await expect.poll(() => s.open, { message: "the socket closed (nothing asked of her)" }).toBe(false);
  });
});

test.describe("silence on her remote screen", () => {
  test.use(mic("negative/silence.wav"));

  test("is sent as silence", async ({ nina, panel }) => {
    const s = await micOn(nina, panel);
    await expect.poll(() => s.frames.length, { timeout: 6000 }).toBeGreaterThanOrEqual(100);
    const peak = Math.max(...envelope(samples(s.pcm()), RATE));
    expect(peak, "no level from a silent microphone").toBeLessThan(100);
  });
});

test.describe("her voice on her remote screen", () => {
  test.use(mic("negative/silence.wav"));

  // the presenter's remote (nina-presenter.js), the module her card uses
  const remote = (page) => page.evaluate(async () => {
    const { remote: r } = await import("/nina/nina-presenter.js");
    return { voice: r.voice, playing: r.srcs.size, ahead: r.ctx ? r.next - r.ctx.currentTime : 0, hold: r.hold || null };
  });

  test("plays what she says, and stops at a cut", async ({ page, nina, panel }) => {
    await nina.open("remote");
    await nina.connected();
    await nina.card.locator('button[data-p="voice"]').click();
    await expect.poll(() => panel.audio.last?.texts.at(-1)).toEqual({ mic: false, voice: true });
    panel.audio.speak(tone(1.0));
    panel.audio.speak(tone(1.0, 550));
    await expect.poll(async () => (await remote(page)).playing, { message: "her voice queued to play" }).toBe(2);
    expect((await remote(page)).ahead, "two seconds of her voice ahead").toBeGreaterThan(1.5);
    panel.audio.tell({ cut: true });
    await expect.poll(async () => (await remote(page)).playing, { message: "her voice cut" }).toBe(0);
  });

  test("waits its turn: busy with its place in line, then hers", async ({ page, nina, panel }) => {
    await nina.open("remote");
    await nina.connected();
    await nina.card.locator('button[data-p="voice"]').click();
    await expect.poll(() => panel.audio.last?.texts.at(-1)).toEqual({ mic: false, voice: true });
    const line = nina.card.locator(".top .state"), hint = nina.card.locator(".hint");
    panel.audio.tell({ hold: true, pos: 2 });
    await expect(line).toHaveText("busy · 2 in line");
    await expect(hint).toHaveText(/talking with someone else/);
    panel.audio.tell({ hold: true, pos: 1 });
    await expect(line).toHaveText("busy · you are next");
    panel.audio.tell({ floor: true });
    await expect(line).toHaveText("asleep");
    await expect(hint).not.toHaveText(/talking with someone else/);
  });
});
