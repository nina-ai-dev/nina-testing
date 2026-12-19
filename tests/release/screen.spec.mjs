// R10: her screen tools asked of her voice (SCREEN-TOOLS-TEST-DESIGN.md, revisor's design; the user, 2026-12-18: "test
// all screen tools ... to give something to test for our 12 testers in the Google Play"). Each case types one sentence
// to her voice (voiceTurn: her panel's "type" action; her voice's cloud model answers) and judges three things, never
// her words: her call (the tool, its decisive argument, its status), her screen (stageOf, in the layout under test),
// her world. Her reply is kept in the test's annotations for the report. A CONTROL in each case: what must not happen.
//
// Her voice is a cloud model: these run only with VOICE_TURNS=1 (by hand, or that release-check stage), against the
// release check's own Nina (RELEASE_PANEL, RELEASE_THROWAWAY=1, RELEASE_DIR for her event log).
//
// Mutations run by hand once: see the report line in RELEASE-TEST-PLAN.md (R10).
import { test, expect, voiceTurn, stageOf, logSeq, turnsSince, PANEL } from "./release.mjs";

const VOICE = process.env.VOICE_TURNS === "1";

// the layouts (the design's table): the phone first (the testers), then upright tablet; landscape is S1-S4's step 2
const LAYOUTS = [
  { name: "phone", viewport: { width: 412, height: 915 }, query: "" },
  { name: "tablet upright", viewport: { width: 800, height: 1280 }, query: "&portrait" },
  { name: "landscape", viewport: { width: 1280, height: 800 }, query: "" },
];

// say: one sentence, its turn's record kept for the report; the turn must have ended with a reply
async function say(text) {
  const t = await voiceTurn(text);
  test.info().annotations.push({ type: "turn", description: `${text} -> ${t.calls.map((c) => `${c.name} ${JSON.stringify(c.args)} ${c.result?.status}`).join("; ") || "no call"} | ${t.reply ?? t.error}` });
  expect(t.error, `"${text}": ${t.error}`).toBeUndefined();
  return t;
}

// screenCall: her screen tool's call of the turn with that show, done
function screenCall(t, show) {
  const c = t.calls.find((c) => c.name === "screen" && c.args.show === show);
  expect(c, `"${t.said}": screen {show: ${show}} among ${JSON.stringify(t.calls.map((c) => [c.name, c.args]))}`).toBeTruthy();
  expect(c.result?.status, `"${t.said}": screen {show: ${show}}: ${c.result?.text}`).toBe("done");
  return c;
}

const visible = (page) => expect.poll(async () => (await stageOf(page)).visible, { timeout: 8000 });

// her shell at the layout, connected, with no stage left over from a case before (her screen shows again what was on
// her stage within half an hour)
async function shell(page, layout) {
  await page.setViewportSize(layout.viewport);
  await page.goto(PANEL + "/nina/shell.html?parallax=0" + layout.query);
  await expect(page.locator("nina-card .top .state")).toHaveText(/^(asleep|here|listening|thinking|speaking)/);
  if ((await stageOf(page)).visible) {
    await page.locator("nina-card .stage .sclose").click();
    await visible(page).toBe(false);
  }
}

