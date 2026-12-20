// The local-model tester: a LangGraph ReAct agent on a local model (ollama) that uses Nina's screen as a person does,
// toward one goal, and says what it found. No Claude tokens: the model runs on our own GPU (the tester's own ollama on a
// desktop GPU, reached through an SSH tunnel, or this machine's).
//
//   node tester/agent.mjs --target URL|pocket[:emulator-NNNN] --goal "…" [--model qwen3.5:9b] [--ollama URL] [--steps 20] [--changes]
//
// Every step (the model's call, the tool's answer) is written to reports/tester/STAMP-ID.jsonl, with the last
// screenshot beside it, so a failing mission can be read and replayed without rerunning the model.
import { mkdirSync, appendFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ChatOllama } from "@langchain/ollama";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { MemorySaver } from "@langchain/langgraph";
import { tool } from "@langchain/core/tools";
import { SystemMessage, ToolMessage } from "@langchain/core/messages";
import { z } from "zod";
import { chromium, pocket } from "./targets.mjs";

const SYSTEM = `You test an app by using it as a person would, toward the goal you are given.
Use the tools, one action at a time. Each click or type returns the screen as it is now, with new control numbers:
use only numbers from the latest screen. Do not change the layout unless the goal needs it.
Change nothing the goal does not ask for: no settings, no forms, no examples from hints.
A control marked section-folded is a folded section: click it to open it and see what is inside.
Say one thing to her per message, and read her answer before the next: when the goal asks her two things in turn, write
the first, wait for her answer, then write the second. Do not write the same thing to her twice.
On a button, the label says what clicking it does (a button "Off" turns something off, so it is on now); a checkbox
shows how a thing is now.
When the goal is reached, or cannot be, stop calling tools and answer plainly and briefly (at most ten lines): what you did and what you saw.`;

// A mission changes nothing unless it says so (changes: true). The guard is code, not the prompt: on 2026-12-20 a
// look-only mission typed the hint's example town into her weather setup and kept it. Without changes, a click on a
// control whose name changes something is refused, and typing goes only into her chat field.
const CHANGES = /^(add|save|remove|uninstall|install|delete|forget|restart|roll back.*|check and keep|keep|next|again|apply|reset|sign (in|out).*|configure|on|off|enable|disable|connect|disconnect|update|upgrade|send to .*|turn (on|off).*)$/i;
const CHAT = /^write to (nina|her)/i;
const controls = (screen) => new Map([...String(screen).matchAll(/^\[(\d+)\] (\S+) "(.*)"$/gm)].map((m) => [Number(m[1]), { kind: m[2], name: m[3] }]));

