// phonelog.mjs: her event log on an emulator (nina.db in the app's own folder), read as a local copy.
//
// The main file is copied again only when it changed (its size and time, from stat on the device). Between
// checkpoints it does not change; her new rows are in the WAL. The WAL is copied every time. Before this
// (s-4412c9f0, 2026-12-23), every poll of a turn copied her whole 50 MB log over adb. That took 0.8 s on an idle
// emulator and 5-15 s while she showed photos and spoke. A 30 s turn got three to six polls, and her reply_done,
// in her log at 13-15 s, was read after the test's 30 s: "no reply" (S2 and S3, tablet).
//
// A checkpoint between the main file's stat and the WAL's copy would pair a new WAL with an old main file. So the
// main file is stat'ed again after the WAL: if it changed, the read is taken again.
import fs from "node:fs";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";

// phoneLog({stat, cat}): stat(name) gives the device file's size and time as one string ("" when it cannot);
// cat(name) gives its bytes (empty when it is not there). Returns open(): a fresh copy of her log, {prepare, close}.
export function phoneLog({ stat, cat }) {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/nina-log-main-`);
  process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true })); // the kept copy, gone with the run
  let key = null; // the main file's stat when it was copied
  const main = `${dir}/nina.db`;
  const read = (name) => { try { return cat(name); } catch { return Buffer.alloc(0); } };
  function open() {
    let wal = Buffer.alloc(0);
    for (let tries = 0; ; tries++) {
      const before = stat("nina.db");
      if (!before || before !== key) { fs.writeFileSync(main, read("nina.db")); key = before || null; }
      wal = read("nina.db-wal");
      if (!before || stat("nina.db") === before || tries >= 3) break; // a checkpoint came between: once more
    }
    const tmp = fs.mkdtempSync(`${os.tmpdir()}/nina-log-`);
    fs.copyFileSync(main, `${tmp}/nina.db`);
    fs.writeFileSync(`${tmp}/nina.db-wal`, wal);
    const db = new DatabaseSync(`${tmp}/nina.db`);
    return { prepare: (sql) => db.prepare(sql), close: () => { db.close(); fs.rmSync(tmp, { recursive: true, force: true }); } };
  }
  return open;
}
