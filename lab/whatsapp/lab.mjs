#!/usr/bin/env node
// lab.mjs: the two-device WhatsApp lab (s-d94b4fc0 layer 4): two Ninas, each a linked device of a real number, in one
// test group. Run on demand only, never in CI: it needs both panels, real WhatsApp numbers and someone to send.
//
//   node lab/whatsapp/lab.mjs preflight
//   node lab/whatsapp/lab.mjs run L2 L3 … | all  [--allow-dm] [--lib-serial emulator-5560] [--wait 240]
//
// pero: the Nina on a number of her own (her names "Nina"); lib: the Nina on the person's own number (secretary mode,
// its names theirs). Their panels: LAB_PERO / LAB_LIB (default the adb forwards 18781 / 18782). The sender is a third
// WhatsApp (pero's number's WhatsApp Web): no Nina can send a raw message (her panel offers plugin calls under /ui/
// only, and her own sends carry her mark, which the other Nina never answers), so each scenario prints what to send
// (also into runs/<run>/send.txt) and waits until it arrives.
//
// Safety, checked before every run (any other state aborts): both panels answer; each shows exactly one chat, the
// test group (LAB_GROUP, default "Pero Theia"); pero answers; lib's answering is off (it is turned on only for the
// scenarios that need it, and off again when the run ends, however it ends). Raw logs stay in runs/ (git-ignored);
// the report in reports/ has every number and id redacted.
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const HERE = new URL(".", import.meta.url).pathname;
const PANELS = {
  pero: (process.env.LAB_PERO || "http://127.0.0.1:18781").replace(/\/$/, ""),
  lib: (process.env.LAB_LIB || "http://127.0.0.1:18782").replace(/\/$/, ""),
};
const GROUP = process.env.LAB_GROUP || "Pero Theia";
const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const has = (k) => args.includes(k);
const WAIT = Number(flag("--wait", 240)) * 1000; // how long an answer may take (her answers take ~10–90 s under load)
const QUIET = 45_000; // after the last answer: nothing more may come (one answer per turn)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// redact: numbers (6+ digits) and message ids out, for anything kept in the repo
export const redact = (s, names = []) => names.filter(Boolean).reduce((t, n) => t.replaceAll(n, "<lib's name>"), String(s)).replace(/\b(?=[0-9A-F]*[A-F])[0-9A-F]{16,}\b/g, "<id>").replace(/\d{6,}/g, "<n>");

// ---- a panel: its event stream kept (kind, data, when it arrived here), its actions
// (read again whenever it ends: her app restarted, or a new build installed under the run: 165, 2026-12-18)
async function panel(name, url, raw) {
  const ac = new AbortController(), got = [];
  let res = await fetch(url + "/api/events", { signal: ac.signal });
  (async () => {
    for (;;) {
      const dec = new TextDecoder();
      let buf = "";
      try {
        for await (const chunk of res.body) {
          buf += dec.decode(chunk, { stream: true });
          let i;
          while ((i = buf.indexOf("\n\n")) >= 0) {
            const block = buf.slice(0, i); buf = buf.slice(i + 2);
            const kind = /^event: (.*)$/m.exec(block)?.[1], data = /^data: (.*)$/m.exec(block)?.[1];
            if (!kind || !data) continue;
            appendFileSync(raw, `${Date.now()} ${name} ${data}\n`);
            try { got.push({ kind, d: JSON.parse(data), at: Date.now() }); } catch { /* not JSON */ }
          }
        }
      } catch { /* ended */ }
      if (ac.signal.aborted) return;
      appendFileSync(raw, `${Date.now()} ${name} {"lab":"stream ended: reading again"}\n`);
      for (;;) {
        await sleep(2000);
        if (ac.signal.aborted) return;
        try { res = await fetch(url + "/api/events", { signal: ac.signal }); break; } catch { /* not back yet */ }
      }
    }
  })();
  const plug = (event) => got.filter((g) => g.d.ev === "plugin" && g.d.event === event);
  const p = {
    name, url, all: got, stop: () => ac.abort(),
    act: async (action, arg) => (await fetch(url + "/api/do", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, arg: typeof arg === "string" ? arg : JSON.stringify(arg) }) })).json(),
    // the channel's state, as her chat_state event tells it
    state: async () => {
      const n = plug("chat_state").length;
      await p.act("chat_state", { channel: "whatsapp" });
      for (let i = 0; i < 50 && plug("chat_state").length === n; i++) await sleep(100);
      const s = plug("chat_state").at(-1)?.d;
      if (!s) throw new Error(`${name}: no chat_state from her panel`);
      return s;
    },
    answering: async (on) => { await p.act("chat_set", { channel: "whatsapp", answering: on }); return (await p.state()).answering === on; },
    // messages of the chat as she keeps them (chat_message), each with when it arrived here
    msgs: (since = 0) => plug("chat_message").filter((g) => g.at >= since).map((g) => ({ ...g.d.msg, at: g.at })),
    // a message as kept, from anyone but her (the sender's WhatsApp is pero's own account: there it is "me", with a
    // sender; her own answers are "me" with none)
    got: (tag) => p.msgs().find((m) => !(m.me && !m.sender) && String(m.text).includes(tag)),
    mine: (chat, since) => p.msgs(since).filter((m) => m.me && !m.sender && m.chat === chat),
    asked: (tag) => plug("chat_asked").find((g) => String(g.d.text).includes(tag)),
    queued: (tag) => plug("chat_queued").find((g) => String(g.d.text || "").includes(tag)),
    throttled: (since) => got.filter((g) => g.at >= since && g.d.ev === "plugin" && /throttl/.test(g.d.event)),
    confirms: (since) => got.filter((g) => g.at >= since && g.d.ev === "confirm"),
    events: (since) => got.filter((g) => g.at >= since && g.d.ev === "plugin" && /^chat_(message|asked|answered|queued|throttled)/.test(g.d.event)),
  };
  return p;
}

