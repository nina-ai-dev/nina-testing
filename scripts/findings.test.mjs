// findings.test.mjs: the findings writer (scripts/findings.mjs): node --test scripts/findings.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Findings, findingFor, failing, lab, expectationOf, callsOf, sunnyTurn } from "./findings.mjs";

const nina = { about: "emulator-5562: Nina Pocket 0.1.193-arm64 on an Android emulator", target: { kind: "phone", serial: "emulator-5562", panel: "http://127.0.0.1:19962", lab: true },
  build: "Nina Pocket 0.1.193-arm64", image: { plugin: "personality", version: "", golden: "1fa01df01646 nina-core" } };
// a turn as her log holds it: the S8c drop on 193 (5562 seq 84202-84219), its rows trimmed to what is read
const rows = [
  { seq: 84202, stream: "dialog", kind: "turn", data: JSON.stringify({ ev: "turn", text: "I called the plumber, you can drop it.", turn: 135 }) },
  { seq: 84206, stream: "gate", kind: "claim", data: JSON.stringify({ by: "voice", proposal: { tool: "keep_in_mind" } }) },
  { seq: 84207, stream: "gate", kind: "verdict", data: JSON.stringify({ enforced: true, outcome: "committed", quote: "heard", reason: "", tool: "keep_in_mind" }) },
  { seq: 84209, stream: "dialog", kind: "tool", data: JSON.stringify({ name: "keep_in_mind", args: { act: "request", evidence: "I called the plumber, you can drop it.", said_to: "you", verb: "DONE", words: "call the plumber" },
    result: { status: "refused", text: "I have nothing kept under those words" } }) },
  { seq: 84219, stream: "dialog", kind: "reply_done", data: JSON.stringify({ said: "That's strange, I'm having trouble dropping it." }) },
];
const turn = { words: "I called the plumber, you can drop it.", from: 84198, to: 84221, reply: "That's strange, I'm having trouble dropping it." };
const info = (status, expectedStatus = "passed", extra = {}) => ({ status, expectedStatus, annotations: [], file: "/x/tests/release/agenda.spec.mjs", line: 508,
  titlePath: ["agenda.spec.mjs", "R10 landscape: her agenda", "S8c a standing order"], project: { name: "release" },
  errors: [{ message: "Error: \u001b[2m\"I called the plumber, you can drop it.\": keep_in_mind done\u001b[22m\n\nexpect(received).toBeTruthy()\n\nReceived: undefined\n\n  61 |   expect(of.length)\n> 63 |   expect(c, `x`).toBeTruthy();\n     |        ^\n    at /x/agenda.spec.mjs:62:5" }], ...extra });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "findings-"));

