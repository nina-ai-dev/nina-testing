// Her plugins at a release (plugins/RELEASE-DESIGN.md), through her own interface, on a throwaway Nina.
// P4: every /ui/ route a plugin's card module calls is one its module answers (a result or a refusal, never "Not
// Found"): the panel contract's twin one level down. Its card's own scripts, as her panel serves them, are read for
// the routes. Only the routes that read (READS) are called; every other one may act (link, pair, unpair, save,
// connect) and is listed, never called.
import { readFileSync } from "node:fs";
import { test, expect, PANEL, DIR, doAction, settings, state, endsSoon, typedTask, ready } from "./release.mjs";

// the routes that only read: a state, a list, what is paired
export const READS = /^\/ui\/(state|read|paired|groups|info|list|status)?$/;
// the routes a card script calls: "/ui/…" string literals
export const routesOf = (src) => [...new Set([...src.matchAll(/"(\/ui\/[a-z0-9_/-]*)"/g)].map((m) => m[1]))].sort();

test("P4: every route her plugins' cards call is one their modules answer", async ({ page }) => {
  const plugins = ((await settings()).plugins || []).filter((p) => p.web && p.cards?.modules?.length);
  test.skip(!plugins.length, "no plugin with a card module here");
  const missing = [], asked = [], listed = [], unchecked = [];
  for (const p of plugins) {
    for (const mod of p.cards.modules) {
      const src = await (await fetch(PANEL + p.web + mod)).text();
      expect(src.length, `${p.name}'s ${mod} served`).toBeGreaterThan(100);
      const quoted = (src.match(/"\/ui\/[a-z0-9_/-]*"/g) || []).length, all = (src.match(/\/ui\//g) || []).length;
      if (all > quoted) unchecked.push(`${p.name} ${mod}: ${all - quoted} more /ui/ written otherwise (a template, single quotes, a comment)`);
      for (const route of routesOf(src)) {
        if (!READS.test(route)) { listed.push(`${p.name} ${route}`); continue; }
        const r = await doAction("plugin_call", JSON.stringify({ plugin: p.name, path: route, body: {} }));
        asked.push(`${p.name} ${route}`);
        if (/Not Found|no such route|is not running/.test(r.error || "")) missing.push(`${p.name} ${route}: ${r.error}`);
      }
    }
  }
  test.info().annotations.push({ type: "asked", description: asked.join(", ") }, { type: "not called (they may act)", description: listed.join(", ") || "none" });
  test.info().annotations.push({ type: "routes not checked (not a double-quoted literal)", description: unchecked.join(", ") || "none" });
  expect(asked.length, "routes asked").toBeGreaterThan(0);
  expect(missing, "routes her plugins' cards call that their modules do not answer").toEqual([]);
  await page.goto("about:blank"); // the fixture's page: unused here, its checks kept
});

// P1 and P3: every plugin of the release's marketplace installed through her store, then uninstalled. The marketplace
// is the one office.sh STORE=1 exported beside her (RELEASE_MARKETPLACE), added through her own action (or found added
// already, and then left). Installed: her store lists it; a plugin with a module is in her plugins tree, or her store
// says why not (her premises: started false and why, nina-live 7ea1d45). Its Test, where its settings card offers one
// (her Settings shows Test only then): her store's message changes within 30 s, and the new one is a reason in words or
// green, never a missing tool, "no test" or a call's error. Uninstalled: gone from her store, her tree and her cards.
// CONTROL: at least one plugin refused for what this machine lacks (nina-android: an Android), nothing of it kept. Her
// store and her own plugins after: as before. Quiet hours (RELEASE-TEST-PLAN.md): installs restart her, so not from
// 03:00 to 08:00. A plugin her config already lists (home-assistant with FAKEHA=1) is hers: not installed here.
const MARKET = process.env.RELEASE_MARKETPLACE || "";
// she may end herself after an install (her service, office.sh's loop, starts her again): her panel waited for
export async function back(ms = 120_000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await new Promise((r) => setTimeout(r, 2000)))
    try { const s = await settings(); if (s.market) return s; } catch {}
  throw new Error(`her panel did not come back within ${ms / 1000} s`);
}
// a Test that cannot have run: a missing tool, her own "no test" for a card that offers one, a call's error (-32xxx),
// a panic, her own 30 s deadline. A plugin's reason may say "timeout" or "EOF" in its own words: that is an answer
// ("no tools of its own" is her healthy answer for a plugin of rules, premises or a persona: not one)
export const BROKEN = /no tool(?!s of its own)|no test|-32\d{3}|panic|context deadline exceeded/i;
// her host's own words for a plugin that is installed and does not work (scripts/lifecycle.mjs's Q3)
export const NOT_WORKING = /\bis not working\b|\bis not started\b/i;
// her Test's answer: her store's message as it changes after the press (the install's line before it is not one)
export async function testAnswer(name, ms = 30_000) {
  const was = (await settings()).market?.last || "";
  const r = await doAction("plugin_test", name);
  if (r.error) return { said: r.error, in: true };
  for (const t0 = Date.now(); Date.now() - t0 < ms; await new Promise((r) => setTimeout(r, 500))) {
    const now = (await settings()).market?.last || "";
    if (now !== was) return { said: now, in: true };
  }
  return { said: "", in: false };
}
const quiet = (h = new Date().getHours()) => h >= 3 && h < 8;

test("P1, P3: every plugin of the marketplace installed, its Test answered, and uninstalled", async ({ page }) => {
  test.skip(!MARKET, "no RELEASE_MARKETPLACE: office.sh STORE=1's DIR/marketplace");
  test.skip(quiet(), "quiet hours: no restart of any Nina from 03:00 to 08:00, and installs restart her");
  test.setTimeout(30 * 60_000);
  const first = await back();
  const before = first.plugins.map((p) => p.name); // hers by her config: left alone
  const had = (first.market.installed || []).map((i) => i.name).sort(); // her store as it was: left as it was
  const addedAlready = (first.market.marketplaces || []).find((k) => k.from === MARKET);
  if (!addedAlready) expect((await doAction("plugin_market_add", MARKET)).error, "marketplace added").toBeUndefined();
  const m = await back();
  const name = (m.market.marketplaces || []).find((k) => k.from === MARKET)?.name;
  expect(name, "the release's marketplace, as her store names it").toBeTruthy();
  const offered = (m.market.available || []).filter((a) => a.marketplace === name && !before.includes(a.name) && !had.includes(a.name));
  expect(offered.length, "plugins offered").toBeGreaterThan(5);
  const fails = [], seen = [], added = [];
  try {
    for (const a of offered) {
      const r = await doAction("plugin_install", `${a.name}@${name}`);
      let s = await back();
      const entry = () => (s.market.installed || []).find((i) => i.name === a.name);
      if (entry()) added.push(a.name);
      const lacks = (a.needs || []).filter((n) => !(s.market.has || []).includes(n));
      if (lacks.length) { // the CONTROL: refused, nothing kept
        if (!r.error || entry()) fails.push(`${a.name}: needs ${lacks} but was installed`);
        seen.push(`${a.name} refused (needs ${lacks})`);
        continue;
      }
      // a plugin of the other kind of machine (camera, 31 December 2026: a phone's) says so, and nothing of it is kept
      if (/ is for an? .+, and this Nina runs on /.test(r.error || "") && !entry()) { seen.push(`${a.name} refused (${r.error})`); continue; }
      if (r.error || !entry()) { fails.push(`${a.name}: not installed: ${r.error || s.market.last}`); continue; }
      let note = "";
      const mod = a.kind === "endpoints" || a.kind === "full";
      // running: one of her config's plugins (settings.plugins), or her store's entry ready (a plugin her store
      // installed is listed there, never in settings.plugins: 2026-12-19, feeds, kitchen and travel were ready a second
      // after their install while this read settings.plugins alone and said "never started")
      const running = () => s.plugins.some((p) => p.name === a.name) || entry()?.state === "ready";
      // settled first, whatever its kind (scripts/lifecycle.mjs): she ends herself after an install and her service
      // starts her again; her store may say "ready" before that restart (2026-12-19: search "ready" 2 s after its
      // install, her restart 14 s later, its Test meanwhile "it is starting"), and "starting" during it
      await new Promise((r) => setTimeout(r, 10_000));
      s = await back();
      if (!running()) {
        for (const end = Date.now() + 90_000; Date.now() < end; await new Promise((r) => setTimeout(r, 1500))) {
          s = await back();
          if (running() || (entry() && entry().state !== "starting")) break;
        }
      }
      if (mod && !running()) {
        const e = entry();
        if (e?.started === false && e.why) note = `, ${e.why}`; // her premises' gate, said on her screen
        else if (!running()) fails.push(`${a.name}: installed, never started${e?.state ? ` (her store: ${e.state}${e.error ? `, ${e.error}` : ""})` : ""}, and her store does not say why`);
      }
      let said = "";
      const card = (s.market.settings || []).find((c) => c.name === a.name);
      // its Test, as her Plugins card offers it on every installed plugin's row (its own Test, else her host's words);
      // not only a settings card's with test set: no card sets it now, and this pressed none (2026-12-19)
      if (!note) { // a plugin her premises' gate held is not started: no Test of it
        let t = await testAnswer(a.name);
        // "it is starting": her host's words while she or the plugin starts again; asked again, for at most a minute
        for (const end = Date.now() + 60_000; t.in && /\bis starting\b/i.test(t.said) && Date.now() < end; ) {
          await new Promise((r) => setTimeout(r, 5000)); await back(); t = await testAnswer(a.name);
        }
        said = t.said;
        if (!t.in || !said.trim() || BROKEN.test(said) || NOT_WORKING.test(said)) fails.push(`${a.name}: its Test: ${t.in ? said || "nothing" : "no answer within 30 s"}`);
      }
      seen.push(`${a.name} ${a.version}${note}${card ? ", settings card" : ""}${said ? `, Test: ${said.slice(0, 80)}` : ""}`);
      const u = await doAction("plugin_uninstall", a.name);
      s = await back();
      if (u.error || entry() || s.plugins.some((p) => p.name === a.name) || (s.market.settings || []).some((c) => c.name === a.name))
        fails.push(`${a.name}: not gone after uninstall: ${u.error || s.market.last}`);
    }
  } finally { // what this test added, taken away; nothing else
    const now = (await back()).market.installed || [];
    for (const n of added) if (now.some((i) => i.name === n)) await doAction("plugin_uninstall", n);
    if (!addedAlready && name) await doAction("plugin_market_remove", name);
  }
  test.info().annotations.push({ type: "plugins", description: seen.join("; ") });
  expect(seen.some((x) => / refused \(needs /.test(x)), "CONTROL ran: a plugin refused for what this machine lacks").toBe(true);
  const end = await back();
  expect((end.market.installed || []).map((i) => i.name).sort(), "her store as before").toEqual(had);
  expect(end.plugins.map((p) => p.name), "her own plugins as before").toEqual(before);
  expect(fails, "plugins that failed at install, Test or uninstall").toEqual([]);
  await page.goto("about:blank");
});

// P2: each plugin's settings card, as her card saves it (plugin_config {plugin, values}): every field saved with an
// invented value is shown back (a secret only as "set", its text nowhere in her state), kept after she starts again
// (plugin_restart with no name: all of her), and cleared as her card clears them (a field emptied, a secret forgotten
// with "-"). Every plugin of the release's marketplace with a
// settings card is installed for it, then uninstalled; her store and her own plugins as before. Quiet hours: it restarts
// her, so not from 03:00 to 08:00. Not checked: what a plugin keeps on disk after it is uninstalled (its settings'
// files may stay: harmless on a throwaway Nina; for the VM target, RELEASE-DESIGN.md).
const invented = (f, tag) => f.kind === "url" ? `http://invented-${f.key.replace(/_/g, "-")}.test:8123` :
  f.kind === "secret" ? `invented-secret-${tag}` : `invented ${f.key}`;
export function shownBack(card, typed, state) { // what her card shows of what was typed: [field, what is wrong]
  const wrong = [];
  for (const f of card?.fields || []) {
    const v = typed[f.key];
    if (f.kind === "secret") {
      if (!f.set) wrong.push([f.key, "not set"]);
      if (state.includes(v)) wrong.push([f.key, "its text shown back"]);
    } else if (f.value !== v) wrong.push([f.key, `shown as ${JSON.stringify(f.value)}`]);
  }
  return wrong;
}

test("P2: every settings card's fields saved, kept after she starts again, and cleared", async ({ page }) => {
  test.skip(!MARKET, "no RELEASE_MARKETPLACE: office.sh STORE=1's DIR/marketplace");
  test.skip(quiet(), "quiet hours: no restart of any Nina from 03:00 to 08:00, and this restarts her");
  test.setTimeout(20 * 60_000);
  const first = await back();
  const before = first.plugins.map((p) => p.name), had = (first.market.installed || []).map((i) => i.name).sort();
  const addedAlready = (first.market.marketplaces || []).find((k) => k.from === MARKET);
  if (!addedAlready) expect((await doAction("plugin_market_add", MARKET)).error, "marketplace added").toBeUndefined();
  let s = await back();
  const name = (s.market.marketplaces || []).find((k) => k.from === MARKET)?.name;
  const offered = (s.market.available || []).filter((a) => a.marketplace === name && !before.includes(a.name) && !had.includes(a.name) &&
    !(a.needs || []).some((n) => !(s.market.has || []).includes(n)) && a.kind !== "persona" && a.kind !== "knowledge");
  const fails = [], seen = [], added = [], typed = {};
  const card = (n) => (s.market.settings || []).find((c) => c.name === n);
  // a secret's text looked for in all she shows (her whole /api/state) and, on a local target, in her log
  const shown = async () => JSON.stringify(await state()) + (DIR ? readFileSync(`${DIR}/nina.log`, "utf8") : "");
  const check = async (when) => {
    const all = await shown();
    for (const n of Object.keys(typed)) for (const [k, w] of shownBack(card(n), typed[n], all)) fails.push(`${n}.${k} ${when}: ${w}`);
  };
  try {
    for (const a of offered) {
      await doAction("plugin_install", `${a.name}@${name}`);
      s = await back();
      if ((s.market.installed || []).some((i) => i.name === a.name)) added.push(a.name);
      const c = card(a.name);
      if (!c?.fields?.length) continue;
      typed[a.name] = Object.fromEntries(c.fields.map((f) => [f.key, invented(f, `${a.name}-${Date.now()}`)]));
      const r = await doAction("plugin_config", JSON.stringify({ plugin: a.name, values: typed[a.name] }));
      if (r.error) { fails.push(`${a.name}: not saved: ${r.error}`); delete typed[a.name]; continue; }
      seen.push(`${a.name}: ${c.fields.map((f) => `${f.key} (${f.kind})`).join(", ")}`);
    }
    expect(Object.keys(typed).length, "settings cards with fields").toBeGreaterThan(0);
    s = await back();
    await check("as saved");
    // she starts again, proven: her event stream ends (she went down), and on a local target her pid changes
    const pid = () => (DIR ? readFileSync(`${DIR}/nina.pid`, "utf8").trim() : "");
    const pid0 = pid(), down = endsSoon();
    await new Promise((r) => setTimeout(r, 500)); // the stream open before she is asked
    await doAction("plugin_restart", ""); // all of her: her service (office.sh's loop) starts her again
    expect(await down, "she did not start again: her event stream never ended").toBe(true);
    s = await back();
    if (DIR) expect(pid(), "she did not start again: her pid is the same").not.toBe(pid0);
    await check("after she started again");
    for (const n of Object.keys(typed)) {
      // as her card clears them: a field emptied, a secret forgotten ("-", its Forget button)
      const cleared = Object.fromEntries((card(n)?.fields || []).map((f) => [f.key, f.kind === "secret" ? "-" : ""]));
      const r = await doAction("plugin_config", JSON.stringify({ plugin: n, values: cleared }));
      if (r.error) { fails.push(`${n}: not cleared: ${r.error}`); continue; }
    }
    s = await back();
    for (const n of Object.keys(typed)) for (const f of card(n)?.fields || [])
      if (f.kind === "secret" ? f.set : f.value) fails.push(`${n}.${f.key}: not cleared: ${f.kind === "secret" ? "still set" : JSON.stringify(f.value)}`);
  } finally {
    for (const n of added) await doAction("plugin_uninstall", n);
    if (!addedAlready && name) await doAction("plugin_market_remove", name);
  }
  test.info().annotations.push({ type: "settings cards", description: seen.join("; ") });
  const end = await back();
  expect((end.market.installed || []).map((i) => i.name).sort(), "her store as before").toEqual(had);
  expect(end.plugins.map((p) => p.name), "her own plugins as before").toEqual(before);
  expect(fails, "fields not saved, not shown back, not kept or not cleared").toEqual([]);
  await page.goto("about:blank");
});

// P7: one plugin restarted alone (plugin_restart NAME, as her card's Restart): it comes back ready at a new generation,
// and every other plugin goes on (the same generation, still ready), her own plugins' tools as before. Every module
// plugin of the release's marketplace her premises admit is installed for it and waited for, then uninstalled.
// CONTROL: a plugin that is not running (one her premises keep from starting, or none of that name) is refused in words,
// and nothing restarts. Quiet hours: restarts, so not from 03:00 to 08:00.
const gens = (s) => Object.fromEntries((s.market.installed || []).map((i) => [i.name, `${i.state}#${i.generation}`]));
const toolsOf = (s) => Object.fromEntries(s.plugins.map((p) => [p.name, Object.keys(p.cards?.tools || {}).sort().join(",")]));

test("P7: a plugin restarted alone comes back, and the others go on", async ({ page }) => {
  test.skip(!MARKET, "no RELEASE_MARKETPLACE: office.sh STORE=1's DIR/marketplace");
  test.skip(quiet(), "quiet hours: no restart from 03:00 to 08:00");
  test.setTimeout(20 * 60_000);
  const first = await back();
  const before = first.plugins.map((p) => p.name), had = (first.market.installed || []).map((i) => i.name).sort();
  const addedAlready = (first.market.marketplaces || []).find((k) => k.from === MARKET);
  if (!addedAlready) expect((await doAction("plugin_market_add", MARKET)).error, "marketplace added").toBeUndefined();
  let s = await back();
  const name = (s.market.marketplaces || []).find((k) => k.from === MARKET)?.name;
  const offered = (s.market.available || []).filter((a) => a.marketplace === name && !before.includes(a.name) && !had.includes(a.name) &&
    !(a.needs || []).some((n) => !(s.market.has || []).includes(n)) && (a.kind === "endpoints" || a.kind === "full"));
  const fails = [], seen = [], added = [];
  try {
    for (const a of offered) {
      await doAction("plugin_install", `${a.name}@${name}`);
      s = await back();
      if ((s.market.installed || []).some((i) => i.name === a.name)) added.push(a.name);
    }
    const ready = async () => { // the running ones ready, at most a minute
      for (let i = 0; i < 30; i++) {
        s = await back();
        const g = gens(s);
        if (Object.values(g).every((v) => !v.startsWith("starting") && !v.startsWith("restarting"))) return g;
        await new Promise((r) => setTimeout(r, 2000));
      }
      return gens(s);
    };
    let g = await ready();
    const running = Object.keys(g).filter((n) => g[n].startsWith("ready#"));
    const refused = (s.market.installed || []).find((i) => i.started === false)?.name || "no-such-plugin";
    expect(running.length, "module plugins running to restart").toBeGreaterThan(1);
    const own = toolsOf(s);
    for (const n of running) {
      const r = await doAction("plugin_restart", n);
      const said = (await settings()).market?.last || "";
      if (r.error || !/restarted \(generation \d+\)/.test(said)) { fails.push(`${n}: restart: ${r.error || said}`); continue; }
      const after = await ready();
      const [st, gen] = after[n].split("#"), was = Number(g[n].split("#")[1]);
      if (st !== "ready" || !(Number(gen) > was)) fails.push(`${n}: after its restart ${after[n]}, was ${g[n]}`);
      for (const o of running) if (o !== n && after[o] !== g[o]) fails.push(`${o}: changed by ${n}'s restart: ${g[o]} -> ${after[o]}`);
      for (const [p, t] of Object.entries(toolsOf(s))) if (before.includes(p) && own[p] !== t) fails.push(`her own ${p}'s tools changed by ${n}'s restart: ${own[p]} -> ${t}`);
      seen.push(`${n} ${g[n]} -> ${after[n]}`);
      g = after;
    }
    const c = await doAction("plugin_restart", refused); // CONTROL
    const after = await ready();
    if (!/no plugin of that name running/.test(c.error || "")) fails.push(`CONTROL: ${refused}, not running, restarted: ${c.error || "no refusal"}`);
    for (const o of running) if (after[o] !== g[o]) fails.push(`CONTROL: ${o} changed by ${refused}'s refused restart`);
    seen.push(`CONTROL ${refused === "no-such-plugin" ? "(no plugin of that name)" : "(kept from starting by her premises)"} ${refused}: ${c.error}`);
  } finally {
    for (const n of added) await doAction("plugin_uninstall", n);
    if (!addedAlready && name) await doAction("plugin_market_remove", name);
  }
  test.info().annotations.push({ type: "restarted", description: seen.join("; ") });
  const end = await back();
  expect((end.market.installed || []).map((i) => i.name).sort(), "her store as before").toEqual(had);
  expect(end.plugins.map((p) => p.name), "her own plugins as before").toEqual(before);
  expect(fails, "restarts that did not come back, or touched another").toEqual([]);
  await page.goto("about:blank");
});

// P5: a plugin's tools used as a person would ask for them, typed to her and run by her tasks on the release's model
// (TASKS=local), judged by what was done: the plugin's tool called and its result, never her words (kept for the
// report). CONTROL: a request that needs none of it leaves it uncalled. A local target only (her event log). host: this
// machine's temperature, read; the others need their stand-ins (plugins/RELEASE-DESIGN.md).
test("P5 host: how warm this machine is, asked, is read by host's tool", async ({ page }) => {
  test.skip(!DIR, "no RELEASE_DIR: her event log, a local target's");
  test.skip(!(await settings()).plugins?.some((p) => p.name === "host"), "no host plugin here");
  test.setTimeout(12 * 60_000);
  const asked = await typedTask("How warm is this machine right now?");
  const read = asked.calls.filter((c) => c.name === "host_temperature");
  test.info().annotations.push({ type: "asked", description: `${asked.end}: ${read.map((c) => c.result).join(" | ").slice(0, 200)}; she said: ${String(asked.result).slice(0, 160)}` });
  expect(asked.end, "her task ended").toBe("done");
  // the model's miss apart from the plugin's: not chosen is the model's (a real finding at a release, one try), called
  // and no temperature is host's
  expect(read.length, "the model's: asked, host_temperature not chosen").toBeGreaterThan(0);
  expect(read.some((c) => /-?\d+(\.\d+)? ?°C/.test(c.result || "")), "host's: called, no temperature read").toBe(true);
  const control = await typedTask("What is 17 plus 25?"); // CONTROL: nothing of this machine's asked
  test.info().annotations.push({ type: "CONTROL", description: `${control.end}: calls ${control.calls.map((c) => c.name).join(", ") || "none"}; she said: ${String(control.result).slice(0, 120)}` });
  expect(control.end, "CONTROL ran: its task ended").toBe("done");
  expect(control.calls.filter((c) => c.name === "host_temperature").length, "CONTROL: host_temperature not called").toBe(0);
  await page.goto("about:blank");
});

// P5 on house premises (@house: release-check's stage 7; office premises keep these from her tasks). One request
// each, run by her tasks on the local model, judged by what was done: the plugin's tool called and what it answered
// (and, for feeds, its stand-in's own access log), never her words. CONTROL each time: a request needing none of it
// ends done with none of its tools called. A miss is named the model's (not chosen) or the plugin's (wrong answer).
async function p5(asking, tools, answered, what) {
  const asked = await typedTask(asking);
  const used = asked.calls.filter((c) => tools.test(c.name || ""));
  test.info().annotations.push({ type: "asked", description: `${asked.end}: ${used.map((c) => `${c.name}${c.args ? JSON.stringify(c.args) : ""} → ${(c.result || "").slice(0, 120)}`).join(" | ") || "none of its tools"}; she said: ${String(asked.result).slice(0, 140)}` });
  expect(asked.end, "her task ended").toBe("done");
  expect(used.length, `the model's: asked, none of ${tools} chosen`).toBeGreaterThan(0);
  expect(used.some((c) => answered.test(c.result || "")), `the plugin's: called, not ${what}`).toBe(true);
  const control = await typedTask("What is 17 plus 25?");
  test.info().annotations.push({ type: "CONTROL", description: `${control.end}: calls ${control.calls.map((c) => c.name).join(", ") || "none"}` });
  expect(control.end, "CONTROL ran: its task ended").toBe("done");
  expect(control.calls.filter((c) => tools.test(c.name || "")).length, "CONTROL: none of its tools called").toBe(0);
}

test("P5 travel @house: the next train, asked, is found by travel's tools on its stand-in", async ({ page }) => {
  test.skip(!DIR, "no RELEASE_DIR: her event log, a local target's");
  test.setTimeout(12 * 60_000);
  await ready("travel");
  await p5("When is the next train from here to the city?", /^travel_/, /"(departs|planned)"\s*:\s*"\d/, "a journey or departure with its time (faketravel's)");
  await page.goto("about:blank");
});

test("P5 kitchen @house: the pantry, asked with nothing kept, is read from her own store and nothing is made up", async ({ page }) => {
  test.skip(!DIR, "no RELEASE_DIR: her event log, a local target's");
  test.setTimeout(12 * 60_000);
  await ready("kitchen");
  await p5("What do we have in the pantry?", /^kitchen_/, /"stock"\s*:\s*\[\s*\].*kept by Nina \(no server\)/s, "her own store, empty (kitchen 0.6.0: nothing to set up)");
  await page.goto("about:blank");
});

test("P5 feeds @house: a followed feed, asked about, is read from it", async ({ page }) => {
  test.skip(!DIR || !MARKET, "no RELEASE_DIR or RELEASE_MARKETPLACE");
  test.skip(quiet(), "quiet hours: an install may restart her");
  test.setTimeout(15 * 60_000);
  const { createServer } = await import("node:http");
  const headline = `Invented headline ${Date.now()}: the release check's own feed`;
  const hits = [];
  const srv = createServer((q, r) => {
    hits.push(q.url);
    r.writeHead(200, { "Content-Type": "application/rss+xml" });
    r.end(`<?xml version="1.0"?><rss version="2.0"><channel><title>The release check's feed</title><link>http://127.0.0.1/</link><description>invented</description><item><title>${headline}</title><link>http://127.0.0.1/a</link><pubDate>${new Date().toUTCString()}</pubDate><description>Nothing real.</description></item></channel></rss>`);
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${srv.address().port}/feed.xml`;
  const first = await back();
  const had = (first.market.installed || []).map((i) => i.name);
  const addedAlready = (first.market.marketplaces || []).find((k) => k.from === MARKET);
  let name = addedAlready?.name, installed = false;
  // its own value put back after (claudia, 86df43d: "" would lose a value it had, and unset it follows BBC News)
  const before = (first.market.settings || []).find((c) => c.name === "feeds")?.fields?.find((f) => f.key === "feeds")?.value ?? "";
  try {
    if (!addedAlready) { expect((await doAction("plugin_market_add", MARKET)).error, "marketplace added").toBeUndefined(); name = (await back()).market.marketplaces.find((k) => k.from === MARKET).name; }
    if (!had.includes("feeds")) { expect((await doAction("plugin_install", `feeds@${name}`)).error, "feeds installed").toBeUndefined(); installed = true; }
    expect((await doAction("plugin_config", JSON.stringify({ plugin: "feeds", values: { feeds: url } }))).error, "its feed saved").toBeUndefined();
    await ready("feeds");
    // asked by its address: with none set at its first start the plugin follows BBC News by itself (its plugin.yaml),
    // and "my feeds" would read that from the web; the release check reads only its own feed, on 127.0.0.1
    await p5(`What's new in the feed at ${url}?`, /^feeds_|^nina_news_headlines$/, new RegExp(headline.slice(0, 30)), "the feed's own headline");
    expect(hits.length, "the feed itself was read (its access log)").toBeGreaterThan(0);
  } finally {
    await doAction("plugin_config", JSON.stringify({ plugin: "feeds", values: { feeds: before } }));
    if (installed) await doAction("plugin_uninstall", "feeds");
    if (!addedAlready && name) await doAction("plugin_market_remove", name);
    srv.close();
  }
  await page.goto("about:blank");
});
