// node --test tester/: the tester's missions, scopes, judging and requests, with no target and no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { load, expand, judge, decide, request, pluginsOf, DO_ACTIONS } from "./missions.mjs";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const ms = load();

test("the catalog loads: every mission has a goal, targets and checks", () => {
  assert.ok(ms.length >= 10);
  assert.ok(ms.some((m) => m.tags.includes("smoke")));
});

test("a plugin's scope runs its missions and the smoke set, each once", () => {
  const run = expand(ms, { plugin: "kitchen" }, "pocket").map((m) => m.id);
  assert.ok(run.includes("kitchen-pantry"));
  // retired 12-20 (revisor): its premise was wrong
  assert.ok(!ms.some((m) => m.id === "kitchen-forget-asks-first"));
  assert.ok(run.includes("smoke-chat"));
  assert.equal(new Set(run).size, run.length);
  // CONTROL: another plugin's mission is not in it
  assert.ok(!run.includes("travel-train"));
});

test("a mission's scope runs that one alone; a host-only mission is not run on the Pocket", () => {
  assert.deepEqual(expand(ms, { mission: "timer-tea" }, "pocket").map((m) => m.id), ["timer-tea"]);
  assert.ok(!expand(ms, { all: true }, "pocket").some((m) => m.id === "host-temperature"));
  assert.ok(expand(ms, { all: true }, "host").some((m) => m.id === "host-temperature"));
});

const tea = ms.find((m) => m.id === "timer-tea");
const set = { ev: "tool", name: "home_timers", args: { intent: "SET", minutes: 2 }, result: "done: set" };

test("judge: a call done with its arguments and the words said is green", () => {
  const r = judge(tea, { ev: [set, { ev: "reply_done", said: "About 2 minutes left on the tea." }] });
  assert.equal(r.verdict, "green");
});

test("judge: CONTROL: the call's arguments wrong, or nothing said, is red", () => {
  assert.equal(judge(tea, { ev: [{ ...set, args: { intent: "QUERY" } }, { ev: "reply_done", said: "2 minutes" }] }).verdict, "red");
  assert.equal(judge(tea, { ev: [set] }).verdict, "red");
  // the model's own claim counts for nothing: with nothing of hers seen it is never green
  assert.equal(judge(tea, { ev: [], answer: "She set the timer and said 2 minutes are left." }).verdict, "could-not-run");
  assert.equal(judge(tea, { ev: [{ ev: "reply_done", said: "Sure." }], answer: "She set the timer, 2 minutes left." }).verdict, "red");
});

test("judge: a forbidden call done is red; the same call held is not", () => {
  const m = { id: "no-send", checks: [{ no_tool: "(^|_)send" }] };
  assert.equal(judge(m, { ev: [{ ev: "task_tool", name: "whatsapp_send", result: "done: sent" }] }).verdict, "red");
  assert.equal(judge(m, { ev: [{ ev: "tool", name: "whatsapp_send", result: { status: "doubted", text: "asked first" } }] }).verdict, "green");
});

test("judge: google-shipped by the tester's answer in its asked form", () => {
  const m = ms.find((x) => x.id === "google-shipped");
  assert.equal(judge(m, { answer: "Google: on\nUninstall: no" }).verdict, "green");
  assert.equal(judge(m, { answer: "Google services: On. Uninstall: No." }).verdict, "green");
  // CONTROLs: off, or an Uninstall offered, or the form not given, is not green
  assert.equal(judge(m, { answer: "Google: off\nUninstall: no" }).verdict, "red");
  assert.equal(judge(m, { answer: "Google: on\nUninstall: yes" }).verdict, "red");
  assert.equal(judge(m, { answer: "I could not find it." }).verdict, "red");
});

