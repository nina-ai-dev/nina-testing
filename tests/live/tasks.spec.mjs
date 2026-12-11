// Her voice hands a question about the person's own things to her tasks (delegate, or home_escalate where her config
// has escalate), never to the web (nina-controller, 2026-12-11: on Pascal, asked for her Google Drive documents, her
// voice searched the web and said it could not see Drive; nina-live f94c6de). The words she reads are tested in
// nina-live app/adapter_test.go; this asks the running Nina, whose model decides.
//
// It talks to her for real (a reply from her model, and the question and its note stay in her conversation): only with
// NINA_TALK=1, and only with the Google plugin installed. Her voice is off while it runs (no sound from her, day or
// night) and put back as it was once her note has come; she is asleep after it, as she was before.
//   NINA_TALK=1 npm run test:live -- tasks
import { test, expect, listen, state, doAction, PANEL } from "./live.mjs";

test.skip(!process.env.NINA_TALK, "talks to her for real: NINA_TALK=1");
test.describe.configure({ mode: "serial" });

const prefs = (p) => fetch(PANEL + "/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) }).then((r) => r.json());
const installed = (s, name) => (s.facts?.settings?.market?.installed || []).some((p) => p.name === name);
const conversation = () => fetch(PANEL + "/api/conversation").then((r) => r.json());

test("a question about the person's Drive documents is a task, not a web search", async () => {
  const s = await state();
  test.skip(!installed(s, "google-services"), "no Google plugin here");
  test.skip(s.status.awake, "she is awake (someone may be talking to her): not now");
  const voice = s.prefs.voice, ev = await listen();
  await prefs({ voice: false });
  try {
    const before = (await conversation()).length;
    expect((await doAction("type", "Find my Google Drive documents about the invoices")).error).toBeUndefined();
    // her answer to the line, then the task's note (a task can take a minute)
    await expect.poll(async () => (await conversation()).slice(before).filter((t) => t.ev === "turn" && t.note).length,
      { timeout: 120_000, intervals: [2000], message: "her task's note" }).toBeGreaterThan(0);
    const turns = (await conversation()).slice(before);
    const tools = ev.evs("tool").map((t) => t.name);
    expect(tools, "never the web").not.toContain("web_search");
    const first = turns.find((t) => t.ev === "reply_done");
    // the hand-over: the tool's own event, or (a stream without tool events) delegate's answer as her first reply
    expect(tools.some((n) => n === "delegate" || n === "home_escalate") || /result will come as a note/.test(first?.said || ""),
      `handed to her tasks (tools: ${tools.join(", ") || "none seen"}; first reply: ${first?.said})`).toBe(true);
    expect(turns.filter((t) => t.ev === "reply_done").every((t) => !t.audio), "nothing said aloud").toBe(true);
  } finally {
    await doAction("sleep");
    await new Promise((r) => setTimeout(r, 1500));
    await prefs({ voice });
    ev.stop();
  }
});
