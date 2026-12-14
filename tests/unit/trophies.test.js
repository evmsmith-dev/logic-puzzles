import { test } from "node:test";
import assert from "node:assert/strict";
import { PUZZLES } from "../../src/puzzles/index.js";
import { earnTrophies, trophyGoals, trophyName } from "../../src/lib/trophies.js";

const met = (goals) => goals.filter((goal) => goal.met).map((goal) => goal.id);

test("trophies: nothing is earned with no progress", () => {
  const goals = trophyGoals(PUZZLES, {}, 0);
  assert.deepEqual(met(goals), []);
  assert.equal(goals.filter((goal) => goal.group === "streak").length, 3);
  assert.equal(goals.filter((goal) => goal.group === "twist").length, PUZZLES.filter((p) => p.twist).length);
  assert.equal(goals.filter((goal) => goal.group === "twist").length, 10);
  assert.equal(goals.filter((goal) => goal.group === "hard").length, PUZZLES.length);
});

test("trophies: streak milestones come from the best streak", () => {
  assert.deepEqual(met(trophyGoals(PUZZLES, {}, 6)), []);
  assert.deepEqual(met(trophyGoals(PUZZLES, {}, 30)), ["streak-7", "streak-30"]);
  assert.equal(trophyGoals(PUZZLES, {}, 12).find((goal) => goal.id === "streak-30").progress, 12);
});

test("trophies: a Hard badge needs a solve without a hint (a best time)", () => {
  const hinted = { sudoku: { hard: { solved: 2, bestTime: null, bestMoves: null } } };
  assert.ok(!met(trophyGoals(PUZZLES, hinted, 0)).includes("hard-sudoku"));
  const clean = { sudoku: { hard: { solved: 1, bestTime: 90000, bestMoves: 40 } } };
  const goal = trophyGoals(PUZZLES, clean, 0).find((g) => g.id === "hard-sudoku");
  assert.equal(goal.met, true);
  assert.equal(goal.bestTime, 90000);
});

test("trophies: twists and the all-rounder come from solved levels", () => {
  const stats = { zip: { twist: { solved: 1, bestTime: null } } };
  assert.deepEqual(met(trophyGoals(PUZZLES, stats, 0)), ["twist-zip"]);
  const all = Object.fromEntries(PUZZLES.map((p) => [p.id, { easy: { solved: 1 } }]));
  all["peg-jump"] = { easy: { solved: 0, bestScore: 1 } };
  assert.ok(met(trophyGoals(PUZZLES, all, 0)).includes("all-games"));
  delete all.queens;
  const goal = trophyGoals(PUZZLES, all, 0).find((g) => g.id === "all-games");
  assert.equal(goal.met, false);
  assert.equal(goal.progress, PUZZLES.length - 1);
});

test("trophies: earned trophies are kept for good and only announced once", () => {
  const first = earnTrophies({}, trophyGoals(PUZZLES, {}, 7), "2026-12-13");
  assert.deepEqual(first.trophies, { "streak-7": "2026-12-13" });
  assert.deepEqual(first.fresh.map(trophyName), ["7-day streak"]);
  // The streak ended (or its history was trimmed): the trophy stays, and isn't announced again.
  const later = earnTrophies(first.trophies, trophyGoals(PUZZLES, {}, 0), "2027-01-02");
  assert.deepEqual(later.trophies, { "streak-7": "2026-12-13" });
  assert.deepEqual(later.fresh, []);
});
