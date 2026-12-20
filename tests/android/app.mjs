// The android project's fixture: the real Nina Pocket on an Android emulator, her screen read and driven through its
// WebView's DevTools socket (adb forward). Playwright's connectOverCDP needs browser features a WebView has not
// (Browser.setDownloadBehavior), and its _android mode reads every device adb sees (the phones on this machine's USB
// too): this talks to one page over the DevTools protocol, on one emulator only.
//
// The app: nina-pocket's EMULATOR=1 build (out/nina-pocket-arm64-emulator.apk: arm64 under the x86_64 emulator's ARM
// translation), installed and set up (her Google sign-in) by a person; DEBUGGABLE=1 or not, the WebView's inspector is
// on. ANDROID_SERIAL picks the emulator (an emulator-NNNN serial, nothing else); else the only one running.
import { test as base, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";

const PKG = "live.nina.pocket";
export const adbPath = [process.env.ANDROID_HOME && `${process.env.ANDROID_HOME}/platform-tools/adb`, `${homedir()}/Android/Sdk/platform-tools/adb`]
  .find((p) => p && existsSync(p)) || "adb";

export function emulator() {
  const want = process.env.ANDROID_SERIAL;
  if (want && !/^emulator-\d+$/.test(want)) throw new Error(`ANDROID_SERIAL=${want}: an emulator's serial only (emulator-NNNN)`);
  const up = execFileSync(adbPath, ["devices"], { encoding: "utf8" }).split("\n")
    .map((l) => l.split(/\s+/)).filter(([s, st]) => /^emulator-\d+$/.test(s) && st === "device").map(([s]) => s);
  if (want) { if (!up.includes(want)) throw new Error(`${want} is not running`); return want; }
  if (up.length !== 1) throw new Error(`${up.length} emulators running (${up.join(", ") || "none"}): set ANDROID_SERIAL`);
  return up[0];
}

export const adb = (serial, ...args) => execFileSync(adbPath, ["-s", serial, ...args], { encoding: "utf8" }).trim();

// one page's DevTools session: evaluate (a function and its JSON arguments), send, the events seen
export async function devtools(port) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const t = list.find((t) => t.type === "page" && /\/nina\/shell\.html/.test(t.url));
  if (!t) throw new Error(`no shell.html page in the app's WebView (${list.map((t) => t.url).join(", ")})`);
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("the WebView's DevTools socket refused")); });
  let id = 0; const wait = new Map(); const events = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } else events.push(d); };
  // a call never waits forever: the socket closes when the app restarts (a plugin's install starts her again), and a
  // promise left pending then held nothing alive, so node exited mid-run with no error (the tester, 2026-12-20)
  ws.onclose = () => { for (const [, f] of wait) f({ error: { message: "the WebView's DevTools socket closed (the app restarted?)" } }); wait.clear(); };
  const send = (method, params = {}, ms = 120_000) => new Promise((ok, no) => {
    if (ws.readyState !== WebSocket.OPEN) return no(new Error(`${method}: the WebView's DevTools socket is closed`));
    const i = ++id;
    const timer = setTimeout(() => { wait.delete(i); no(new Error(`${method}: no answer in ${ms / 1000} s`)); }, ms);
    wait.set(i, (d) => { clearTimeout(timer); d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result); });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async (fn, ...args) => {
    const r = await send("Runtime.evaluate", { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return { url: t.url, send, evaluate, events, close: () => ws.close(),
    requests: () => events.filter((e) => e.method === "Network.requestWillBeSent").map((e) => e.params.request),
    screenshot: async () => Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64") };
}

export const test = base.extend({
  // the app on the emulator, her screen freshly loaded: { serial, page (DevTools), adb(...) }
  app: async ({}, use) => {
    const serial = emulator();
    const pid = adb(serial, "shell", "pidof", PKG);
    if (!pid) throw new Error(`${PKG} is not running on ${serial}: install nina-pocket's EMULATOR=1 build, open it, set it up`);
    const port = 9400 + Number(serial.split("-")[1]) % 100;
    adb(serial, "forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
    let page = await devtools(port);
    await page.send("Page.enable");
    await page.send("Page.navigate", { url: page.url }); // her screen as the app opens it, nothing left open
    page.close();
    await expect.poll(async () => {
      try { // her screen connected to her: her status in (until then "Nina is not running here", her switches disabled)
        const p = await devtools(port);
        const ok = await p.evaluate(() => { const b = document.querySelector("nina-card")?.shadowRoot?.querySelector('button[data-p="mic"]'); return !!b && !b.disabled; });
        p.close(); return ok;
      } catch { return false; }
    }, { timeout: 20_000, message: "her screen connected to her" }).toBe(true);
    page = await devtools(port);
    await page.send("Network.enable");
    await use({ serial, page, adb: (...a) => adb(serial, ...a) });
    page.close();
    adb(serial, "forward", "--remove", `tcp:${port}`);
  },
});
export { expect };
