// mic-session.mjs: one remote microphone kept open for a whole scene, as a person's phone screen is: her panel's
// /api/audio (remote-mic.mjs's channel), quiet streamed in real time between the lines, and each line said when
// asked over a local port. A new socket per line would be a new screen each time: it waits for the floor and she
// greets it ("How can I help you?") over the person's first words, which she does not hear while she speaks.
//
//   node mic-session.mjs PANEL_URL [--port 18999]        then turn.py --mic http://127.0.0.1:18999 ...
//   POST /say {"wavs": [CLIP.wav, ...], "gap": 1.2}  the clips said in turn (16 kHz mono s16), answered when sent
//   POST /close                                      the microphone off, the socket closed, this process ends
// Nothing is played aloud; her voice coming back is counted, not played.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const a = process.argv.slice(2);
const panel = a.find((x) => !x.startsWith("--") && a[a.indexOf(x) - 1] !== "--port");
const port = Number(a[a.indexOf("--port") + 1]) || 18999;
if (!panel) { console.error("usage: node mic-session.mjs PANEL_URL [--port N]"); process.exit(2); }

const FRAME = 640; // 20 ms of 16 kHz mono 16-bit
const pcm = (f) => {
  const b = readFileSync(f);
  if (b.toString("ascii", 0, 4) !== "RIFF") return b;
  let o = 12;
  while (o + 8 <= b.length) {
    const id = b.toString("ascii", o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === "fmt ") {
      const ch = b.readUInt16LE(o + 10), sr = b.readUInt32LE(o + 12), bits = b.readUInt16LE(o + 22);
      if (ch !== 1 || sr !== 16000 || bits !== 16) throw new Error(`${f}: ${sr} Hz, ${ch} ch, ${bits} bit; wanted 16 kHz mono 16-bit`);
    }
    if (id === "data") return b.subarray(o + 8, o + 8 + n);
    o += 8 + n + (n & 1);
  }
  throw new Error(`${f}: no data chunk`);
};
const quiet = (s) => Buffer.alloc(Math.round(s * 50) * FRAME);

let queue = []; // [{buf, off, done}]
let back = 0, open = false;
const ws = new WebSocket(panel.replace(/^http/, "ws") + "/api/audio");
ws.binaryType = "arraybuffer";
ws.onmessage = (m) => { if (typeof m.data !== "string") back++; };
ws.onerror = (e) => { console.error("mic session:", e.message || e); process.exit(1); };
ws.onclose = () => { console.error("mic session: her panel closed the socket"); process.exit(1); };
ws.onopen = () => {
  open = true;
  ws.send(JSON.stringify({ mic: true, voice: true }));
  const t0 = performance.now(), silent = Buffer.alloc(FRAME);
  let k = 0;
  const step = () => { // one frame every 20 ms, a line's or quiet, without drift
    const q = queue[0];
    if (q) {
      ws.send(q.buf.subarray(q.off, q.off + FRAME));
      q.off += FRAME;
      if (q.off + FRAME > q.buf.length) { queue.shift(); q.done(); }
    } else ws.send(silent);
    k++;
    setTimeout(step, Math.max(0, t0 + k * 20 - performance.now()));
  };
  step();
  console.log(JSON.stringify({ open: panel, port }));
};

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const reply = (code, v) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(v)); };
    if (req.method === "POST" && req.url === "/say") {
      if (!open) return reply(503, { error: "not open yet" });
      let j;
      try { j = JSON.parse(body); } catch { return reply(400, { error: "a JSON body" }); }
      const gap = j.gap ?? 1.2, parts = [];
      try { (j.wavs || []).forEach((f, i) => parts.push(pcm(f), quiet(i < j.wavs.length - 1 ? gap : 0.3))); } catch (e) { return reply(400, { error: e.message }); }
      const buf = Buffer.concat(parts), t = performance.now();
      if (buf.length < FRAME) return reply(400, { error: "no clips" });
      queue.push({ buf, off: 0, done: () => reply(200, { sent_s: buf.length / 32000, took_s: (performance.now() - t) / 1000, voice_frames_back: back }) });
      return;
    }
    if (req.method === "POST" && req.url === "/close") {
      reply(200, { voice_frames_back: back });
      ws.onclose = null;
      try { ws.send(JSON.stringify({ mic: false, voice: false })); } catch {}
      setTimeout(() => { ws.close(); process.exit(0); }, 300);
      return;
    }
    reply(404, { error: "POST /say or /close" });
  });
}).listen(port, "127.0.0.1");