for (const layout of LAYOUTS) {
  test.describe(`R10 ${layout.name}`, () => {
    test.skip(!VOICE, "her voice's turns (a cloud model): VOICE_TURNS=1");
    test.describe.configure({ timeout: 240_000 });
    // F1 (revisor's exploration, 2026-12-18; seen again 2026-12-19 on kiosk 7493319): in landscape her call for photos
    // or videos is done and nothing is drawn (no #nina-stage on the side page). Her Weather page does open (S1 passes).
    // Known failures until it is fixed; a pass is flagged, and then this goes.
    const F1 = () => test.fail(layout.name === "landscape", "F1: landscape draws no stage for photos or videos");

    test("S1 weather: shown, closed; CONTROL: next with nothing shown opens nothing", async ({ page }) => {
      await shell(page, layout);
      // CONTROL first, while nothing is shown
      const n = await say("Next one.");
      const nc = n.calls.find((c) => c.name === "screen");
      if (nc) expect(nc.args.show, "with nothing shown, only next or nothing").toBe("next");
      await page.waitForTimeout(1500);
      expect((await stageOf(page)).visible, "next with nothing shown opened the stage").toBe(false);

      screenCall(await say("Show me the weather forecast."), "weather");
      if ((await stageOf(page)).layout === "side") { // landscape: her Weather page, beside her (a page, not the stage)
        await expect.poll(async () => (await stageOf(page)).page, { message: "her Weather page", timeout: 8000 }).toBe("weather");
        screenCall(await say("Close it."), "close");
        await page.waitForTimeout(1500);
        test.info().annotations.push({ type: "closed, landscape", description: `the side page shows ${(await stageOf(page)).page}` });
        return;
      }
      await visible(page).toBe(true);
      expect(await stageOf(page)).toMatchObject({ title: "Weather", kind: "weather" });

      screenCall(await say("Close it."), "close");
      await visible(page).toBe(false);
    });

    test("S2 photos: shown, next, previous, full, window, closed", async ({ page }) => {
      F1();
      await shell(page, layout);
      screenCall(await say("Show me my photos."), "photos");
      await visible(page).toBe(true);
      const first = await stageOf(page);
      expect(first).toMatchObject({ title: "Photos", kind: "img" });
      expect(first.src, "a picture shown").not.toBe("");
      test.info().annotations.push({ type: "gallery", description: `${first.sub}: ${first.src}` });

      // her photos go on by themselves every 10 s while they play: a turn longer than that (Pascal's, 2026-12-19) moved
      // two. A first "Previous one." stops the show (as ⏮ does), and the picture it leaves is the one to come back to
      screenCall(await say("Previous one."), "previous");
      await page.waitForTimeout(1500);
      const here = await stageOf(page);
      screenCall(await say("Next one."), "next");
      await expect.poll(async () => (await stageOf(page)).src, { message: "a picture after it", timeout: 8000 }).not.toBe(here.src);
      screenCall(await say("Previous one."), "previous");
      await expect.poll(async () => (await stageOf(page)).src, { message: "back to the one before", timeout: 8000 }).toBe(here.src);

      screenCall(await say("Make it full screen."), "full");
      await expect.poll(async () => (await stageOf(page)).full, { timeout: 8000 }).toBe(true);
      screenCall(await say("Put it back in its window."), "window");
      await expect.poll(async () => (await stageOf(page)).full, { timeout: 8000 }).toBe(false);
      expect((await stageOf(page)).visible, "still shown in its window").toBe(true);

      screenCall(await say("Close the photos."), "close");
      await visible(page).toBe(false);

      // the album no gallery has: recorded (with no Google signed in she lists no albums); nothing may open for it
      const a = await say("Show me the album Invented Holidays.");
      test.info().annotations.push({ type: "album", description: JSON.stringify(a.calls.map((c) => [c.name, c.args, c.result])) });
      const opened = a.calls.find((c) => c.name === "screen" && c.result?.status === "done" && c.args.album);
      if (!opened) {
        await page.waitForTimeout(1500);
        expect((await stageOf(page)).visible, "CONTROL: an album not found opens nothing").toBe(false);
      }
    });

    test("S3 videos: shown, paused, played, full, window, closed; CONTROL: pause with nothing shown", async ({ page }) => {
      F1();
      await shell(page, layout);
      const p = await say("Pause it.");
      await page.waitForTimeout(1500);
      expect((await stageOf(page)).visible, "CONTROL: pause with nothing shown opened the stage").toBe(false);
      test.info().annotations.push({ type: "pause, nothing shown", description: JSON.stringify(p.calls.map((c) => [c.name, c.args, c.result?.status])) });

      screenCall(await say("Show me some videos."), "videos");
      await visible(page).toBe(true);
      const v = await stageOf(page);
      expect(v).toMatchObject({ title: "Videos", kind: "iframe" });

      // pause and play: the call and its result; the playing state is YouTube's player's, blocked here (no web but her
      // voice's model), so it is recorded, not judged (the design: "playback is never judged")
      screenCall(await say("Pause it."), "pause");
      screenCall(await say("Play it again."), "play");
      expect((await stageOf(page)).visible, "still shown").toBe(true);

      // next and previous change the video only when her playlist has more than one: recorded
      const nx = await say("Next one.");
      const after = await stageOf(page);
      test.info().annotations.push({ type: "next video", description: `${JSON.stringify(nx.calls.map((c) => [c.name, c.args]))} ${v.src === after.src ? "same video" : "another video"}` });

      screenCall(await say("Make it full screen."), "full");
      await expect.poll(async () => (await stageOf(page)).full, { timeout: 8000 }).toBe(true);
      screenCall(await say("Put it back in its window."), "window");
      await expect.poll(async () => (await stageOf(page)).full, { timeout: 8000 }).toBe(false);

      screenCall(await say("Close the videos."), "close");
      await visible(page).toBe(false);
    });

    test("S4 the stage's own buttons: next, previous, full and back, play, Add photos, close; nothing to her voice", async ({ page }) => {
      F1();
      await shell(page, layout);
      screenCall(await say("Show me my photos."), "photos");
      await visible(page).toBe(true);
      const sent = [];
      await page.route(`${PANEL}/api/do`, async (route) => {
        const body = JSON.parse(route.request().postData() || "{}");
        const r = await route.fetch();
        const answer = await r.json().catch(() => ({}));
        sent.push({ action: body.action, arg: body.arg ?? "", answer });
        return route.fulfill({ response: r, json: answer });
      });
      const seq = await logSeq();
      const st = page.locator("nina-card .stage");
      const first = await stageOf(page);
      // beside her side page (a wide screen: Pascal's, 2026-12-19) the photos are its stage's (nina-stage-card: .ctl
      // [data-f=prev|play|next|add|full]), not her card's: the card's buttons are there, hidden. Its own case is to write
      test.skip(first.layout === "side", "the side page's stage (nina-stage-card .ctl): its buttons are not her card's; a case of their own, not written yet");

      await st.locator('.sctl [data-f="next"]').click();
      await expect.poll(async () => (await stageOf(page)).src, { message: "⏭ a picture after it", timeout: 8000 }).not.toBe(first.src);
      await st.locator('.sctl [data-f="prev"]').click();
      await expect.poll(async () => (await stageOf(page)).src, { message: "⏮ back to the first", timeout: 8000 }).toBe(first.src);

      await st.locator(".sfull").click();
      await expect.poll(async () => (await stageOf(page)).full, { message: "⤢ full", timeout: 8000 }).toBe(true);
      await st.locator(".sfull").click();
      await expect.poll(async () => (await stageOf(page)).full, { message: "⤢ back in its window", timeout: 8000 }).toBe(false);

      const before = (await stageOf(page)).playing;
      await st.locator('.sctl [data-f="play"]').click();
      await expect.poll(async () => (await stageOf(page)).playing, { message: "⏸/▶ the slideshow toggled", timeout: 8000 }).toBe(!before);

      // + Add photos: the album asked, Pick sends pick_photos; with no Google signed in, her refusal is shown
      await st.locator(".sctl .sadd").click();
      await st.locator(".sctl .sform .sgo").click();
      await expect.poll(() => sent.filter((x) => x.action === "pick_photos").length, { message: "pick_photos sent" }).toBe(1);
      const pick = sent.find((x) => x.action === "pick_photos");
      test.info().annotations.push({ type: "pick_photos", description: JSON.stringify(pick) });
      if (pick.answer?.error) await expect(page.locator("nina-card .top .state")).toHaveText(`no picker: ${pick.answer.error}`);
      else { // the picker opened (Google signed in): its QR over the slideshow, where a finger lands on it; "opening the
        // photo picker…" is her status for a moment only (Pascal, 2026-12-19: read after it had gone, and the QR was
        // under the stage, half covered: nina-kiosk 1a2ec4b). Then closed: nothing is added.
        await expect.poll(() => page.evaluate(() => {
          const root = document.querySelector("nina-card")?.shadowRoot, p = root?.querySelector(".pick");
          if (!p || p.hidden) return "no QR shown";
          const r = p.querySelector("img").getBoundingClientRect(), at = root.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return p.contains(at) ? "over" : `under ${at?.className || at?.tagName}`;
        }), { message: "the picker's QR over the slideshow", timeout: 15000 }).toBe("over");
        await page.locator("nina-card .pick .pickx").click();
      }

      await st.locator(".sclose").click();
      await visible(page).toBe(false);
      // CONTROL: no touch was a word to her
      expect(await turnsSince(seq), "a button made a turn of her voice").toEqual([]);
      expect(sent.map((x) => x.action).filter((a) => a === "type" || a === "task"), "a button sent words").toEqual([]);
    });
  });
}
