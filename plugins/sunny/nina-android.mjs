// nina-android, Q5 (claudia): a tester asks her to open the map; her android tool runs and answers done. Then Nina
// Pocket is brought back to the front (Maps may be showing its first-start permission sheet: left as it is) (the emulator lifecycle.mjs forwarded her panel from), so nothing is left open.
import { execFileSync } from "node:child_process";
import { asked, line, outcome } from "./_model.mjs";
const ADB = process.env.ANDROID_HOME ? `${process.env.ANDROID_HOME}/platform-tools/adb` : `${process.env.HOME}/Android/Sdk/platform-tools/adb`;
// the emulator behind her panel's address: the adb forward lifecycle.mjs made (tcp:PORT -> tcp:8770)
function serialOf(url) {
  const port = new URL(url).port;
  const f = execFileSync(ADB, ["forward", "--list"], { encoding: "utf8" }).split("\n").map((l) => l.trim().split(/\s+/))
    .find(([s, local, remote]) => /^emulator-\d+$/.test(s) && local === `tcp:${port}` && remote === "tcp:8770");
  return f?.[0];
}
export default async function (c) {
  const serial = c.url && serialOf(c.url);
  try {
    const { why, t, answer, trail } = await asked(c, "Open the map.", /^android$/);
    if (why) return { ok: false, seen: why };
    if (!t) return { ok: false, seen: `her android tool was not called in 120 s; ${answer != null ? `handed to her task: ${answer.slice(0, 70)}` : trail}` };
    let front = "";
    if (serial) { await new Promise((r) => setTimeout(r, 4000)); front = execFileSync(ADB, ["-s", serial, "shell", "dumpsys", "activity", "activities"], { encoding: "utf8" }).match(/topResumedActivity=\S+ \S+ ([\w.]+)\//)?.[1] || ""; }
    // Maps asking for its location permission on its first start is Maps in front (Android's permission sheet over it)
    const ok = outcome(t).status === "done" && (!serial || /maps|permissioncontroller/i.test(front));
    return { ok, seen: `${line(t)}${serial ? `; in front: ${front || "?"}` : ""}` };
  } finally {
    if (serial) execFileSync(ADB, ["-s", serial, "shell", "monkey", "-p", "live.nina.pocket", "-c", "android.intent.category.LAUNCHER", "1"], { stdio: "ignore" });
  }
}