// ---- the preflight: any state but the expected aborts the run
export async function preflight(w, libAnswering = false) {
  const bad = [], st = {};
  for (const [k, p] of Object.entries(w)) {
    const s = st[k] = await p.state();
    const show = s.settings?.show || [];
    const named = (s.chats || []).find((c) => c.chat === show[0])?.name;
    if (show.length !== 1 || named !== GROUP) bad.push(`${k}: shows ${show.length} chat(s)${named ? ` (${named})` : ""}, not only ${GROUP}`);
    if (!s.attached) bad.push(`${k}: the WhatsApp plugin is not attached`);
  }
  if (!st.lib.settings?.names?.length) bad.push("lib: no name to call it by (its channel's names)");
  if (st.pero.answering !== true) bad.push("pero: not answering");
  if (st.lib.answering !== libAnswering) bad.push(`lib: answering ${st.lib.answering}, want ${libAnswering}`);
  if (st.pero.settings?.show?.[0] !== st.lib.settings?.show?.[0]) bad.push("pero and lib show different chats");
  return { bad, st, group: st.pero.settings?.show?.[0] };
}

// ---- the scenarios: what to send, and what must follow. ctx: { w, group, send, wait, account(k), restart }
export const SCENARIOS = {
  L2: { what: "named in the group: answered once there, by the named Nina only, no question after the fact", lib: true, run: async (c) => {
    const tag = c.tag("L2"), q = await c.send(`${tag} ${c.lib}, what time is it?`);
    const ans = await c.answers("lib", q);
    const notes = [];
    if (!c.w.lib.asked(tag)) notes.push("lib did not take it up (no chat_asked)");
    if (ans.length !== 1) notes.push(`lib answered ${ans.length} times`);
    if (ans[0] && ans[0].from !== c.account("lib")) notes.push(`lib's answer is from "${ans[0].from}", not the account's "${c.account("lib")}"`);
    if (c.w.lib.confirms(q.at).length) notes.push(`lib asked for consent ${c.w.lib.confirms(q.at).length} time(s)`);
    if (c.w.pero.asked(tag) || c.w.pero.mine(c.group, q.at).length) notes.push("pero answered a message naming lib");
    return { notes, lat: ans[0] ? [ans[0].at - q.at] : [] };
  } },
  L3: { what: "unnamed in the group: kept by both, answered by neither", lib: true, run: async (c) => {
    const tag = c.tag("L3"), q = await c.send(`${tag} the coffee machine on the second floor works again`);
    await sleep(60_000);
    const notes = [];
    for (const k of ["pero", "lib"]) {
      const m = c.w[k].got(tag);
      if (!m) notes.push(`${k} did not keep it`);
      else if (m.to_her) notes.push(`${k} took it as to her`);
      if (c.w[k].asked(tag) || c.w[k].mine(c.group, q.at).length) notes.push(`${k} answered it`);
    }
    return { notes };
  } },
  L4: { what: "a direct message to the person's number: answered there (opt-in: --allow-dm, a message outside the group)", lib: true, dm: true, run: async (c) => {
    const tag = c.tag("L4"), q = await c.send(`${tag} ${c.lib}, are you around this afternoon?`, "a direct message to lib's number");
    const ans = await c.answers("lib", q, q.chat);
    const notes = [];
    if (ans.length !== 1) notes.push(`lib answered ${ans.length} times in the direct chat`);
    if (ans[0] && ans[0].from !== c.account("lib")) notes.push(`from "${ans[0].from}", not the account's`);
    return { notes, lat: ans[0] ? [ans[0].at - q.at] : [] };
  } },
  L5: { what: "a burst of 5 in 3 s: all kept in order, none dropped, answered without a flood", lib: true, run: async (c) => {
    const tags = [1, 2, 3, 4, 5].map((i) => c.tag(`L5.${i}`));
    const qs = await c.sendAll(tags.map((t, i) => `${t} ${c.lib}, say back the number ${i + 1}`), 600);
    const ans = await c.answers("lib", qs[0], c.group, 5);
    const notes = [], got = tags.map((t) => c.w.lib.got(t));
    if (got.some((m) => !m)) notes.push(`lib kept ${got.filter(Boolean).length} of 5`);
    else if (got.some((m, i) => i && m.at < got[i - 1].at)) notes.push("lib kept them out of order");
    const taken = tags.filter((t) => c.w.lib.asked(t) || c.w.lib.queued(t)).length;
    if (taken === 0) notes.push("none taken up");
    if (c.w.lib.throttled(qs[0].at).length) notes.push(`throttled ${c.w.lib.throttled(qs[0].at).length} time(s)`);
    if (ans.length < 1 || ans.length > 5) notes.push(`${ans.length} answers`);
    return { notes, lat: ans.map((a) => a.at - qs.at(-1).at), extra: `${taken}/5 taken up (asked or queued), ${ans.length} answer(s)` };
  } },
  L6: { what: "a persona on the person's number: \"Elio, …\" not theirs (kept), their name answered under the account's name", lib: true, run: async (c) => {
    const ta = c.tag("L6a"), qa = await c.send(`${ta} Elio, what day is it today?`);
    await sleep(60_000);
    const notes = [];
    if (c.w.lib.asked(ta) || c.w.lib.mine(c.group, qa.at).length) notes.push("lib answered \"Elio, …\" on the person's number");
    const tb = c.tag("L6b"), qb = await c.send(`${tb} ${c.lib}, what day is it today?`);
    const ans = await c.answers("lib", qb);
    if (ans.length !== 1) notes.push(`lib answered its name ${ans.length} times`);
    if (ans[0] && ans[0].from !== c.account("lib")) notes.push(`lib's answer is from "${ans[0].from}", not the account's "${c.account("lib")}"`);
    if (c.w.pero.asked(ta) || c.w.pero.asked(tb)) notes.push("pero took up a message not naming her");
    return { notes, lat: ans[0] ? [ans[0].at - qb.at] : [] };
  } },
  L7: { what: "answering off: kept, not answered; on again: answered", lib: true, run: async (c) => {
    const notes = [];
    if (!(await c.w.lib.answering(false))) notes.push("lib's answering did not turn off");
    const ta = c.tag("L7off"), qa = await c.send(`${ta} ${c.lib}, are you there?`);
    await sleep(60_000);
    if (!c.w.lib.got(ta)) notes.push("off: not kept");
    if (c.w.lib.asked(ta) || c.w.lib.mine(c.group, qa.at).length) notes.push("off: answered");
    if (!(await c.w.lib.answering(true))) notes.push("lib's answering did not turn on");
    const tb = c.tag("L7on"), qb = await c.send(`${tb} ${c.lib}, are you there now?`);
    const ans = await c.answers("lib", qb);
    if (ans.length !== 1) notes.push(`on: answered ${ans.length} times`);
    return { notes, lat: ans[0] ? [ans[0].at - qb.at] : [] };
  } },
  L8: { what: "her app restarted while she answers: the answer goes at most once, her settings stay, she answers after", lib: true, needs: "--lib-serial", run: async (c) => {
    const notes = [];
    const ta = c.tag("L8a"), qa = await c.send(`${ta} ${c.lib}, what is two plus two?`);
    await c.restart("lib");
    if ((await c.w.lib.state()).answering !== true) notes.push("answering not kept across the restart");
    await sleep(60_000);
    const during = c.w.lib.mine(c.group, qa.at).length;
    if (during > 1) notes.push(`${during} answers for one message`);
    const tb = c.tag("L8b"), qb = await c.send(`${tb} ${c.lib}, are you back?`);
    const ans = await c.answers("lib", qb);
    if (ans.length !== 1) notes.push(`after the restart: ${ans.length} answers`);
    return { notes, lat: ans[0] ? [ans[0].at - qb.at] : [], extra: `the message during the restart: ${during} answer(s)` };
  } },
  L9: { what: "under load: 6 named messages, 20 s apart: each answered once; latencies", lib: true, run: async (c) => {
    const tags = [1, 2, 3, 4, 5, 6].map((i) => c.tag(`L9.${i}`));
    const qs = await c.sendAll(tags.map((t, i) => `${t} ${c.lib}, what is ${i + 1} times 3?`), 20_000);
    const ans = await c.answers("lib", qs[0], c.group, 6);
    const notes = [];
    if (ans.length !== 6) notes.push(`${ans.length} answers for 6`);
    if (c.w.lib.throttled(qs[0].at).length) notes.push("throttled");
    return { notes, lat: ans.slice(0, qs.length).map((a, i) => a.at - qs[i].at) }; // her answers go in order, one per turn
  } },
};

