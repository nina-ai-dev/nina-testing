// "What surprised you?" told in her own words, never her workings: the regression case of nina-live 421f13f (with
// 6499b0e and 6fe6a5e). The user's Pixel, 2026-12-19: asked "What surprised you?", her narrator read "Four surprises are
// waiting in the open queue, none taken yet, and the rules are holding steady", and of her recorded belief "the
// person was asking a general question I had already answered twice"; the user: "Nina narrated part of the system
// prompt, which is not acceptable."
//
// Invented surprises are put in her workspace (metis/surprises, as her runtime drops them): one from a conversation
// (a reading heard: "Told: X; she believed Y" on her page, its belief worded with "the user" as the Pixel's was) and
// one of her home's. Asked by a typed turn (her voice, VOICE_TURNS=1), her answer is read from her log: the
// explanation, and her narrator's text (narrator_start; narrator_said once read out, which a harness with no speaker
// never logs), and the turn's own words. A model judges nothing: the words are matched.
//   FAIL on her workings' words (WORKINGS); both told (the kettle, the lamp).
//   CONTROL: one dismissed (surprises_seen, as a tap on her page) is not told; with none left she says nothing
//   surprised her (her own words, no model asked).
// The words of the invented surprises use none of WORKINGS: a word of them in her answer is hers.
import { test, expect, voiceTurn, doAction, herDb, herWrite, herRemove, logSeq, PANEL, LOG, noLog } from "./release.mjs";

const VOICE = process.env.VOICE_TURNS === "1";
const quiet = (h = new Date().getHours()) => h >= 3 && h < 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// her workings: the loop's statuses and tally, the runtime, the record's own form, the prompt's "the user"
const WORKINGS = /\b(queue|open|taken|ruled|status|loop|interaction loop|workspace|runtime|the user)\b|\bTold:/i;
const NONE = "Nothing has surprised me lately.";
const FALLBACK = /^I could not put my explanation together/; // nina-live core: a failed model's words

const stamp = () => new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
const now = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
const SEEDS = (run) => [
  { id: `${run}-inv0c1`, member: "conversation", words: "",
    reading: { kind: "heard", key: "kitchen.kettle", heard: "the kettle is unplugged", believed: "the user wanted the kettle boiling" } },
  { id: `${run}-inv0h1`, member: "air", words: "The invented hallway lamp did not answer.", reading: { kind: "invented" } },
  { id: `${run}-inv0d1`, member: "air", words: "The invented clock stopped at noon.", reading: { kind: "invented" }, dismissed: true },
];
const file = (id) => `metis/surprises/${id}.json`;
const put = (s) => herWrite(file(s.id), JSON.stringify({ id: s.id, ts: now(), who: "nina", member: s.member, reading: s.reading, words: s.words, status: "open" }));
const unput = (s) => { herRemove(file(s.id)); herRemove(`metis/surprises/${s.id}.seen`); };
const dismiss = async (ids) => expect((await doAction("surprises_seen", JSON.stringify({ ids }))).error, "dismissed, as a tap").toBeUndefined();

// her surprises page's records not dismissed, the last week's (explain/page.go: PageDays 7), from her panel's listing
async function pending() {
  const names = [...(await fetch(PANEL + "/metis/surprises/").then((r) => r.text())).matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const week = Date.now() - 7 * 24 * 3600e3;
  return names.filter((n) => n.endsWith(".json")).map((n) => n.slice(0, -5)).filter((id) => {
    if (names.includes(`${id}.seen`)) return false;
    const m = id.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/);
    return !m || Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]) >= week;
  });
}

