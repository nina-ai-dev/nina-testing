// remote-mic.mjs: clips sent into her panel's remote microphone (/api/audio, as her screen on another device does),
// in real time, 20 ms frames of 16 kHz mono 16-bit, with quiet before, between and after. Nothing is played aloud, and
// no emulator microphone is needed (2026-12-18: an Android 16 AVD's own mic gave her only zeros, from any host source).
// Her voice coming back is counted, not played.
//
//   node remote-mic.mjs PANEL_URL [--lead S] [--gap S] [--tail S] CLIP.wav...      (WAV: 16 kHz mono s16; its header skipped)
import { readFileSync } from "node:fs";
const a = process.argv.slice(2);
const opt = { lead: 2, gap: 4, tail: 6 };
const clips = [];
let panel;
for (let i = 0; i < a.length; i++) {
  if (a[i].startsWith("--")) opt[a[i].slice(2)] = Number(a[++i]);
  else if (!panel) panel = a[i];
  else clips.push(a[i]);
}
if (!panel || !clips.length) { console.error("usage: node remote-mic.mjs PANEL_URL [--lead S] [--gap S] [--tail S] CLIP.wav..."); process.exit(2); }
const pcm = (f) => {
  const b = readFileSync(f);
  if (b.toString("ascii", 0, 4) !== "RIFF") return b;
  let o = 12;
  while (o + 8 <= b.length) { // the "data" chunk, wherever it is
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
const quiet = (s) => Buffer.alloc(Math.round(s * 50) * 640);
const parts = [quiet(opt.lead)];
clips.forEach((f, i) => { parts.push(pcm(f), quiet(i < clips.length - 1 ? opt.gap : opt.tail)); });
const all = Buffer.concat(parts);
const ws = new WebSocket(panel.replace(/^http/, "ws") + "/api/audio");
ws.binaryType = "arraybuffer";
let back = 0;
ws.onmessage = (m) => { if (typeof m.data !== "string") back++; };
ws.onerror = (e) => { console.error("remote mic:", e.message || e); process.exit(1); };
ws.onopen = async () => {
  ws.send(JSON.stringify({ mic: true, voice: true }));
  const t0 = performance.now();
  for (let i = 0, k = 0; i + 640 <= all.length; i += 640, k++) {
    ws.send(all.subarray(i, i + 640));
    const wait = t0 + (k + 1) * 20 - performance.now(); // real time, without drift
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  ws.send(JSON.stringify({ mic: false, voice: false }));
  setTimeout(() => { console.log(JSON.stringify({ sent_s: all.length / 32000, voice_frames_back: back })); ws.close(); process.exit(0); }, 300);
};
