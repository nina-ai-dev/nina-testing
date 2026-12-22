// phonelog.test.mjs: her log's reader on an emulator (tests/release/phonelog.mjs), with a local folder as the device:
// node --test tests/release/phonelog.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import { phoneLog } from "./phonelog.mjs";

// a device: her log in WAL mode, a writer held open (as her app holds hers), and the reader's stat and cat on it
function device() {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/phonelog-dev-`);
  const w = new DatabaseSync(`${dir}/nina.db`);
  w.exec("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; create table events (seq integer primary key, kind text)");
  const dev = {
    dir, w, mainCopies: 0, onWal: null,
    add: (n) => { for (let i = 0; i < n; i++) w.prepare("insert into events (kind) values ('turn')").run(); },
    checkpoint: () => w.exec("PRAGMA wal_checkpoint(TRUNCATE)"),
    stat: (name) => { try { const s = fs.statSync(`${dir}/${name}`); return `${s.size} ${s.mtimeMs}`; } catch { return ""; } },
    cat: (name) => {
      if (name === "nina.db") dev.mainCopies++;
      if (name === "nina.db-wal" && dev.onWal) { const f = dev.onWal; dev.onWal = null; f(); }
      try { return fs.readFileSync(`${dir}/${name}`); } catch { return Buffer.alloc(0); }
    },
    close: () => { w.close(); fs.rmSync(dir, { recursive: true, force: true }); },
  };
  return dev;
}
const count = (open) => { const db = open(); try { return db.prepare("select count(*) n, coalesce(max(seq), 0) m from events").get(); } finally { db.close(); } };

test("CONTROL: her new rows, in the WAL, are read every time; the main file is copied once", async () => {
  const d = device();
  try {
    d.add(5); d.checkpoint(); d.add(3);
    const open = phoneLog(d);
    assert.equal(count(open).n, 8);
    d.add(4);
    assert.equal(count(open).n, 12);
    d.add(1);
    assert.equal(count(open).n, 13);
    assert.equal(d.mainCopies, 1, "the main file copied once over three reads");
  } finally { d.close(); }
});

test("after a checkpoint, the main file is copied again and no row is lost", async () => {
  const d = device();
  try {
    d.add(5);
    const open = phoneLog(d);
    assert.equal(count(open).n, 5);
    await new Promise((r) => setTimeout(r, 20)); // a later time on the main file
    d.checkpoint(); d.add(2);
    assert.equal(count(open).n, 7);
    assert.equal(d.mainCopies, 2);
  } finally { d.close(); }
});

test("a checkpoint between the main file's stat and the WAL's copy: the read is taken again, no row lost", async () => {
  const d = device();
  try {
    d.add(5);
    const open = phoneLog(d);
    assert.equal(count(open).n, 5);
    d.add(3);
    await new Promise((r) => setTimeout(r, 20));
    d.onWal = () => { d.checkpoint(); d.add(2); }; // the checkpoint comes as the WAL is copied
    const c = count(open);
    assert.deepEqual([c.n, c.m], [10, 10]);
  } finally { d.close(); }
});

test("with no stat on the device, every read copies the main file (the old way), and reads right", async () => {
  const d = device();
  try {
    d.add(2);
    const open = phoneLog({ stat: () => "", cat: d.cat });
    assert.equal(count(open).n, 2);
    d.add(1);
    assert.equal(count(open).n, 3);
    assert.equal(d.mainCopies, 2);
  } finally { d.close(); }
});
