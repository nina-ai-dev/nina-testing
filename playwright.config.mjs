// Her screens' tests (README.md). Six projects:
//   fake   her screens against a fake panel (fake/panel.mjs), the fixture state: deterministic, run at every step
//   voice  her remote screen's microphone and voice against the fake panel, a recording as the microphone: after fake,
//          alone (a machine busy with the other tests drops the fake microphone's sound, and the comparison with fails)
//   phone  her screen as Nina Pocket shows it: the Pixel 7, the app's bridge faked, the phone's plugins (tests/phone/)
//   android  the real Nina Pocket on an Android emulator, through its WebView (tests/android/): by hand, not in npm test
//   device   Nina Pocket with its full set of plugins, on the emulator or a tablet named by NINA_TABLET (tests/device/): by hand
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
    // --disable-lcd-text: text in grayscale on every host. A runner whose fontconfig sets no subpixel order draws a
    // <select>'s text in colour fringes (LCD), and the goldens (grayscale) miss by 1% (the nightly's screens job,
    // 2026-12-18: the persona, models and WhatsApp cards; reproduced here with fontconfig rgba=rgb)
    launchOptions: { args: ["--mute-audio", "--disable-lcd-text"] },
    screenshot: "only-on-failure",
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
  },
  projects: [
    { name: "fake", testIgnore: [/live\//, /qt\//, /phone\//, /android\//, /device\//, /release\//, /voice\.spec/], use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "voice", testMatch: /^(?!.*live\/).*voice\.spec\.mjs$/, dependencies: ["fake"], fullyParallel: false, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    // her screen in Nina Pocket: the Pixel 7's size and touch, the app's bridge faked (tests/nina.mjs phone), its plugins
    // her Qt view (tests/qt/qt.mjs): the Qt/QML app on her panel's gRPC (a bridge before the fake panel), offscreen
    { name: "qt", testMatch: /qt\/.*\.spec\.mjs/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "phone", testMatch: /phone\/.*\.spec\.mjs/, use: { ...devices["Pixel 7"], phone: true } },
    // the real app on an emulator (tests/android/app.mjs: one page over the DevTools protocol, no browser of Playwright's)
    { name: "android", testMatch: /android\/.*\.spec\.mjs/, fullyParallel: false, timeout: 60_000 },
    // the app as installed, a release build too: her panel and her process (tests/device/device.mjs)
    { name: "device", testMatch: /device\/.*\.spec\.mjs/, fullyParallel: false, timeout: 60_000 },
    { name: "live", testMatch: /live\/.*\.spec\.mjs/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    // the release check (scripts/release-check.sh): a throwaway Nina of the release, changed through her own interface
    // (RELEASE_PANEL, RELEASE_THROWAWAY=1); the contract last, alone: it sends every action her screens send. One worker:
    // every file drives the one Nina, and fullyParallel false orders a file's cases only (T10, 2026-12-19: the phone's
    // run took 7 workers, and screen.spec's turns met agenda.spec's: "another turn was typed before this one ended")
    { name: "release", testMatch: /release\/.*\.spec\.mjs/, testIgnore: /contract\.spec/, fullyParallel: false, workers: 1, timeout: 120_000, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "release-contract", testMatch: /release\/contract\.spec\.mjs/, dependencies: ["release"], timeout: 240_000, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
});
