// release.mjs: the release check's fixture (npm run release-check, scripts/release-check.sh): a throwaway Nina built
// from the release (nina-live scripts/harness/office.sh on this machine, her tasks on a local model; or a VM's
// install), driven through her own interface. Unlike live/, these tests change her (her settings, a turn, every
// action her screens send), so they run only against a Nina made for them: RELEASE_PANEL names her, and
// RELEASE_THROWAWAY=1 says she may be changed. The house's Nina (port 8770) is refused whatever is said.
import fs from "node:fs";
import { test as base, expect } from "@playwright/test";

export { expect };
export const PANEL = (process.env.RELEASE_PANEL || "").replace(/\/$/, "");
export const THROWAWAY = process.env.RELEASE_THROWAWAY === "1" && PANEL !== "" && !/:8770$/.test(PANEL);
export const why = PANEL === "" ? "no RELEASE_PANEL: the release check's own Nina (npm run release-check)"
  : /:8770$/.test(PANEL) ? `${PANEL} is a house's Nina: the release check changes her` : "RELEASE_THROWAWAY=1 not given";

export const state = async () => (await fetch(PANEL + "/api/state")).json();
export const doAction = async (action, arg = "") =>
  (await fetch(PANEL + "/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, arg }) })).json();
export const settings = async () => (await state()).facts?.settings || {};
// RELEASE_DIR: the harness's folder of a local target (office.sh's DIR), for what her interface does not show: her
// pid (nina.pid) and her log (nina.log). "" on a VM: the checks that need it use her interface alone.
export const DIR = process.env.RELEASE_DIR || "";
// endsSoon: her event stream (/api/events) opened now; resolves true when it ends (she went down), false after ms
export function endsSoon(ms = 60_000) {
  const ac = new AbortController();
  return new Promise((resolve) => {
    const timer = setTimeout(() => { ac.abort(); resolve(false); }, ms);
    fetch(PANEL + "/api/events", { signal: ac.signal }).then(async (r) => {
      const rd = r.body.getReader();
      while (!(await rd.read()).done);
      clearTimeout(timer); resolve(true);
    }).catch(() => { if (!ac.signal.aborted) { clearTimeout(timer); resolve(true); } });
  });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    test.skip(!THROWAWAY, why);
    await page.route((u) => !u.href.startsWith(PANEL), (r) => r.abort("blockedbyclient"));
    const errors = [];
    page.on("pageerror", (e) => errors.push(`${e.name}: ${e.message}`));
    await use(page);
    if (errors.length) throw new Error("errors in her pages:\n" + errors.join("\n"));
  },
});

// her screen opened, her side page's frame and tabs (each tab's data-path)
export async function open(page) {
  await page.goto(PANEL + "/nina/shell.html?parallax=0");
  await expect(page.locator("nina-card .top .state")).toHaveText(/^(asleep|here|listening|thinking|speaking)/);
  const nav = page.frameLocator("#ha").locator("nav button[data-path]");
  await expect(nav.first()).toBeVisible();
  const side = () => page.frames().find((f) => f.url().includes("/nina/side.html"));
  await expect.poll(() => !!side()).toBe(true);
  return { nav, side, tabs: await nav.evaluateAll((bs) => bs.map((b) => b.dataset.path)) };
}

// typedTask: a goal typed to her task runner (her panel's "task" action, office.sh TYPED=1), as a person's request, and
// what her task did: its calls (name, args, result) and how it ended, read from her event log (DIR's nina.db; a local
// target). Only this goal's task is read: its id from her typed_task event for this goal (that event names the task),
// then only the rows keyed by it, so a task of hers running meanwhile is never counted as this one. Judged by what was
// done, never by her words: her answer is kept (result) for the report, not matched.
export async function typedTask(goal, wait = 300_000) {
  if (!DIR) throw new Error("typedTask: RELEASE_DIR, her event log");
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(`${DIR}/.local/share/nina/nina.db`, { readOnly: true });
  const json = (t) => { try { return JSON.parse(t || "{}"); } catch { return {}; } };
  try {
    const since = db.prepare("select coalesce(max(seq), 0) m from events").get().m;
    const r = await doAction("task", goal);
    if (r.error) return { error: r.error, end: "not started: " + r.error, calls: [] };
    let id = "", seen = since;
    const calls = [];
    for (const t0 = Date.now(); Date.now() - t0 < wait; await new Promise((r) => setTimeout(r, 1000))) {
      if (!id) {
        for (const row of db.prepare("select data from events where seq > ? and kind = 'typed_task' order by seq").all(since)) {
          const d = json(row.data);
          if (d.goal === goal && d.task) { id = d.task; break; }
        }
        if (!id) continue;
      }
      for (const row of db.prepare("select seq, kind, data from events where seq > ? and stream = 'task' and key = ? order by seq").all(seen, id)) {
        seen = row.seq;
        const d = json(row.data);
        if (row.kind === "tool") calls.push({ name: d.name || d.tool, args: d.args, result: typeof d.result === "string" ? d.result : JSON.stringify(d.result) });
        if (["done", "failed", "stopped", "limit"].includes(row.kind)) return { id, end: row.kind, result: d.result || d.error || "", calls };
      }
    }
    return { id, end: (id ? "" : "never started: ") + "no end within " + wait / 1000 + " s", calls };
  } finally { db.close(); }
}

// ready: her log says the plugin is ready since it last loaded (asked before, a task is offered none of its tools:
// the first P5 travel after her start, 2026-12-18, ran 10 s before travel was ready and was told of no travel tool).
export async function ready(name, wait = 120_000) {
  for (const end = Date.now() + wait; Date.now() < end; await new Promise((r) => setTimeout(r, 1000))) {
    const log = fs.readFileSync(`${DIR}/nina.log`, "utf8");
    if (log.lastIndexOf(`plugin ${name}: ready`) > log.lastIndexOf(`plugin ${name}: loaded`)) return;
  }
  throw new Error(`plugin ${name} not ready in her log within ${wait / 1000} s`);
}
