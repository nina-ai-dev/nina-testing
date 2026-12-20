// Where the tester looks and acts. Every target is the same small interface:
//   { name, evaluate(expression) -> value, screenshot() -> png Buffer, close() }
// so the agent never knows whether it drives Chromium or the Pocket's WebView on a lab emulator.
//
// Targets by an allowlist only: a page on this machine (the fake panel, the localhost harness) and the lab emulators.
// Never the household Nina, never a phone on USB, never a page elsewhere.
import { chromium as pwChromium } from "@playwright/test";
import { emulator, adb, devtools } from "../tests/android/app.mjs";
import { LIB } from "./page.mjs";

const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;
const HOUSEHOLD = /:8770\//; // the household Nina's panel on this machine: read-only for the tester, so never a target
const LAB = new Set(["emulator-5580", "emulator-5554", "emulator-5562"]);

// a page in Chromium (headless): the fake panel (npm run fake) or a harness Nina on this machine
export async function chromium(url) {
  if (!LOCAL.test(url) || HOUSEHOLD.test(url)) throw new Error(`${url}: the tester drives pages on this machine only, not the household Nina`);
  const browser = await pwChromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url);
  await page.waitForTimeout(1500);
  return {
    name: `chromium ${url}`,
    evaluate: async (expr) => { await page.evaluate(LIB); return page.evaluate(expr); },
    screenshot: () => page.screenshot(),
    close: () => browser.close(),
  };
}

// the Nina Pocket app on a lab emulator, through its WebView's DevTools socket (the android project's way)
export async function pocket(serial = process.env.ANDROID_SERIAL || emulator()) {
  if (!LAB.has(serial)) throw new Error(`${serial}: not a lab emulator (${[...LAB].join(", ")})`);
  // the app may be starting again (a plugin's install restarts her): its process and its page waited for, 90 s at most
  const port = 9400 + (Number(serial.split("-")[1]) % 100);
  let page, err;
  for (const end = Date.now() + 90_000; !page && Date.now() < end; ) {
    try {
      const pid = adb(serial, "shell", "pidof", "live.nina.pocket");
      if (!pid) throw new Error(`live.nina.pocket is not running on ${serial}`);
      adb(serial, "forward", `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`);
      page = await devtools(port);
    } catch (e) { err = e; await new Promise((r) => setTimeout(r, 3000)); }
  }
  if (!page) throw err;
  const run = async (expression) => {
    const r = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    name: `pocket ${serial}`,
    evaluate: async (expr) => { await run(LIB); return run(expr); },
    screenshot: () => page.screenshot(),
    close: () => page.close(),
  };
}