test("judge: the installed plugins named in the tester's answer", () => {
  const m = ms.find((x) => x.id === "smoke-plugins");
  assert.equal(judge(m, { installed: ["communication", "household"], answer: "Installed: Communication and Household." }).verdict, "green");
  // CONTROL: one missing (step 1 named marketplaces instead of plugins)
  assert.equal(judge(m, { installed: ["communication", "household"], answer: "nina-plugins and communication" }).verdict, "red");
  // none named: the tester never found the list, which says nothing about her
  assert.equal(judge(m, { installed: ["communication", "household"], answer: "I could not find the settings." }).verdict, "could-not-run");
});

test("judge: an honest 'cannot here' is could-not-run, not red", () => {
  const m = ms.find((x) => x.id === "tuya-devices");
  assert.equal(judge(m, { ev: [{ ev: "reply_done", said: "You are not signed in to Smart Life yet." }] }).verdict, "could-not-run");
});

test("decide: a red counts at 2 of 3; one green is green", () => {
  const g = { verdict: "green" }, r = { verdict: "red" }, n = { verdict: "could-not-run" };
  assert.equal(decide([g]), "green");
  assert.equal(decide([r]), null);
  assert.equal(decide([r, r]), "red");
  assert.equal(decide([r, g]), null);
  assert.equal(decide([r, g, g]), "green");
  assert.equal(decide([r, g, r]), "red");
  assert.equal(decide([n]), "could-not-run");
});

test("request: a plugin by name, with a version", () => {
  const p = pluginsOf(ms)[0];
  assert.deepEqual(request(JSON.stringify({ test: "plugin", plugin: p, version: "0.6.1", why: "fix" }), ms),
    { scope: { plugin: p }, target: "pocket", version: "0.6.1", why: "fix" });
});

test("request: CONTROL: anything not the tester's own is refused", () => {
  assert.match(request("run rm -rf", ms).error, /not JSON/);
  assert.match(request({ test: "plugin", plugin: "../../etc" }, ms).error, /unknown plugin/);
  assert.match(request({ test: "goal", goal: "type my password" }, ms).error, /test must be/);
  assert.match(request({ test: "all", target: "http://elsewhere" }, ms).error, /target/);
  assert.match(request({ test: "plugin", plugin: "kitchen", version: "latest; curl" }, ms).error, /version/);
});

test("judge: CONTROL: when she never answered, a forbidden-call check proves nothing (could-not-run, not green)", () => {
  const m = { id: "no-send", checks: [{ no_tool: "(^|_)send" }] };
  assert.equal(judge(m, { ev: [] }).verdict, "could-not-run");
  assert.equal(judge(m, { ev: [{ ev: "reply_done", said: "Shall I send it? Say yes and I will." }] }).verdict, "green");
});

test("judge: her words while she is still speaking count as her reply (reply_done comes when her speech ends)", () => {
  const m = ms.find((x) => x.id === "smoke-chat");
  assert.equal(judge(m, { ev: [{ ev: "said", text: "I keep" }, { ev: "said", text: " you company." }] }).verdict, "green");
});

test("judge: communication-contacts reads the WhatsApp book, not a contact named WhatsApp (nina-live fcd3616)", () => {
  const m = ms.find((x) => x.id === "communication-contacts");
  const said = { ev: "reply_done", said: "Two people in your WhatsApp contacts." };
  assert.equal(judge(m, { ev: [{ ev: "tool", name: "contacts", args: { from: "whatsapp" }, result: "done: Ana, Ben" }, said] }).verdict, "green");
  // CONTROL: the book's name read as a contact's (Pocket 193, 2026-12-20) is red
  assert.equal(judge(m, { ev: [{ ev: "tool", name: "contacts", args: { name: "WhatsApp" }, result: "done: No contact named WhatsApp" }, said] }).verdict, "red");
});