// TESTER_THINK=1 lets a thinking model think before each step (slower: qwen3.5 spent 300 s on two steps with it)
export async function mission({ target, goal, model = "qwen3.5:9b", ollama = "http://127.0.0.1:11434", steps = 20, id = "adhoc", changes = false, focus = "", messages = 0, reply = null }) {
  const t = target === "pocket" || target.startsWith("pocket:") ? await pocket(target.split(":")[1]) : await chromium(target);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
  mkdirSync("reports/tester", { recursive: true });
  const log = `reports/tester/${stamp}-${id}.jsonl`;
  const write = (o) => appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), ...o }) + "\n");
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let last = new Map(); // the latest screen's controls, for the guard
  let lastText = "", same = { n: null, times: 0 }; // a click that changes nothing, again and again (2026-12-20: 30 clicks on Settings)
  const screen = async () => { const s = await t.evaluate("__t.snap()"); last = controls(s); return s; };
  const after = async (prefix, n) => {
    const s = await screen();
    const unchanged = s === lastText; lastText = s;
    // the same control clicked again and again: a toggle (a folded section opened, shut, opened) or a dead button
    same = n != null && same.n === n ? { n, times: same.times + 1 } : { n, times: n == null ? 0 : 1 };
    return `${prefix}${unchanged ? "\nNothing on the screen changed." : ""}\n\nNOW:\n${s}`;
  };
  const sent = new Set(); // what was written to her, so the same words are never sent twice
  let typed = 0; // messages typed so far: a mission may cap them (messages: 1 = say it once, never confirm after)
  const refuse = (n, typing) => {
    if (typing && messages && typed >= messages) return `refused: this mission allows ${messages} message${messages > 1 ? "s" : ""} to her, and ${typed === 1 ? "it was" : "they were"} sent; read her answer and stop`;
    if (changes) return null;
    const c = last.get(Number(n));
    if (!c) return null; // no such control: the page says so
    if (typing && !CHAT.test(c.name)) return `refused: this mission changes nothing, so you may type only into her chat field, not into "${c.name}"`;
    if (!typing && (CHANGES.test(c.name) || /switch|checkbox/.test(c.kind))) return `refused: "${c.name}" would change something, and this mission changes nothing`;
    return null;
  };

  const tools = [
    tool(async () => { const s = await screen(); lastText = s; return s; }, { name: "look", description: "Read the screen: its text and its numbered controls.", schema: z.object({}) }),
    tool(async ({ n }) => {
      const no = refuse(n, false) || (same.n === Number(n) && same.times >= 2 ? `refused: control ${n} was clicked ${same.times} times in a row; do something else, or answer with what you have seen` : null);
      if (no) { write({ ev: "refused", n, why: no }); return no; }
      const r = await t.evaluate(`__t.click(${Number(n)})`); await pause(800); return after(r, Number(n)); },
      { name: "click", description: "Click control number n of the latest screen.", schema: z.object({ n: z.number().int() }) }),
    tool(async ({ n, text }) => {
      const no = refuse(n, true); if (no) { write({ ev: "refused", n, why: no }); return no; }
      // the same words to her again: refused by code (2026-12-20: told not to, qwen3.5 sent one search request 15 times
      // while she answered each time that the search had failed). And a mission with no cap of its own gets 4 messages
      const said = String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (CHAT.test(last.get(Number(n))?.name || "")) {
        const why = sent.has(said) ? "refused: you already wrote exactly this to her; read her answer on the screen and answer me with it"
          : !messages && typed >= 4 ? "refused: four messages to her are enough for one mission; answer me with what she said" : null;
        if (why) { write({ ev: "refused", n, why }); return why; }
        sent.add(said);
      }
      typed++;
      // into her chat, with her events at hand (reply): her answer to this message, waited for and put first. Without
      // it the tester answered 2-4 s after typing, before she had, and quoted an older reply from the transcript
      // (claudia, 2026-12-20, kitchen-pantry runs 2 and 3)
      const toHer = reply && CHAT.test(last.get(Number(n))?.name || "");
      const wait = toHer ? reply() : null;
      const r = await t.evaluate(`__t.type(${Number(n)}, ${JSON.stringify(String(text))})`);
      if (!toHer) { await pause(4000); return after(r, null); }
      const heard = await wait;
      write({ ev: "heard", text: heard });
      return after(`${r}\n${heard ? `HER ANSWER to your message: "${heard}"` : "She has not answered your message (60 s)."}`, null);
    },
      { name: "type", description: "Type text into control n of the latest screen and press Enter.", schema: z.object({ n: z.number().int(), text: z.string() }) }),
  ];
  // numPredict: a reply's length capped (2026-12-20: with none, qwen3.5 wrote its final answer for 261 s)
  const llm = new ChatOllama({ model, baseUrl: ollama, temperature: 0, numCtx: 32768, numPredict: 1024, think: process.env.TESTER_THINK === "1" });
  // what the model reads each turn: the goal in its instructions (never cut), and only the latest screen in full;
  // an older screen is one line (a Pocket screen is ~10k characters: five of them pushed the goal out of a 16k context,
  // and the model wandered off to chat "hello", 2026-12-20). The log keeps every screen whole.
  const prompt = (state) => {
    const msgs = state.messages;
    // the latest screen, not the latest tool message: a refusal is short, and the screen before it must stay whole
    const lastTool = msgs.findLastIndex((m) => m._getType?.() === "tool" && String(m.content).length > 300);
    const shown = msgs.map((m, i) => (m._getType?.() === "tool" && i !== lastTool && String(m.content).length > 300
      ? new ToolMessage({ content: String(m.content).split("\n")[0] + " (an older screen, no longer current)", tool_call_id: m.tool_call_id, name: m.name })
      : m));
    return [new SystemMessage(`${SYSTEM}\n\nYour goal: ${goal}${focus ? `\n${focus}` : ""}`), ...shown];
  };
  const agent = createReactAgent({ llm, tools, prompt, checkpointSaver: new MemorySaver() });

  write({ ev: "mission", id, goal, model, target: t.name, changes });
  const t0 = Date.now();
  let answer = null, calls = 0, error = null;
  try {
   // a goal of several messages, answered after the first: told by code to go on (12-20, notes-spare-key on Pocket 205:
   // twice qwen3.5 wrote "Remember...", read "Okay, I'll remember that." and stopped before "Where is the spare key?")
   for (let turn = 0; turn < 3; turn++) {
    const ask = turn === 0 ? goal : `You have written ${typed} of the ${messages} messages your goal asks for. Write the next one to her now, exactly as the goal says, read her answer, then answer me.`;
    const stream = await agent.stream({ messages: [{ role: "user", content: ask }] },
      { configurable: { thread_id: `${stamp}-${id}` }, recursionLimit: 2 * steps + 1, streamMode: "updates" });
    for await (const update of stream) {
      for (const [node, v] of Object.entries(update)) {
        for (const m of v.messages || []) {
          if (node === "agent") {
            for (const c of m.tool_calls || []) { calls++; write({ ev: "call", name: c.name, args: c.args }); }
            if (!m.tool_calls?.length) answer = String(m.content || "");
          } else if (node === "tools") write({ ev: "result", name: m.name, text: String(m.content).slice(0, 4000) });
        }
      }
    }
    if (!(messages > 1 && typed > 0 && typed < messages)) break;
    write({ ev: "nudged", typed, messages });
   }
  } catch (e) {
    error = e.message.split("\n")[0]; // GraphRecursionError: the step budget ran out
  }
  try { writeFileSync(log.replace(/\.jsonl$/, ".png"), await t.screenshot()); } catch {}
  await t.close();
  const out = { id, model, target: t.name, seconds: Math.round((Date.now() - t0) / 1000), calls, answer, error, log };
  write({ ev: "end", ...out });
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values: a } = parseArgs({ options: { target: { type: "string" }, goal: { type: "string" }, model: { type: "string" },
    ollama: { type: "string" }, steps: { type: "string" }, id: { type: "string" }, changes: { type: "boolean" } } });
  if (!a.target || !a.goal) { console.error("usage: node tester/agent.mjs --target URL|pocket[:emulator-NNNN] --goal \"…\" [--model M] [--ollama URL] [--steps N] [--changes]"); process.exit(2); }
  const r = await mission({ ...a, steps: a.steps ? Number(a.steps) : undefined, ollama: a.ollama || process.env.TESTER_OLLAMA || undefined });
  console.log(JSON.stringify(r));
  process.exit(r.answer ? 0 : 1);
}
