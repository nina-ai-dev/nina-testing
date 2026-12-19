// lib/voice.mjs: revisor's sunny-day helpers (home-assistant, host, tuya, prana, office-worker, household, kitchen).
// Her voice's calls come on her events as {ev: "tool", name, args, result}; result is {status, text} (or "status: text").
// Her tasks' own calls are not on her events: a question her voice hands on (home_escalate) is judged by the hand-on
// being done and her task's answer then said (a reply_done after it), with the answer's words checked where they are
// certain (a temperature, a room) — never by her reply alone.
export const outcome = (r) => (r && typeof r === "object") ? { status: String(r.status || ""), text: String(r.text ?? r.result ?? "") }
  : { status: (String(r || "").match(/^(\w+)/) || [])[1] || "", text: String(r || "").replace(/^\w+:\s*/, "") };
export const ok = (o) => /^(done|pending|asked|sent)$/.test(o.status); // pending/asked: it waits on someone, not refused
const short = (s, n = 70) => String(s || "").replace(/\s+/g, " ").slice(0, n);

// ask: one typed turn; its first call matching `call`, or the first refused or failed call of the turn (a call that
// did not happen is the red to show), or none in ms. → {t, o, seen} (t null: no call; seen: a line for the table)
export async function ask({ act, until }, words, call, ms = 90_000) {
  const r = await act("type", words);
  if (r?.error) return { t: null, seen: `not typed: ${r.error}` };
  const t = await until((e) => e.ev === "tool" && (call.test(e.name || "") || !ok(outcome(e.result))), ms);
  if (!t) return { t: null, seen: `no call matching ${call} in ${ms / 1000} s` };
  const o = outcome(t.result);
  return { t, o, seen: `${t.name} ${o.status}: ${short(o.text)}` };
}

// answered: a question handed to her tasks, then their answer said: the first reply_done after the hand-on whose words
// match `words` (any words: /\S/), within ms
export async function answered({ until, seen }, after, words, ms = 300_000) {
  const from = seen.indexOf(after);
  const a = await until((e) => e.ev === "reply_done" && seen.indexOf(e) > from && words.test(e.said || "") && !/handing it|task runner|get a note/i.test(e.said || ""), ms);
  return a ? `answered: ${short(a.said, 80)}` : "";
}

// question: a tester's question needing a plugin's tool: her voice calls it (toolRe) or hands it on (home_escalate),
// done, and the answer is said (words)
export async function question(c, words, toolRe, answer, what) {
  const q = await ask(c, words, new RegExp(`${toolRe.source}|^home_escalate$`));
  if (!q.t) return { ok: false, seen: q.seen };
  if (!ok(q.o)) return { ok: false, seen: q.seen };
  const a = await answered(c, q.t, answer);
  return { ok: !!a, seen: a ? `${q.t.name} ${q.o.status}, ${a}` : `${q.seen}; ${what} never said in 300 s` };
}
