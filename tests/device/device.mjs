// The device project's fixture: Nina Pocket as installed (a release build too: no DevTools, no debuggable app), on the
// emulator or on a tablet, through her panel (adb forward) and what Android says of her process. One device only:
//   ANDROID_SERIAL=emulator-NNNN   an emulator (else the only one running)
//   NINA_TABLET=<serial>           a real tablet, named by the person who lends it to the test; never picked by itself
// (its adb server on another port: ANDROID_ADB_SERVER_PORT, adb's own variable). It reads; what it asks her changes nothing.
import { test as base, expect } from "@playwright/test";
import { adb as run, emulator } from "../android/app.mjs";

const PKG = "live.nina.pocket", PORT = 9470;

export const test = base.extend({
  device: [async ({}, use) => {
    const serial = process.env.NINA_TABLET || emulator();
    const adb = (...a) => run(serial, ...a).replace(/\r/g, "");
    const pid = () => { try { return adb("shell", "pidof", PKG); } catch { return ""; } };
    if (!pid()) throw new Error(`${PKG} is not running on the device: open it`);
    adb("forward", `tcp:${PORT}`, "tcp:8770");
    const url = `http://127.0.0.1:${PORT}`;
    const state = async () => (await fetch(`${url}/api/state`, { signal: AbortSignal.timeout(10_000) })).json();
    const act = async (action, arg) => (await fetch(`${url}/api/do`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, arg }), signal: AbortSignal.timeout(60_000) })).json();
    // her process's CPU over s seconds, in percent of one core (utime + stime, 100 ticks a second)
    const ticks = (p) => { const f = adb("shell", "cat", `/proc/${p}/stat`).replace(/^.*\) /, "").split(" "); return Number(f[11]) + Number(f[12]); };
    const cpu = async (s) => { const p = pid(), t = ticks(p), at = Date.now(); await new Promise((r) => setTimeout(r, s * 1000)); return (ticks(p) - t) / ((Date.now() - at) / 1000); };
    const kb = (file, key) => Number(adb("shell", "cat", file).match(new RegExp(`^${key}:\\s+(\\d+)`, "m"))?.[1]);
    await use({ adb, pid, state, act, cpu, market: async () => (await state()).facts?.settings?.market,
      rssMB: () => kb(`/proc/${pid()}/status`, "VmRSS") / 1024, totalMB: () => kb("/proc/meminfo", "MemTotal") / 1024 });
    adb("forward", "--remove", `tcp:${PORT}`);
  }, { scope: "test" }],
});
export { expect };
