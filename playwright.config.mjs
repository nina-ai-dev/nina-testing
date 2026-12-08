// Her screens' tests (README.md). Three projects:
//   fake   her screens against a fake panel (fake/panel.mjs), the fixture state: deterministic, run at every step
//   voice  her remote screen's microphone and voice against the fake panel, a recording as the microphone: after fake,
//          alone (a machine busy with the other tests drops the fake microphone's sound, and the comparison with fails)
//   live   a running Nina's panel (NINA_PANEL, default http://127.0.0.1:8770), read only: smoke checks after an update
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  timeout: 20_000,
  expect: { timeout: 5_000, toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: "disabled", caret: "hide" } },
  fullyParallel: true,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    viewport: { width: 1280, height: 800 }, // a desktop's: her card on the left, her side page beside her
    trace: "retain-on-failure",
    // nothing a test plays reaches this machine's speakers (her voice, a tone): processed, never heard
    launchOptions: { args: ["--mute-audio"] },
    screenshot: "only-on-failure",
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
  },
  projects: [
    { name: "fake", testIgnore: [/live\//, /voice\.spec/], use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "voice", testMatch: /^(?!.*live\/).*voice\.spec\.mjs$/, dependencies: ["fake"], fullyParallel: false, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "live", testMatch: /live\/.*\.spec\.mjs/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
});
