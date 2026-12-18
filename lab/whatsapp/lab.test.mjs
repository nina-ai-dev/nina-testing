// node --test lab/whatsapp/ — the lab's own checks, without a device: its preflight refuses every state but the one
// the lab allows (nothing is sent then), and its report keeps no number or message id.
import test from "node:test";
import assert from "node:assert/strict";
import { preflight, redact, SCENARIOS } from "./lab.mjs";

const G = "120000000000000001@g.us";
const st = (over = {}) => ({
  attached: true, answering: true,
  settings: { show: [G], names: ["Nina"] },
  chats: [{ chat: G, name: "Pero Theia" }, { chat: "999999999@g.us", name: "Family" }], ...over,
});
const fake = (pero, lib) => ({ pero: { state: async () => pero }, lib: { state: async () => lib } });

test("preflight: the lab's state passes (CONTROL), every other state aborts", async () => {
  assert.deepEqual((await preflight(fake(st(), st({ answering: false })))).bad, []);
  const bad = async (pero, lib, why) => {
    const { bad } = await preflight(fake(pero, lib));
    assert.ok(bad.some((b) => why.test(b)), `${why}: ${bad}`);
  };
  await bad(st(), st({ answering: true }), /lib: answering true/);
  await bad(st({ answering: false }), st({ answering: false }), /pero: not answering/);
  await bad(st({ settings: { show: [G, "999999999@g.us"] } }), st({ answering: false }), /pero: shows 2/);
  await bad(st(), st({ answering: false, settings: { show: [] } }), /lib: shows 0/);
  await bad(st({ settings: { show: ["999999999@g.us"] } }), st({ answering: false }), /not only Pero Theia/);
  await bad(st({ attached: false }), st({ answering: false }), /not attached/);
  await bad(st(), st({ answering: false, settings: { show: [G] } }), /lib: no name/);
});

test("redact: numbers and message ids out, words kept", () => {
  const s = redact(`from 40712345678@s.whatsapp.net in ${G} id 3EB0AAAA1111BBBB2222CC: "It's 08:38."`);
  assert.equal(s, `from <n>@s.whatsapp.net in <n>@g.us id <id>: "It's 08:38."`);
  assert.equal(redact("Ada Lovelace wrote: Ada, are you there?", ["Ada Lovelace", "Ada"]), "<lib's name> wrote: <lib's name>, are you there?");
});

test("the plan's scenarios L2–L9, each saying what it checks; a direct message only when allowed", () => {
  assert.deepEqual(Object.keys(SCENARIOS), ["L2", "L3", "L4", "L5", "L6", "L7", "L8", "L9"]);
  for (const s of Object.values(SCENARIOS)) assert.ok(s.what && typeof s.run === "function");
  assert.equal(SCENARIOS.L4.dm, true);
});