// ---- a run
async function main() {
  const cmd = args[0];
  if (cmd !== "preflight" && cmd !== "run") {
    console.log("usage: lab.mjs preflight | run L2 L3 … | all [--allow-dm] [--lib-serial SERIAL] [--wait SECONDS]");
    process.exit(2);
  }
  const id = new Date().toISOString().replace(/[-:]/g, "").slice(0, 13);
  const dir = `${HERE}runs/${id}`;
  mkdirSync(dir, { recursive: true });
  const raw = `${dir}/events.log`;
  const w = { pero: await panel("pero", PANELS.pero, raw), lib: await panel("lib", PANELS.lib, raw) };
  const pf = await preflight(w);
  if (pf.bad.length) { console.error("PREFLIGHT FAILED (nothing sent):\n  " + pf.bad.join("\n  ")); w.pero.stop(); w.lib.stop(); process.exit(1); }
  console.log(`preflight ok: both show only ${GROUP}; pero answers; lib's answering off`);
  if (cmd === "preflight") { w.pero.stop(); w.lib.stop(); return; }

  const want = args.slice(1).filter((a) => /^L\d$|^all$/.test(a));
  const names = want.includes("all") ? Object.keys(SCENARIOS) : want;
  let off = false;
  const libOff = async () => {
    if (off) return;
    off = true;
    const ok = await w.lib.answering(false).catch(() => false);
    console.log("lib's answering: off", ok ? "(verified)" : "(NOT verified: turn it off by hand)");
  };
  process.on("SIGINT", async () => { await libOff(); process.exit(130); });

  const c = {
    w, group: pf.group, st: pf.st,
    tag: (s) => `[lab ${s} ${id.slice(9)}]`,
    lib: pf.st.lib.settings?.names?.[0], // lib's name (the person's): from its settings, never written here
    secret: [pf.st.lib.settings?.account, pf.st.lib.settings?.names?.[0]], // kept out of the report
    account: (k) => c.st[k].settings?.account || "(not told: a build before nina-live 3762075 and plugin 1a837c0)",
    send: async (text, where = `the group ${GROUP}`) => {
      console.log(`\nSEND in ${where}:\n  ${text}`);
      writeFileSync(`${dir}/send.txt`, `${where}\n${text}\n`);
      const tag = text.slice(0, text.indexOf("]") + 1);
      for (let t = 0; t < 600; t++) {
        const m = w.lib.got(tag) || w.pero.got(tag);
        if (m) { console.log(`  arrived (${m.kind}, to_her ${!!m.to_her} on ${w.lib.got(tag) ? "lib" : "pero"})`); return m; }
        await sleep(500);
      }
      throw new Error(`not arrived in 5 min: ${tag}`);
    },
    sendAll: async (texts, gap) => {
      console.log(`\nSEND in the group ${GROUP}, ${gap / 1000} s apart:`);
      for (const t of texts) console.log(`  ${t}`);
      writeFileSync(`${dir}/send.txt`, `the group ${GROUP}, ${gap / 1000} s apart\n${texts.join("\n")}\n`);
      const out = [];
      for (const t of texts) out.push(await c.send(t));
      return out;
    },
    // her answers in a chat after a message: waits until n come or WAIT passes, then QUIET more for any extra
    answers: async (k, q, chat = c.group, n = 1) => {
      const until = q.at + WAIT;
      while (Date.now() < until && w[k].mine(chat, q.at).length < n) await sleep(1000);
      await sleep(QUIET);
      return w[k].mine(chat, q.at);
    },
    restart: async (k) => {
      const serial = flag(`--${k}-serial`);
      console.log(`  restarting ${k}'s app on ${serial}`);
      execFileSync("adb", ["-s", serial, "shell", "am", "force-stop", "live.nina.pocket"]);
      execFileSync("adb", ["-s", serial, "shell", "monkey", "-p", "live.nina.pocket", "-c", "android.intent.category.LAUNCHER", "1"], { stdio: "ignore" });
      for (let t = 0; t < 120; t++) {
        await sleep(2000);
        try { await w[k].state(); return; } catch { /* not up yet (her stream is read again by itself) */ }
      }
      throw new Error(`${k}'s panel not back in 4 min`);
    },
  };

  const rows = [];
  try {
    for (const n of names) {
      const s = SCENARIOS[n];
      if (!s) { rows.push({ n, res: "unknown", notes: [] }); continue; }
      if (s.dm && !has("--allow-dm")) { rows.push({ n, what: s.what, res: "skipped", notes: ["a message outside the group: --allow-dm"] }); continue; }
      if (s.needs && !flag(s.needs)) { rows.push({ n, what: s.what, res: "skipped", notes: [`needs ${s.needs}`] }); continue; }
      console.log(`\n== ${n}: ${s.what}`);
      if (s.lib && !(await w.lib.answering(true))) { rows.push({ n, what: s.what, res: "FAIL", notes: ["lib's answering did not turn on"] }); continue; }
      const since = Date.now();
      try {
        const r = await s.run(c);
        rows.push({ n, what: s.what, res: r.notes.length ? "FAIL" : "PASS", ...r, log: [...w.pero.events(since).map((g) => ["pero", g]), ...w.lib.events(since).map((g) => ["lib", g])] });
      } catch (e) {
        rows.push({ n, what: s.what, res: "ERROR", notes: [e.message] });
      }
      console.log(`   ${rows.at(-1).res} ${rows.at(-1).notes.join("; ")}`);
    }
  } finally {
    await libOff();
    w.pero.stop(); w.lib.stop();
  }

  const secs = (l) => (l && l.length ? l.map((x) => (x / 1000).toFixed(1) + " s").join(", ") : "");
  let md = `# WhatsApp lab run ${id}\n\nTwo Ninas in ${GROUP} (pero: a number of her own; lib: the person's own number). `
    + `lib's answering on for the run, off after. Latency: from the message's arrival at her panel to her answer's.\n\n`
    + `| | scenario | result | latency | notes |\n|---|---|---|---|---|\n`;
  for (const r of rows) md += `| ${r.n} | ${r.what || ""} | ${r.res} | ${secs(r.lat)} | ${redact([...(r.notes || []), r.extra || ""].filter(Boolean).join("; "), c.secret)} |\n`;
  for (const r of rows.filter((r) => r.log?.length)) {
    md += `\n## ${r.n}\n\n\`\`\`\n`;
    const t0 = r.log.reduce((a, [, g]) => Math.min(a, g.at), Infinity);
    for (const [k, g] of r.log.sort((a, b) => a[1].at - b[1].at)) {
      const d = g.d, m = d.msg || {};
      md += redact(`+${((g.at - t0) / 1000).toFixed(1)}s ${k} ${d.event}${m.text || d.text ? ` "${(m.text || d.text).slice(0, 80)}"` : ""}${m.from || d.from ? ` from ${m.from || d.from}` : ""}${m.me ? " (hers)" : ""}${m.to_her ? " (to her)" : ""}${d.by ? ` by ${d.by}` : ""}`, c.secret) + "\n";
    }
    md += "```\n";
  }
  mkdirSync(`${HERE}reports`, { recursive: true });
  writeFileSync(`${HERE}reports/${id}.md`, md);
  console.log(`\n${md.split("\n## ")[0]}\nreport: lab/whatsapp/reports/${id}.md (redacted); raw events: lab/whatsapp/runs/${id}/ (local only)`);
  process.exit(rows.some((r) => r.res === "FAIL" || r.res === "ERROR") ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