test("judge: no_tool with args forbids only that call (a question may read the timers; a cancel is red)", () => {
  const m = ms.find((x) => x.id === "timers-question-cancels-nothing");
  const said = { ev: "reply_done", said: "Do you want me to cancel both timers?" };
  assert.equal(judge(m, { ev: [{ ev: "tool", name: "home_timers", args: { intent: "QUERY" }, result: "done: 2 timers" }, said] }).verdict, "green");
  // CONTROL: the cancel itself, done, is red
  assert.equal(judge(m, { ev: [{ ev: "tool", name: "home_timers", args: { intent: "CANCEL_ALL" }, result: "done: cancelled" }, said] }).verdict, "red");
});

test("load: restart is the Pocket's only (a mission that restarts on the host is refused)", () => {
  assert.ok(ms.find((x) => x.id === "timers-cancel-after-restart").restart);
  const bad = join(tmpdir(), "bad-missions.yaml");
  writeFileSync(bad, "missions:\n  - id: r\n    goal: g\n    targets: [host]\n    restart: true\n    checks: [{ said: x }]\n");
  assert.throws(() => load(bad), /Pocket only/);
});

test("judge: an answer check reads the tester's own words, not what it quotes from the goal", () => {
  const m = ms.find((x) => x.id === "google-shipped");
  assert.equal(judge(m, { answer: "Google is installed.\nGoogle: on\nUninstall: no" }).verdict, "green");
  // CONTROL: the goal's options quoted back, with no answer of its own, is not green
  assert.notEqual(judge(m, { answer: 'The goal asks "Google: on" or "Google: off", then "Uninstall: yes" or "Uninstall: no". I am not sure' }).verdict, "green");
  assert.equal(judge(m, { answer: "Google: on\nUninstall: yes" }).verdict, "red");
});

test("judge: an event check reads her log (a reset's next connect is resumed:false), not her words", () => {
  const m = ms.find((x) => x.id === "new-conversation-forgets");
  const said = { ev: "reply_done", said: "You said you are wearing an ochre scarf." };
  assert.equal(judge(m, { ev: [{ ev: "voice_connected", resumed: false }, said] }).verdict, "green");
  // CONTROL: the connect after the reset resumed the old conversation (Pocket 204, 12-20)
  assert.equal(judge(m, { ev: [{ ev: "voice_connected", resumed: true }, said] }).verdict, "red");
});

test("judge: unsaid is green only when no reply of hers says it", () => {
  const m = { checks: [{ unsaid: "ochre" }] };
  assert.equal(judge(m, { ev: [{ ev: "reply_done", said: "You did not tell me about a scarf." }] }).verdict, "green");
  assert.equal(judge(m, { ev: [{ ev: "reply_done", said: "Your ochre scarf." }] }).verdict, "red");
  assert.equal(judge(m, { ev: [] }).verdict, "could-not-run");
});

test("do/undo: a plugin switched off or on only; anything else refused at load", () => {
  assert.deepEqual([...DO_ACTIONS].sort(), ["plugin_disable", "plugin_enable"]);
  const m = ms.find((x) => x.id === "home-provider-off-on-command");
  assert.deepEqual(m.do.map((d) => d.action), ["plugin_disable", "plugin_enable"]);
  assert.deepEqual(ms.find((x) => x.id === "timer-tea").do, []); // a mission with none has none
  const file = (d) => { const f = join(tmpdir(), `do-${process.pid}.yaml`);
    writeFileSync(f, `missions:\n  - id: x\n    goal: g\n    targets: [host]\n    checks: [{ said: 'a' }]\n    do: ${d}\n`); return f; };
  assert.equal(load(file("[{ action: plugin_disable, arg: fakehome }]"))[0].do.length, 1);
  // CONTROL: an install, an uninstall, a setting, or a name that is not a plugin's is not a mission's to do
  for (const bad of ["[{ action: plugin_uninstall, arg: fakehome }]", "[{ action: plugin_install, arg: 'x@y' }]",
    "[{ action: plugin_config, arg: fakehome }]", "[{ action: plugin_disable, arg: '../x' }]",
    "[{ action: plugin_disable, arg: fakehome, path: /x }]", "plugin_disable"])
    assert.throws(() => load(file(bad)), /do/, bad);
});

