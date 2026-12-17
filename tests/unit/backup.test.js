import test from "node:test";
import assert from "node:assert/strict";
import { backupSummary, makeBackup, readBackup, restoreBackup, savedEntries } from "../../src/lib/backup.js";

// A tiny stand-in for localStorage.
function fakeStorage(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}

const sample = () => fakeStorage({
  logicPuzzles_stats: JSON.stringify({ sudoku: { easy: { solved: 3, bestTime: 90 }, hard: { solved: 1 } }, queens: { medium: { solved: 2 } } }),
  logicPuzzles_trophies: JSON.stringify({ "streak-7": "2026-12-01", "twist-sudoku": "2026-12-05" }),
  logicPuzzles_weekly: JSON.stringify({ "2026-12-07": { time: 300 } }),
  logicPuzzles_settings: JSON.stringify({ music: true, note: "café ☕" }),
  otherApp_thing: "keep me",
});

test("a backup round-trips everything the app saved, and only that", () => {
  const from = sample();
  const code = makeBackup(from, "2026-12-17");
  assert.ok(code.startsWith("LP1:"));
  const backup = readBackup(code);
  assert.equal(backup.day, "2026-12-17");
  assert.deepEqual(backup.data, savedEntries(from));
  assert.equal(backup.data.otherApp_thing, undefined);
});

test("restoring replaces this device's progress but leaves other sites' data alone", () => {
  const code = makeBackup(sample(), "2026-12-17");
  const to = fakeStorage({ logicPuzzles_stats: "{}", logicPuzzles_current: '{"puzzleId":"zip"}', otherApp_x: "1" });
  restoreBackup(to, readBackup(code));
  assert.equal(to.getItem("logicPuzzles_current"), null);
  assert.deepEqual(JSON.parse(to.getItem("logicPuzzles_settings")), { music: true, note: "café ☕" });
  assert.equal(to.getItem("otherApp_x"), "1");
});

test("a pasted code may wrap over lines; damaged or foreign codes are refused", () => {
  const code = makeBackup(sample(), "2026-12-17");
  const wrapped = code.match(/.{1,40}/g).join("\n  ");
  assert.ok(readBackup(wrapped));
  assert.equal(readBackup(""), null);
  assert.equal(readBackup("hello"), null);
  assert.equal(readBackup(code.slice(0, -10)), null);
  assert.equal(readBackup("LP1:" + btoa(JSON.stringify({ v: 1, data: { stats: "not json" } }))), null);
});

test("the restore question counts solves, trophies and medals", () => {
  assert.deepEqual(backupSummary(readBackup(makeBackup(sample(), "x"))), { solved: 6, trophies: 2, medals: 1 });
  assert.deepEqual(backupSummary({ data: {} }), { solved: 0, trophies: 0, medals: 0 });
});