// her answer to "What surprised you?", in a conversation of its own: the turn, then her explanation and narrator's
// texts (up to 90 s after the turn: the explanation is made after her few words)
async function askWhatSurprised() {
  const s = await voiceTurn("Nina, go to sleep.", 30_000);
  expect(/her voice (did not start|is stuck)/.test(s.error || "") ? s.error : undefined, "her voice").toBeUndefined();
  const seq = await logSeq();
  const t = await voiceTurn("What surprised you?", 60_000);
  expect(/her voice (did not start|is stuck)/.test(t.error || "") ? t.error : undefined, "her voice").toBeUndefined();
  const read = () => {
    const db = herDb();
    try {
      return Object.fromEntries(["explanation", "narrator_start", "narrator_said"].map((k) => [k,
        db.prepare("select data from events where seq > ? and stream = 'dialog' and kind = ? order by seq").all(seq, k).map((r) => JSON.parse(r.data || "{}").text || "")]));
    } finally { db.close(); }
  };
  let texts = read();
  for (const end = Date.now() + 90_000; Date.now() < end && !texts.explanation.length; await sleep(1500)) texts = read();
  await sleep(3000); // her narrator's events right after the explanation
  texts = read();
  // her explanation's model failed (each model asked: its error), and she said her fallback: no words of hers to judge
  const db2 = herDb();
  let modelErrors = [];
  try {
    modelErrors = db2.prepare("select data from events where seq > ? and stream = 'task' and kind = 'ask' order by seq").all(seq)
      .map((r) => JSON.parse(r.data || "{}")).filter((d) => d.error).map((d) => `${d.model}: ${d.error}`);
  } finally { db2.close(); }
  test.skip(texts.explanation.some((x) => FALLBACK.test(x)), `her explanation's model failed (${modelErrors.join("; ") || "no error recorded"}): she said her fallback, nothing of hers to judge`);
  const narrate = t.calls.filter((c) => c.name === "narrate");
  test.info().annotations.push({ type: "her answer", description: `calls: ${t.calls.map((c) => `${c.name} ${JSON.stringify(c.args)}`).join("; ") || "none"} | said: ${t.reply ?? t.error} | explanation: ${texts.explanation.join(" / ") || "none"}` });
  return { t, texts, narrate, all: [t.reply || "", ...texts.explanation, ...texts.narrator_start, ...texts.narrator_said].join("\n") };
}
const workings = (text) => text.split("\n").filter((l) => WORKINGS.test(l)).map((l) => `${l.match(WORKINGS)[0]}: ${l}`);

test.describe.serial("surprises told in her own words (nina-live 421f13f)", () => {
  test.skip(!VOICE, "VOICE_TURNS=1 not given: her voice's cloud model answers the question");
  test.skip(!LOG, noLog);
  test.skip(quiet(), "her voice speaks: not 03:00-08:00");
  const seeds = SEEDS(stamp());

  test.afterAll(() => { for (const s of seeds) unput(s); });

  test("a conversation's and her home's surprise told plainly; a dismissed one not told", async () => {
    test.setTimeout(240_000);
    for (const s of seeds) put(s);
    await dismiss(seeds.filter((s) => s.dismissed).map((s) => s.id));
    const left = await pending();
    expect(left, "her page lists the two, not the dismissed one").toEqual(expect.arrayContaining(seeds.filter((s) => !s.dismissed).map((s) => s.id)));
    expect(left, "the dismissed one off her page").not.toContain(seeds.find((s) => s.dismissed).id);
    const a = await askWhatSurprised();
    expect(a.narrate.map((c) => c.args?.intent), "her voice asked for her surprises").toContain("SURPRISES");
    expect(a.texts.explanation.length, "her explanation within 90 s").toBeGreaterThan(0);
    expect(workings(a.all), "her workings' words in what she said").toEqual([]);
    const told = a.texts.explanation.join(" ");
    expect(told, "the conversation's surprise told").toMatch(/kettle/i);
    expect(told, "her home's surprise told").toMatch(/lamp|light/i);
    // CONTROL: the dismissed one
    // whole words: "the afternoon I assumed you wanted the kettle boiled" is the kettle's, not the clock's (5562, 2026-12-22)
    expect(told, "the dismissed surprise not told").not.toMatch(/\b(clock|noon)\b/i);
  });

  test("CONTROL: with none left, nothing surprised her", async () => {
    test.setTimeout(240_000);
    await dismiss(seeds.filter((s) => !s.dismissed).map((s) => s.id));
    const left = await pending();
    test.skip(left.length > 0, `her page has surprises of its own (${left.length}), not this case's to dismiss`);
    const a = await askWhatSurprised();
    expect(a.texts.explanation, "her explanation, in her own words").toEqual([NONE]);
    expect(workings(a.all), "her workings' words in what she said").toEqual([]);
  });
});
