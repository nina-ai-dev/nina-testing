// Her panel (the HTTP API a running Nina serves: /api/state, /api/do, /api/events), as the tests reach it: shared by
// the lifecycle suite (scripts/lifecycle.mjs) and the tester's checks (tester/run.mjs). Moved here from lifecycle.mjs
// unchanged, with its forward passed in.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// a tool event's result as one string, "status: text", whichever form her voice gave it ({status, text}, {done: ...}
// with "nothing: ..." when the call did not happen, or already a string); the object kept as raw
export function flat(e) {
  if (e?.ev !== "tool" || !e.result || typeof e.result !== "object") return e;
  const r = e.result, text = String(r.text ?? r.done ?? r.error ?? r.result ?? JSON.stringify(r));
  const status = r.status || (r.done !== undefined ? (/^nothing\b/.test(String(r.done)) ? "not done" : "done") : r.error ? "error" : "");
  return { ...e, raw: r, result: status ? `${status}: ${text}` : text };
}

// reforward(): an emulator's forward set again (another agent's emulator start restarts the adb server, and its
// forwards go with it); a no-op for a harness
export function client(url, { reforward = () => {} } = {}) {
  // her state; she may be starting again (an install or an uninstall ends her where her service starts her again):
  // waited for, two minutes at most
  const state = async () => {
    const end = Date.now() + 120_000; let err;
    while (Date.now() < end) {
      try { const r = await fetch(`${url}/api/state`, { signal: AbortSignal.timeout(15_000) }); if (r.ok) return await r.json(); err = new Error(`HTTP ${r.status}`); }
      catch (e) { err = e; }
      reforward();
      await sleep(2000);
    }
    throw new Error(`her panel did not answer for two minutes (${err?.message})`);
  };
  const market = async () => (await state()).facts?.settings?.market || {};
  const act = async (action, arg = "") => {
    await state(); // she is there before she is asked
    let r;
    try { r = await fetch(`${url}/api/do`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, arg }), signal: AbortSignal.timeout(180_000) }); }
    catch (e) { return { ok: false, unanswered: true, error: `no answer (${e.message}): she may be starting again`, body: {} }; }
    const body = await r.json().catch(() => ({}));
    return { ok: r.ok && !body.error, error: body.error || (r.ok ? "" : `HTTP ${r.status}`), body };
  };
  // her events from now on: until(pred, ms) resolves with the first event matching, or null
  const events = () => {
    const seen = []; const ctl = new AbortController(); const st = { ended: false, open: false };
    (async () => {
      try {
        const r = await fetch(`${url}/api/events`, { signal: ctl.signal });
        st.open = r.ok;
        const dec = new TextDecoder(); let buf = "";
        for await (const chunk of r.body) {
          buf += dec.decode(chunk, { stream: true }); let i;
          while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
            if (l.startsWith("data:")) { try { seen.push(flat(JSON.parse(l.slice(5)))); } catch {} } }
        }
      } catch {}
      // the stream ended by itself after it had opened: her process went (a restart). One that never opened is not a
      // restart (st.open false: the caller sees no events, and its checks say so)
      if (!ctl.signal.aborted && st.open) st.ended = true;
    })();
    const until = async (pred, ms) => { const end = Date.now() + ms; let k = 0;
      while (Date.now() < end) { for (; k < seen.length; k++) if (pred(seen[k])) return seen[k]; await sleep(100); } return null; };
    return { seen, until, close: () => ctl.abort(), get ended() { return st.ended; } };
  };
  return { url, state, market, act, events };
}
