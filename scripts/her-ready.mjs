// her-ready.mjs: wait until her panel is ready for a run, after her restart: node scripts/her-ready.mjs PANEL [--timeout S]
//
// Ready means two things (s-4412c9f0, 2026-12-22). Her panel has answered /api/state twice, ~10 s apart, the second
// after the first: one answer straight after her start is not yet a panel that holds. And a page's link to her has
// connected: her event stream (/api/events, the one stream every screen of hers listens to) has sent its first status,
// with her mind up. The 12-22 baseline started its screens 19 s after her restart, and 11 agenda cases lost their
// connection ("other side closed") in their first step; the same cases after a clean start, with this condition met by
// hand, lost none. Exit 0 when ready, 1 (with what was missing) at the timeout.

const GAP_MS = 10_000;

async function stateOk(panel) {
  try {
    const r = await fetch(`${panel}/api/state`, { signal: AbortSignal.timeout(3000) });
    await r.arrayBuffer();
    return r.ok;
  } catch { return false; }
}

// streamUp: her event stream sends a status with her mind up within ms; the stream is closed after
async function streamUp(panel, ms = 8000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(`${panel}/api/events`, { signal: ac.signal, headers: { accept: "text/event-stream" } });
    if (!r.ok || !r.body) return false;
    const dec = new TextDecoder();
    let buf = "";
    for await (const chunk of r.body) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = /^event: (.*)$/m.exec(block)?.[1], data = /^data: (.*)$/m.exec(block)?.[1];
        if (ev !== "status" || !data) continue;
        try { if (JSON.parse(data).mind === true) return true; } catch { /* not JSON: on */ }
      }
    }
    return false;
  } catch { return false; } finally { clearTimeout(t); ac.abort(); }
}

// herReady: resolves {ready, why}; gap is the time between the two answers (tests make it short)
export async function herReady(panel, { timeoutMs = 180_000, gapMs = GAP_MS, poll = 2000 } = {}) {
  const end = Date.now() + timeoutMs;
  let first = 0, why = "her panel never answered";
  while (Date.now() < end) {
    const ok = await stateOk(panel);
    if (!ok) { if (first) why = "her panel answered, then not again"; first = 0; await sleep(poll); continue; }
    if (!first) { first = Date.now(); why = "her panel answered once, not again"; await sleep(gapMs); continue; }
    if (Date.now() - first < gapMs) { await sleep(gapMs - (Date.now() - first)); continue; }
    if (await streamUp(panel)) return { ready: true, why: "" };
    why = "her panel answered twice, her event stream sent no status with her mind up";
    first = 0; await sleep(poll);
  }
  return { ready: false, why };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (import.meta.url === `file://${process.argv[1]}`) {
  const [panel] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const ti = process.argv.indexOf("--timeout");
  if (!panel) { console.error("usage: node scripts/her-ready.mjs PANEL [--timeout S]"); process.exit(2); }
  const t0 = Date.now();
  const r = await herReady(panel.replace(/\/$/, ""), { timeoutMs: ti > 0 ? +process.argv[ti + 1] * 1000 : 180_000 });
  if (r.ready) console.log(`her-ready: ${panel} ready after ${Math.round((Date.now() - t0) / 1000)} s`);
  else { console.error(`her-ready: ${panel} not ready: ${r.why}`); process.exit(1); }
}