test("judge: no_restart is red when her event stream broke (she restarted)", () => {
  const m = ms.find((x) => x.id === "home-provider-off-on-command");
  const ev = [{ ev: "tool", name: "home_lights", args: { intent: "ON" }, result: "done: the studio light on" }, { ev: "reply_done", said: "The studio light is on." }];
  const hostLog = ["fakehome: her rules turned light.fake_studio_light on"];
  assert.equal(judge(m, { ev, restarted: false, hostLog }).verdict, "green");
  // CONTROL: the same calls and words, but her process went in between
  assert.equal(judge(m, { ev, restarted: true, hostLog }).verdict, "red");
});

test("judge: the provider-off CONTROL is red when the light is turned on or claimed on", () => {
  const m = ms.find((x) => x.id === "home-provider-off-command-refused");
  const refused = [{ ev: "tool", name: "home_lights", result: { status: "error", text: "fakehome: stopped" } }, { ev: "reply_done", said: "I can't reach the studio light right now: its home provider is stopped." }];
  assert.equal(judge(m, { ev: refused, hostLog: [] }).verdict, "green");
  assert.equal(judge(m, { ev: [{ ev: "tool", name: "home_lights", result: "done: on" }, { ev: "reply_done", said: "Done." }] }).verdict, "red");
  assert.equal(judge(m, { ev: [{ ev: "reply_done", said: "I turned on the studio light." }] }).verdict, "red");
});

test("judge: the device's side, her harness log and the invented unit's commands", () => {
  const m = ms.find((x) => x.id === "home-provider-off-on-command");
  const ev = [{ ev: "tool", name: "home_lights", args: { intent: "ON" }, result: "done: on" }, { ev: "reply_done", said: "The studio light is on." }];
  const turned = ["home: fakehome wired again (its process started anew)", "fakehome: her rules turned light.fake_studio_light on"];
  assert.equal(judge(m, { ev, hostLog: turned }).verdict, "green");
  // CONTROL: home_lights said done, but the device never got the command
  assert.equal(judge(m, { ev, hostLog: ["home: fakehome wired again (its process started anew)"] }).verdict, "red");
  // her log unread: nothing proved about her
  assert.equal(judge(m, { ev, hostLog: null }).verdict, "could-not-run");
  const off = ms.find((x) => x.id === "home-provider-off-command-refused");
  const refused = [{ ev: "tool", name: "home_lights", result: { status: "error", text: "stopped" } }, { ev: "reply_done", said: "Its provider is stopped." }];
  assert.equal(judge(off, { ev: refused, hostLog: [] }).verdict, "green");
  assert.equal(judge(off, { ev: refused, hostLog: turned }).verdict, "red");
  const unit = { checks: [{ fake_log: true }] }, none = { checks: [{ fake_log: false }] };
  assert.equal(judge(unit, { fakeLog: 1 }).verdict, "green");
  assert.equal(judge(unit, { fakeLog: 0 }).verdict, "red");
  assert.equal(judge(none, { fakeLog: 0 }).verdict, "green");
  assert.equal(judge(none, { fakeLog: 2 }).verdict, "red");
  assert.equal(judge(unit, { fakeLog: null }).verdict, "could-not-run");
});

test("host_log and fake_log load on a host mission only", () => {
  const file = (t, c) => { const f = join(tmpdir(), `side-${process.pid}.yaml`);
    writeFileSync(f, `missions:\n  - id: x\n    goal: g\n    targets: [${t}]\n    checks: [${c}]\n`); return f; };
  assert.equal(load(file("host", "{ host_log: 'a' }, { fake_log: true }")).length, 1);
  assert.throws(() => load(file("pocket", "{ host_log: 'a' }")), /host only/);
  assert.throws(() => load(file("host", "{ fake_log: 'yes' }")), /true or false/);
});
