// live.mjs: the live tests' fixture: a running Nina's panel (NINA_PANEL, default http://127.0.0.1:8770), her events read
// from her own stream, her pages' errors collected. Pages may reach her panel only.
import { test as base, expect } from "@playwright/test";
import { micArgs } from "../audio.mjs";

export { expect };
export const PANEL = (process.env.NINA_PANEL || "http://127.0.0.1:8770").replace(/\/$/, "");
// the voice tests' Nina: an isolated one (nina-live scripts/harness/office.sh, WAKE=local: her wake word as a house's;
// no microphone, no sound of hers), never the house's unless named (the user, 2026-12-08)
export const VOICE_PANEL = (process.env.NINA_VOICE_PANEL || "http://127.0.0.1:18872").replace(/\/$/, "");

// her event stream (/api/events) read here: every event kept (its kind, its data, when) until stop()
export async function listen(panel = PANEL) {
  const ac = new AbortController(), got = [];
  const res = await fetch(panel + "/api/events", { signal: ac.signal });
  (async () => {
    const dec = new TextDecoder();
    let buf = "";
    try {
      for await (const chunk of res.body) {
        buf += dec.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const kind = /^event: (.*)$/m.exec(block)?.[1], data = /^data: (.*)$/m.exec(block)?.[1];
          if (kind && data) try { got.push({ kind, data: JSON.parse(data), at: Date.now() }); } catch { /* not JSON */ }
        }
      }
    } catch { /* stopped */ }
  })();
  return {
    got,
    evs: (ev) => got.filter((g) => g.kind === "ev" && (!ev || g.data.ev === ev)).map((g) => g.data),
    status: () => got.filter((g) => g.kind === "status").at(-1)?.data,
    stop: () => ac.abort(),
  };
}

export const state = async (panel = PANEL) => (await fetch(panel + "/api/state")).json();
export const doAction = async (action, arg = "", panel = PANEL) =>
  (await fetch(panel + "/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, arg }) })).json();

export const test = base.extend({
  micFile: [null, { option: true }],
  panelUrl: [PANEL, { option: true }], // the Nina this file's tests talk to
  page: async ({ page, micFile, panelUrl, playwright, viewport }, use) => {
    let p = page, browser = null;
    if (micFile) {
      browser = await playwright.chromium.launch({ args: micArgs(micFile) });
      p = await (await browser.newContext({ viewport, permissions: ["microphone"] })).newPage();
    }
    await p.route((u) => !u.href.startsWith(panelUrl), (r) => r.abort("blockedbyclient"));
    const errors = [];
    p.on("pageerror", (e) => errors.push(`${e.name}: ${e.message}`));
    await use(p);
    await browser?.close();
    if (errors.length) throw new Error("errors in her pages:\n" + errors.join("\n"));
  },
});
