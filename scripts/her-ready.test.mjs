// her-ready.test.mjs: the readiness gate (scripts/her-ready.mjs) against invented panels: node --test scripts/her-ready.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { herReady } from "./her-ready.mjs";

// a panel: state(n) answers the nth /api/state (true: 200), status is what /api/events sends first (null: nothing)
function panel({ state = () => true, status = { mind: true } } = {}) {
  let n = 0;
  const srv = http.createServer((req, res) => {
    if (req.url === "/api/state") {
      if (!state(++n)) { req.socket.destroy(); return; } // her panel gone: the other side closed
      res.writeHead(200, { "content-type": "application/json" }); res.end("{}"); return;
    }
    if (req.url === "/api/events") {
      res.writeHead(200, { "content-type": "text/event-stream" });
      if (status) res.write(`event: status\ndata: ${JSON.stringify(status)}\n\n`);
      return; // held open, as hers is
    }
    res.writeHead(404); res.end();
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r({ url: `http://127.0.0.1:${srv.address().port}`, close: () => { srv.closeAllConnections(); srv.close(); } })));
}

const quick = { gapMs: 300, poll: 50 };

test("a panel that answers once, then not again, is not ready", async () => {
  const p = await panel({ state: (n) => n === 1 });
  try {
    const r = await herReady(p.url, { ...quick, timeoutMs: 1500 });
    assert.equal(r.ready, false);
    assert.match(r.why, /answered/);
  } finally { p.close(); }
});

test("a panel that answers but whose event stream sends no status is not ready", async () => {
  const p = await panel({ status: null });
  try {
    const r = await herReady(p.url, { ...quick, timeoutMs: 1500 });
    assert.equal(r.ready, false);
    assert.match(r.why, /event stream/);
  } finally { p.close(); }
});

test("a status with her mind not up yet is not ready", async () => {
  const p = await panel({ status: { mind: false } });
  try {
    assert.equal((await herReady(p.url, { ...quick, timeoutMs: 1500 })).ready, false);
  } finally { p.close(); }
});

test("CONTROL: a panel that answers twice, a gap apart, with her mind up on the stream, is ready after the gap", async () => {
  const p = await panel();
  try {
    const t0 = Date.now();
    const r = await herReady(p.url, { ...quick, timeoutMs: 5000 });
    assert.deepEqual(r, { ready: true, why: "" });
    assert.ok(Date.now() - t0 >= quick.gapMs, "not before the second answer, a gap after the first");
  } finally { p.close(); }
});