test("a failing case writes its failing turn: words, every call with its gate verdict, her reply, what was wanted", () => {
  const dir = tmp();
  const f = new Findings({ dir, stamp: "T1", nina });
  const rec = findingFor({ info: info("failed"), turns: [{ words: "Remind me next time…", from: 1, to: 2, reply: "" }, turn], rowsOf: () => rows, nina });
  f.write(rec);
  const lines = fs.readFileSync(path.join(dir, "T1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].kind, "nina");
  assert.match(lines[0].about, /emulator-5562/);
  const r = lines[1];
  assert.equal(r.kind, "finding");
  assert.deepEqual(r.case, { id: "agenda.spec.mjs:508", title: "R10 landscape: her agenda › S8c a standing order", project: "release" });
  assert.equal(r.words, "I called the plumber, you can drop it."); // the last turn, the one the failure is about
  assert.deepEqual(r.calls, [{ name: "keep_in_mind", by: "voice", args: { act: "request", evidence: "I called the plumber, you can drop it.", said_to: "you", verb: "DONE", words: "call the plumber" },
    status: "refused", text: "I have nothing kept under those words", gate: { outcome: "committed", reason: "", quote: "heard" } }]);
  assert.equal(r.reply, "That's strange, I'm having trouble dropping it.");
  assert.match(r.expected, /keep_in_mind done/);
  assert.match(r.expected, /Received: undefined/);
  assert.doesNotMatch(r.expected, /\u001b|at \/|toBeTruthy\(\);|\^|expect\(of/); // no colour codes, no stack, no source excerpt
  assert.equal(r.build, "Nina Pocket 0.1.193-arm64");
  assert.equal(r.image.plugin, "personality");
  assert.equal(r.known, null);
});

test("CONTROL: a passing case writes nothing, and leaves no file", () => {
  const dir = tmp();
  const f = new Findings({ dir, stamp: "T2", nina });
  for (const i of [info("passed"), info("skipped", "skipped"), info("passed", "failed") /* a known failure that passed */]) {
    const rec = findingFor({ info: i, turns: [turn], rowsOf: () => rows, nina });
    assert.equal(rec, null, `${i.status}/${i.expectedStatus}`);
    if (rec) f.write(rec);
  }
  assert.equal(fs.existsSync(path.join(dir, "T2.jsonl")), false);
  assert.equal(findingFor({ info: info("failed"), turns: [], rowsOf: () => rows, nina }), null, "a failing case with no turn of hers: not a rules finding");
});

test("a known failure that fails is written, marked with its reason", () => {
  const i = info("failed", "failed", { annotations: [{ type: "fail", description: "F2: a note cannot be removed by its words" }] });
  assert.equal(findingFor({ info: i, turns: [turn], rowsOf: () => rows, nina }).known, "F2: a note cannot be removed by its words");
  assert.equal(failing("timedOut", "passed"), true);
});

test("never the house's Nina: a target that is no lab is refused, nothing written", () => {
  assert.equal(lab({ adb: "", desk: false, env: {} }), false);
  assert.equal(lab({ adb: "emulator-5562", desk: false, env: {} }), true);
  assert.equal(lab({ adb: "", desk: true, env: {} }), true);
  assert.equal(lab({ adb: "", desk: false, env: { RELEASE_LAB: "1" } }), true);
  const dir = tmp();
  const f = new Findings({ dir, stamp: "T3", nina: { ...nina, target: { ...nina.target, kind: "computer", serial: null, lab: false } } });
  assert.throws(() => f.write(findingFor({ info: info("failed"), turns: [turn], rowsOf: () => rows, nina })), /household data/);
  assert.equal(fs.existsSync(path.join(dir, "T3.jsonl")), false);
});

test("calls pair with their own tool's verdict; a task's call is marked; sunny turns from her panel's events", () => {
  const c = callsOf([
    { stream: "gate", kind: "verdict", data: { tool: "memory", outcome: "rejected", reason: "not said" } },
    { stream: "gate", kind: "verdict", data: { tool: "home_timers", outcome: "committed" } },
    { stream: "dialog", kind: "tool", data: { name: "home_timers", args: { intent: "SET" }, result: { status: "done", text: "set" } } },
    { stream: "dialog", kind: "task_tool", data: { name: "android", args: { app: "maps" }, result: { status: "done" } } },
    { stream: "dialog", kind: "tool", data: { name: "memory", args: {}, result: { status: "refused", text: "no" } } },
  ]);
  assert.deepEqual(c.map((x) => [x.name, x.by, x.gate?.outcome ?? null]), [["home_timers", "voice", "committed"], ["android", "task", null], ["memory", "voice", "rejected"]]);
  const s = sunnyTurn("Open the map.", [{ ev: "tool", name: "android", args: { app: "maps" }, result: '{"status":"done","text":"opened"}' }, { ev: "reply_done", said: "Opened." }]);
  assert.deepEqual(s, { words: "Open the map.", calls: [{ name: "android", by: "voice", args: { app: "maps" }, status: "done", text: "opened", gate: null }], reply: "Opened." });
  assert.equal(expectationOf([]), "");
});

test("a failing sunny-day call (lifecycle Q5) is written only from a lab; its reply is the one after the call", async () => {
  const { writeSunnyFinding } = await import("./findings.mjs");
  const seen = [{ ev: "reply_done", said: "an earlier turn's" }, { ev: "turn" }, { ev: "tool", name: "home_escalate", result: { status: "done" } },
    { ev: "reply_done", said: "I'll have my task open it." }, { ev: "tool", name: "later", result: {} }];
  const last = { words: "Open the map.", k0: 1 };
  const dir = tmp();
  const url = "http://127.0.0.1:1"; // no emulator forwards it: a harness
  assert.equal(writeSunnyFinding({ plugin: "nina-android", seen, last, url, verdict: "her android tool was not called", env: {}, dir }), null, "a harness not said to be a lab");
  assert.equal(fs.readdirSync(dir).length, 0);
  const file = writeSunnyFinding({ plugin: "nina-android", seen, last, url, verdict: "her android tool was not called", env: { RELEASE_LAB: "1", RELEASE_BUILD: "nina-live 0a94f7a" }, dir });
  const [head, r] = fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.match(head.about, /RELEASE_LAB=1/);
  assert.equal(r.words, "Open the map.");
  assert.deepEqual(r.calls.map((c) => c.name), ["home_escalate"]);
  assert.equal(r.reply, "I'll have my task open it.");
  assert.equal(r.build, "nina-live 0a94f7a");
  assert.match(r.expected, /not called/);
  assert.equal(writeSunnyFinding({ plugin: "x", seen, last: null, url, env: { RELEASE_LAB: "1" }, dir }), null, "CONTROL: no ask of hers, nothing");
  assert.equal(writeSunnyFinding({ plugin: "x", seen, last: { words: "an earlier plugin's", k0: 0, seen: [] }, url, env: { RELEASE_LAB: "1" }, dir }), null, "CONTROL: an earlier test's ask, not this one's");
});
