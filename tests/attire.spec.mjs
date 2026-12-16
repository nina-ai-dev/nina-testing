// A persona's attire (nina-live personas: attires; the user, 2026-12-16: Elio in formal clothes at the office). Her
// panel serves the chosen attire's head at /personas/NAME/face and says its version (the personas event's face_v):
// her card, open on a stand-in, loads the other head when the version changes (?v=), and not while it stays the same;
// her Settings' persona card offers Attire only for a persona with more than one head, and keeps the choice
// (persona_attire NAME ATTIRE).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { test, expect } from "./nina.mjs";

// png: a w×1 grey image; its width tells the two heads apart (the browser takes it whatever its name)
function png(w) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  const chunk = (type, data) => {
    const t = Buffer.concat([Buffer.from(type), data]), len = Buffer.alloc(4), sum = Buffer.alloc(4);
    len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(t));
    return Buffer.concat([len, t, sum]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat([Buffer.from([0]), Buffer.alloc(w, 128)]))), chunk("IEND", Buffer.alloc(0))]);
}

// the personas event with Elio, an invented stand-in with two heads, here (or Nina: active "nina")
function personas(state, { v, attire, active = "elio" }) {
  const e = structuredClone(state.facts.personas);
  e.list = [e.list[0], { name: "elio", said: "Elio", stands_in: true, face: true, credit: "Elio · test · AI-generated",
    voice: "Puck", alternative: "", moods: null, attires: ["weekend", "work"], attire, face_v: v }];
  e.active = active;
  return e;
}

// faces: a personas-web of its own, Elio's served head the weekend one (3 wide); work() puts the work one (5 wide)
// where her panel serves it, as nina-live does when the attire is chosen
function faces(panel) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "personas-web-"));
  fs.mkdirSync(path.join(dir, "elio", "face"), { recursive: true });
  const neutral = path.join(dir, "elio", "face", "neutral.webp");
  fs.writeFileSync(neutral, png(3));
  panel.dirs.personasWeb = dir;
  return { work: () => fs.writeFileSync(neutral, png(5)), done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

// shown: her card's neutral frame as loaded: its path under /personas/ and its width ("" not loaded)
const shown = (nina) => nina.card.locator(".rig img.base").evaluate((i) => (i.complete && i.naturalWidth ? `${i.src.split("/personas/")[1]} ${i.naturalWidth}` : ""))
  .catch(() => "");

test("an open card loads the stand-in's other head when its attire changes, and only then", async ({ page, panel, nina }) => {
  test.setTimeout(45_000);
  const f = faces(panel);
  try {
    panel.state.facts.personas = personas(panel.state, { v: "v1", attire: "weekend" });
    await nina.open();
    await nina.connected();
    await expect.poll(() => shown(nina), { timeout: 15_000, message: "Elio's weekend head" }).toBe("elio/face/neutral.webp?v=v1 3");

    // CONTROL: the served head changes but its version does not (a voice chosen, say): the card keeps what it shows
    f.work();
    panel.emit(personas(panel.state, { v: "v1", attire: "weekend" }));
    await page.waitForTimeout(6_000); // past her card's hold on a face (FACE_HOLD_MS) and its fade
    expect(await shown(nina)).toBe("elio/face/neutral.webp?v=v1 3");

    // the attire chosen: a new version, the other head
    panel.emit(personas(panel.state, { v: "v2", attire: "work" }));
    await expect.poll(() => shown(nina), { timeout: 15_000, message: "Elio's work head" }).toBe("elio/face/neutral.webp?v=v2 5");
  } finally {
    f.done();
  }
});

test("her Settings offer Attire for a persona with two heads, and keep the choice", async ({ page, panel, nina }) => {
  panel.state.facts.personas = personas(panel.state, { v: "v1", attire: "weekend" });
  await nina.side("settings");
  const card = page.locator("nina-persona-card");
  const row = card.locator(".attire-row"), sel = card.locator("select.attire");
  await expect(row).toBeVisible();
  await expect(sel).toHaveValue("weekend");
  expect(await sel.locator("option").allTextContents()).toEqual(["weekend", "work"]);
  await sel.selectOption("work");
  await expect.poll(() => panel.did("persona_attire")).toEqual([{ action: "persona_attire", arg: "elio work" }]);
  // CONTROL: Nina here (one head): no Attire
  await nina.connected();
  panel.emit(personas(panel.state, { v: "v1", attire: "weekend", active: "nina" }));
  await expect(card.locator("select.who")).toHaveValue("nina");
  await expect(row).toBeHidden();
});
