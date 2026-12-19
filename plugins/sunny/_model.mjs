// shared by the sunny-day tests (not a plugin: lifecycle.mjs runs only plugins/sunny/NAME.mjs for a NAME it tests).
//
// What the panel shows of a typed turn (/api/events carries her dialog only, never her task's own events):
// - her dialog calls the plugin's tool itself: {ev:"tool", name, result}, the result a string ("done: …") or an
//   object ({status, text}); or
// - she hands the ask to her task (home_escalate, done); her task's calls are on the panel as
//   {ev:"task_tool", task, name, args, error, result} (nina-live 68af945 on), judged as her voice's are; on a target
//   built before it (Nina Pocket 173 and older) only the task's answer note ("Your task's answer: …") is seen, and
//   that answer is judged instead.
// A typed turn needs her task model (a person's keys): a target that says it has none, or where her turn never
// runs, says "blocked" in its cell rather than failing on a tool never called.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// a tool event's outcome, whichever shape its result has
export function outcome(t) {
  const r = t.result;
  if (r && typeof r === "object") return { status: String(r.status || (t.error ? "error" : "done")), text: String(r.text || r.done || "") };
  const s = String(r ?? "");
  return { status: t.error || /^error/.test(s) ? "error" : /^done/.test(s) ? "done" : (s.split(":")[0] || "?"), text: s.replace(/^(done|error):\s*/, "") };
}
const short = (s, n = 70) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
export const line = (t) => { const o = outcome(t); return `${t.name}: ${o.status}${o.text ? `, ${short(o.text)}` : ""}`; };
const TURN = /^(turn|reply_done|said|tool)$/;

// type words; wait for her dialog's call of a tool matching `tool`, or her task's answer after a hand-off.
// Returns { why } (blocked or refused), { t } (her dialog's call), { answer } (her task's), or { trail } (timed out).
// the last ask's words and where its events start in seen (lifecycle's findings: a failing Q5's turn, scripts/findings.mjs)
let LAST = null;
export const lastAsked = () => LAST;

export async function asked({ act, state, seen }, words, tool, ms = 120_000) {
  const n = (await state()).facts?.narration?.state;
  if (n && n.available === false) return { why: "blocked: no task model on this target (its keys are a person's to set up)" };
  const k0 = seen.length;
  LAST = { words, k0, seen }; // seen: whose events (a later plugin's test without an ask is not this one's)
  const r = await act("type", words);
  if (!r.ok) return { why: `the typed turn was refused: ${r.error}` };
  let handed = false;
  for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
    const since = seen.slice(k0);
    // her voice's call, or her task's (task_tool: nina-live 68af945 on; before it, only the answer note below)
    const t = since.find((e) => (e.ev === "tool" || e.ev === "task_tool") && tool.test(e.name || ""));
    if (t) return { t };
    handed ||= since.some((e) => e.ev === "tool" && e.name === "home_escalate" && outcome(e).status === "done");
    const note = handed && since.find((e) => /^note/.test(e.ev || "") && /task/i.test(e.text || ""));
    if (note) return { answer: String(note.text).replace(/^.*?task's answer:\s*/i, "").replace(/\s*\(Tell the person.*$/s, "") };
  }
  const since = seen.slice(k0);
  if (!since.some((e) => TURN.test(e.ev || ""))) return { why: "blocked: her turn never ran in 120 s (no task model on this target?)" };
  const calls = since.filter((e) => e.ev === "tool" || e.ev === "task_tool").map(line);
  return { trail: calls.length ? `her calls: ${calls.join("; ")}` : "she called no tool" };
}

// the verdict of one sunny-day ask: her dialog's call done, or her task's answer not a failure (words: the only
// thing the panel shows of a task, so the cell quotes it for the triage)
const FAILED = /couldn.?t|could not|wasn.?t able|not able|unable|failed|failure|error|no access|not available|sorry/i;
export function verdict(r, what, ok = (o) => o.status === "done") {
  if (r.why) return { ok: false, seen: r.why };
  if (r.t) return { ok: ok(outcome(r.t), r.t), seen: line(r.t) };
  if (r.answer != null) return { ok: !FAILED.test(r.answer), seen: `handed to her task; its answer: ${short(r.answer, 90)}` };
  return { ok: false, seen: `no ${what} called in 120 s; ${r.trail}` };
}
