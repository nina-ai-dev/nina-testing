// Nina Pocket with every plugin the device may have, on the emulator and on a small tablet (the user, 2026-12-14: "a
// full set of plugins on both", and the tablet's memory, her rules having grown). Seen on a Fire 7 (912 MB) with
// v0.1.107: the planner's image in the APK for the first time put her live Go memory (133 MB) over the limit she sets
// herself there (111 MB, mobile/memory.go), and she collected without end: all four cores, her screen off or on.
// Run when her rules, her plugins or the app have grown: npm run test:device (device.mjs: which device).
import { test, expect } from "./device.mjs";

test.describe.configure({ mode: "serial" });

const may = (m, p) => (p.needs || []).every((n) => (m.has || []).includes(n));

test("every plugin this device may have is installed, at its marketplace's version, and runs", async ({ device }) => {
  const m = await device.market();
  const offered = (m.available || []).filter((p) => may(m, p));
  expect(offered.length, "the marketplace is read").toBeGreaterThan(0);
  const has = Object.fromEntries((m.installed || []).map((p) => [p.name, p]));
  expect(offered.filter((p) => !has[p.name]).map((p) => p.name), "not installed").toEqual([]);
  expect(offered.filter((p) => has[p.name].version !== p.version).map((p) => `${p.name} ${has[p.name].version}, offered ${p.version}`), "behind").toEqual([]);
  // a plugin with a process says its state; one of data alone (a persona, a premises) has none
  expect(m.installed.filter((p) => p.error || (p.state && p.state !== "ready")).map((p) => `${p.name}: ${p.state} ${p.error || ""}`), "not running").toEqual([]);
});

test("a plugin that needs what this device has not is refused, with what is missing", async ({ device }) => {
  const m = await device.market();
  const not = (m.available || []).filter((p) => !may(m, p));
  test.skip(!not.length, "the marketplace has no such plugin");
  for (const p of not) {
    const missing = p.needs.find((n) => !m.has.includes(n));
    expect((await device.act("plugin_install", p.id)).error, p.name).toContain(`needs ${missing}`);
  }
  expect((await device.market()).installed.map((p) => p.name).filter((n) => not.some((p) => p.name === n))).toEqual([]);
});

test("at rest she leaves the processor alone: not collecting her memory without end", async ({ device }) => {
  test.setTimeout(240_000);
  const pid = device.pid();
  // one core's worth is far over her beat's (a Fire 7: 45 %, the emulator: 15 %) and far under the spin (340-390 %);
  // asked again while she is still starting (her plugins loading)
  await expect.poll(() => device.cpu(20), { timeout: 200_000, intervals: [1000], message: "% of one core over 20 s" }).toBeLessThan(100);
  expect(device.pid(), "the same process").toBe(pid);
});

test("her memory leaves the device room, and her own limit leaves her room", async ({ device }) => {
  expect(device.rssMB() / device.totalMB(), "her process's share of the device's memory").toBeLessThan(0.5);
  const said = device.adb("logcat", "-d").split("\n").filter((l) => /her Go memory: live/.test(l) && l.includes(` ${device.pid()} `)).at(-1);
  test.skip(!said, "her log has no memory line of this process (one minute after her start, then every ten)");
  const [, live, limit, cpu] = said.match(/live (\d+) MB.*limit (\d+) MB.* ([\d.]+)% of her CPU/).map(Number);
  expect(live / limit, said).toBeLessThan(0.9);
  expect(cpu, said).toBeLessThan(10);
});
