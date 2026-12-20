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
When the goal is reached, or cannot be, stop calling tools and answer plainly: what you did and what you saw.`;

// A mission changes nothing unless it says so (changes: true). The guard is code, not the prompt: on 2026-12-20 a
// look-only mission typed the hint's example town into her weather setup and kept it. Without changes, a click on a
// control whose name changes something is refused, and typing goes only into her chat field.
const CHANGES = /^(add|save|remove|uninstall|install|delete|forget|restart|roll back.*|check and keep|keep|next|again|apply|reset|sign (in|out).*|configure|on|off|enable|disable|connect|disconnect|update|upgrade|send to .*|turn (on|off).*)$/i;
const CHAT = /^write to (nina|her)/i;
const controls = (screen) => new Map([...String(screen).matchAll(/^\[(\d+)\] (\S+) "(.*)"$/gm)].map((m) => [Number(m[1]), { kind: m[2], name: m[3] }]));

// TESTER_THINK=1 lets a thinking model think before each step (slower: qwen3.5 spent 300 s on two steps with it)
export async function mission({ target, goal, model = "qwen3.5:9b", ollama = "http://127.0.0.1:11434", steps = 20, id = "adhoc", changes = false }) {
  const t = target === "pocket" || target.startsWith("pocket:") ? await pocket(target.split(":")[1]) : await chromium(target);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
  mkdirSync("reports/tester", { recursive: true });
  const log = `reports/tester/${stamp}-${id}.jsonl`;
  const write = (o) => appendFileSync(log, JSON.stringify({ at: new Date().toISOString(), ...o }) + "\n");
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let last = new Map(); // the latest screen's controls, for the guard
  const screen = async () => { const s = await t.evaluate("__t.snap()"); last = controls(s); return s; };
  const refuse = (n, typing) => {
    if (changes) return null;
    const c = last.get(Number(n));
    if (!c) return null; // no such control: the page says so
    if (typing && !CHAT.test(c.name)) return `refused: this mission changes nothing, so you may type only into her chat field, not into "${c.name}"`;
    if (!typing && (CHANGES.test(c.name) || /switch|checkbox/.test(c.kind))) return `refused: "${c.name}" would change something, and this mission changes nothing`;
    return null;
  };

  const tools = [
    tool(async () => screen(), { name: "look", description: "Read the screen: its text and its numbered controls.", schema: z.object({}) }),
    tool(async ({ n }) => { const no = refuse(n, false); if (no) { write({ ev: "refused", n, why: no }); return no; } const r = await t.evaluate(`__t.click(${Number(n)})`); await pause(800); return `${r}\n\nNOW:\n${await screen()}`; },
      { name: "click", description: "Click control number n of the latest screen.", schema: z.object({ n: z.number().int() }) }),
    tool(async ({ n, text }) => { const no = refuse(n, true); if (no) { write({ ev: "refused", n, why: no }); return no; } const r = await t.evaluate(`__t.type(${Number(n)}, ${JSON.stringify(String(text))})`); await pause(4000); return `${r}\n\nNOW:\n${await screen()}`; },
      { name: "type", description: "Type text into control n of the latest screen and press Enter.", schema: z.object({ n: z.number().int(), text: z.string() }) }),
  ];
  const llm = new ChatOllama({ model, baseUrl: ollama, temperature: 0, numCtx: 32768, think: process.env.TESTER_THINK === "1" });
  // what the model reads each turn: the goal in its instructions (never cut), and only the latest screen in full;
  // an older screen is one line (a Pocket screen is ~10k characters: five of them pushed the goal out of a 16k context,
  // and the model wandered off to chat "hello", 2026-12-20). The log keeps every screen whole.
  const prompt = (state) => {
    const msgs = state.messages;
    const lastTool = msgs.findLastIndex((m) => m._getType?.() === "tool");
    const shown = msgs.map((m, i) => (m._getType?.() === "tool" && i !== lastTool && String(m.content).length > 300
      ? new ToolMessage({ content: String(m.content).split("\n")[0] + " (an older screen, no longer current)", tool_call_id: m.tool_call_id, name: m.name })
      : m));
    return [new SystemMessage(`${SYSTEM}\n\nYour goal: ${goal}`), ...shown];
  };
  const agent = createReactAgent({ llm, tools, prompt, checkpointSaver: new MemorySaver() });

  write({ ev: "mission", id, goal, model, target: t.name, changes });
  const t0 = Date.now();
  let answer = null, calls = 0, error = null;
  try {
    const stream = await agent.stream({ messages: [{ role: "user", content: goal }] },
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
