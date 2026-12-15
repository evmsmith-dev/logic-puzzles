import assert from "node:assert/strict";
import { test } from "node:test";
import { LIGHTS_OUT_LEVELS, createLightsOut, isSolved as lightsOff, neighbors as lightNeighbors, press, solve } from "../../src/puzzles/lights-out.js";
import { MINESWEEPER_LEVELS, around, countMines, createMinesweeper, isCleared, open, provedSafe, solvableWithoutGuessing } from "../../src/puzzles/minesweeper.js";
import { PEG_LEVELS, allJumps, applyJump, canFinish, createPegJump, fullBoard, goodJump, holeAt, holeCount, legalJumps, pegsLeft, rating, rowCol, startHoles } from "../../src/puzzles/peg-jump.js";
import { AUTO_CROSS, CROSS, QUEEN, QUEENS_LEVELS, clash, clashingQueens, countSolutions, createQueens, isSolved as queensPlaced, nextMark, solveByLogic, touching } from "../../src/puzzles/queens.js";
import { createSlidingTiles, isSolvable, isSolved as tilesInOrder, slide, solveSmall, solvedBoard } from "../../src/puzzles/sliding-tiles.js";
import { CLASSICS, kakuroKeys, DAILY_PUZZLES, PUZZLES, sixthDailyRotation, dailyRotation, levelsOf, dailyTurn, fifthDailyRotation, firstDailyRotation, fourthDailyRotation, secondDailyRotation, sudokuKeys, thirdDailyRotation } from "../../src/puzzles/index.js";
import { BRIDGES_LEVELS, createBridges, crossingsOf, isSolved as bridgesSolved, linksOf, nextBridge, solveByLogic as solveBridges } from "../../src/puzzles/bridges.js";
import { SUDOKU_LEVELS, clashingSquares, createSudoku, isSolved as sudokuSolved, nextPlacement, nextSudokuHint, shapeOf, solveByLogic as solveSudoku } from "../../src/puzzles/sudoku.js";
import { BULB, DOT, LIGHTUP_LEVELS, WALL, brokenSquares as luBroken, createLightUp, isSolved as lightUpSolved, litSquares, nextStep as lightUpStep, solveByLogic as solveLightUp } from "../../src/puzzles/light-up.js";
import { GRASS as TN_GRASS, TENT as TN_TENT, TENTS_LEVELS, createTents, isSolved as tentsSolved, nextStep as tentsStep, pairedTents, solveByLogic as solveTents, touchingTents } from "../../src/puzzles/tents.js";
import { KAKURO_LEVELS, clashingSquares as kkClashes, combos as kkCombos, createKakuro, isSolved as kakuroSolved, nextPlacement as kkStep, runsOf as kkRuns, solveByLogic as solveKakuro } from "../../src/puzzles/kakuro.js";
import { CAGES_LEVELS, clashingSquares as cgClashes, createCages, isSolved as cagesSolved, makesTarget, nextPlacement as cgStep, solveByLogic as solveCages, wrongCages } from "../../src/puzzles/cages.js";
import { CROSS as LP_CROSS, LINE as LP_LINE, LOOP_LEVELS, brokenParts as loopBroken, createLoop, geometryOf as loopGeometry, isSolved as loopSolved, nextStep as loopStep, solveByLogic as solveLoop } from "../../src/puzzles/loop.js";
import { BINARY_LEVELS, brokenSquares, createBinary, isSolved as binarySolved, nextBinaryHint, nextStep as binaryStep, solveByLogic as solveBinary } from "../../src/puzzles/binary.js";
import { CODE_LEVELS, allCodes, answerFor, createCode, nextCodeHint, possibleCodes, score } from "../../src/puzzles/codebreaker.js";
import { ZIP_LEVELS, createZip, findPaths, nextZipHint, wallKey, wallSet } from "../../src/puzzles/zip.js";
import { PICTURES, THEMED_PICTURES } from "../../src/puzzles/nonogram-pictures.js";
import { CROSS as NONO_CROSS, FILLED, clueOf, cluesFor, createNonogram, nextNonogramHint, parsePicture, solveLine, solvedByLines } from "../../src/puzzles/nonogram.js";

const LEVELS = ["easy", "medium", "hard"];

// ---------- Lights Out ----------

test("Lights Out: a tap flips the light and its four neighbors", () => {
  const board = press(new Array(9).fill(0), 3, 4);
  assert.deepEqual(board, [0, 1, 0, 1, 1, 1, 0, 1, 0]);
  assert.deepEqual(press(new Array(9).fill(0), 3, 0), [1, 1, 0, 1, 0, 0, 0, 0, 0]); // corner
});

for (const level of LEVELS) {
  test(`Lights Out ${level}: every puzzle can be solved, in exactly the "fewest" taps shown`, () => {
    for (let i = 0; i < 40; i++) {
      const { size, board, par } = createLightsOut(level, `seed-${i}`);
      assert.equal(size, LIGHTS_OUT_LEVELS[level].size);
      assert.ok(!lightsOff(board), "starts with some lights on");
      const taps = solve(board, size);
      assert.equal(taps.length, par);
      let after = board;
      for (const cell of taps) after = press(after, size, cell);
      assert.ok(lightsOff(after));
    }
  });
}

test("Lights Out: the solver finds the shortest answer and spots impossible boards", () => {
  // One tap in the middle of a 5×5 board is undone by one tap.
  const board = press(new Array(25).fill(0), 5, 12);
  assert.deepEqual(solve(board, 5), [12]);
  // A single lit corner can't be solved on 5×5 (that size has unreachable patterns).
  const corner = new Array(25).fill(0);
  corner[0] = 1;
  assert.equal(solve(corner, 5), null);
});

test("Lights Out: the same seed always makes the same puzzle", () => {
  assert.deepEqual(createLightsOut("medium", "2026-11-03"), createLightsOut("medium", "2026-11-03"));
  assert.notDeepEqual(createLightsOut("medium", "2026-11-03").board, createLightsOut("medium", "2026-11-04").board);
});

// ---------- Sliding Tiles ----------

test("Sliding Tiles: a tap slides a whole row or column toward the gap", () => {
  const board = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  assert.deepEqual(slide(board, 3, 6), { board: [1, 2, 3, 4, 5, 6, 0, 7, 8], moved: 2 });
  assert.deepEqual(slide(board, 3, 2), { board: [1, 2, 0, 4, 5, 3, 7, 8, 6], moved: 2 });
  assert.deepEqual(slide(board, 3, 0), { board, moved: 0 }); // not in line with the gap
});

test("Sliding Tiles: solvability follows the inversion rule", () => {
  assert.ok(isSolvable(solvedBoard(3), 3));
  assert.ok(!isSolvable([2, 1, 3, 4, 5, 6, 7, 8, 0], 3)); // one swap can't be undone
  assert.ok(isSolvable(solvedBoard(4), 4));
  assert.ok(!isSolvable([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0], 4)); // the famous 14–15 puzzle
});

for (const level of LEVELS) {
  test(`Sliding Tiles ${level}: boards are solvable and well mixed`, () => {
    for (let i = 0; i < 40; i++) {
      const { size, board } = createSlidingTiles(level, `seed-${i}`);
      assert.ok(isSolvable(board, size));
      assert.ok(!tilesInOrder(board));
      assert.deepEqual([...board].sort((a, b) => a - b), [...solvedBoard(size)].sort((a, b) => a - b));
    }
  });
}

test("Sliding Tiles Easy: the solver's answer works and matches the fewest moves shown", () => {
  for (let i = 0; i < 25; i++) {
    const { board, par } = createSlidingTiles("easy", `seed-${i}`);
    const taps = solveSmall(board);
    assert.equal(taps.length, par);
    let after = board;
    for (const tap of taps) after = slide(after, 3, tap).board;
    assert.ok(tilesInOrder(after));
  }
});

// ---------- Minesweeper ----------

for (const level of LEVELS) {
  test(`Minesweeper ${level}: right size, right mine count, an open start, and no guessing needed`, () => {
    const { cols, rows, mines: mineCount } = MINESWEEPER_LEVELS[level];
    for (let i = 0; i < 25; i++) {
      const game = createMinesweeper(level, `seed-${i}`);
      assert.equal(game.mines.length, cols * rows);
      assert.equal(game.mines.filter(Boolean).length, mineCount);
      assert.ok(game.revealed.filter(Boolean).length >= 9, "the start opens an area");
      assert.ok(game.revealed.every((open, cell) => !open || !game.mines[cell]), "nothing open is a mine");
      assert.ok(solvableWithoutGuessing(game));
    }
  });
}

test("Minesweeper: numbers count the mines around each square", () => {
  //  * . .
  //  . . .
  //  . . *
  const mines = [true, false, false, false, false, false, false, false, true];
  assert.deepEqual(countMines(mines, 3, 3), [0, 1, 0, 1, 2, 1, 0, 1, 0]);
});

test("Minesweeper: opening an empty square spreads to its neighbors", () => {
  const mines = new Array(9).fill(false);
  mines[8] = true;
  const counts = countMines(mines, 3, 3);
  const revealed = open(new Array(9).fill(false), counts, mines, 3, 3, 0);
  assert.deepEqual(revealed, [true, true, true, true, true, true, true, true, false]);
  assert.ok(isCleared(revealed, mines));
});

test("Minesweeper: a 50/50 is recognized as needing a guess", () => {
  // Two hidden squares, one mine, and nothing to tell them apart.
  //  1 1        (top row open)
  //  ? ?
  const mines = [false, false, true, false];
  const counts = countMines(mines, 2, 2);
  const revealed = [true, true, false, false];
  assert.equal(solvableWithoutGuessing({ cols: 2, rows: 2, mines, counts, revealed }), false);
});

// ---------- Queens ----------

/** True if every region's squares join up side to side. */
function regionsJoinUp(regions, size) {
  for (let region = 0; region < size; region++) {
    const cells = regions.map((r, i) => (r === region ? i : -1)).filter((i) => i !== -1);
    const seen = new Set([cells[0]]);
    const queue = [cells[0]];
    while (queue.length) {
      const i = queue.pop();
      for (const n of [i - size, i + size, i % size ? i - 1 : -1, (i + 1) % size ? i + 1 : -1]) {
        if (n >= 0 && n < regions.length && regions[n] === region && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (seen.size !== cells.length) return false;
  }
  return true;
}

for (const level of LEVELS) {
  test(`Queens ${level}: one answer, joined-up regions, and solvable by logic at the right difficulty`, () => {
    const { size, rules, needs } = QUEENS_LEVELS[level];
    for (let i = 0; i < 40; i++) {
      const { size: got, regions, answer } = createQueens(level, `seed-${i}`);
      assert.equal(got, size);
      assert.equal(regions.length, size * size);
      assert.equal(new Set(regions).size, size, "one region per queen");
      assert.ok(regionsJoinUp(regions, size), "regions join up");
      assert.equal(countSolutions(regions, size, 3), 1, "exactly one answer");
      const marks = new Array(size * size).fill(0);
      for (const cell of answer) marks[cell] = QUEEN;
      assert.ok(queensPlaced(regions, size, marks), "the answer follows the rules");
      const { solved, hardest, order } = solveByLogic(regions, size, rules);
      assert.ok(solved, "logic alone finishes it");
      assert.ok(hardest >= needs, `needs level-${needs} reasoning`);
      assert.deepEqual([...order].sort((a, b) => a - b), [...answer].sort((a, b) => a - b));
    }
  });
}

test("Queens: the same seed always makes the same puzzle", () => {
  assert.deepEqual(createQueens("medium", "2026-11-03"), createQueens("medium", "2026-11-03"));
  assert.notDeepEqual(createQueens("medium", "2026-11-03").regions, createQueens("medium", "2026-11-04").regions);
});

test("Queens: queens clash in a row, column, region, or touching at a corner", () => {
  // 4×4: regions are the four 2×2 quarters.
  const regions = [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
  const withQueens = (...cells) => {
    const marks = new Array(16).fill(0);
    for (const cell of cells) marks[cell] = QUEEN;
    return marks;
  };
  assert.deepEqual([...clashingQueens(regions, 4, withQueens(0, 3))].sort(), [0, 3]); // same row
  assert.deepEqual([...clashingQueens(regions, 4, withQueens(0, 12))].sort((a, b) => a - b), [0, 12]); // same column
  assert.deepEqual([...clashingQueens(regions, 4, withQueens(0, 5))].sort((a, b) => a - b), [0, 5]); // same region, touching
  assert.deepEqual([...clashingQueens(regions, 4, withQueens(5, 10))].sort((a, b) => a - b), [5, 10]); // corners touch
  assert.equal(clashingQueens(regions, 4, withQueens(1, 11)).size, 0);
  assert.deepEqual(touching(4, 0).sort((a, b) => a - b), [1, 4, 5]);
});

test("Queens: a tap cycles empty → queen → ✕ → empty, and the board is won only with every queen right", () => {
  assert.equal(nextMark(0), QUEEN);
  assert.equal(nextMark(QUEEN), CROSS);
  assert.equal(nextMark(CROSS), 0);
  assert.equal(nextMark(AUTO_CROSS), QUEEN, "an automatic ✕ acts like an empty square");
  const queens = PUZZLES.find((puzzle) => puzzle.id === "queens");
  let state = queens.create("easy", "win-check");
  for (const cell of state.answer.slice(0, -1)) state = queens.tap(state, cell).state;
  assert.ok(!queens.isWon(state));
  state = queens.tap(state, state.answer.at(-1)).state;
  assert.ok(queens.isWon(state));
  assert.equal(queens.counter(state)[1], `${state.size}/${state.size}`);
});

test("Queens: undo takes back taps and whole drags", () => {
  const queens = PUZZLES.find((puzzle) => puzzle.id === "queens");
  const start = queens.create("easy", "undo");
  const one = queens.tap(start, 0).state;
  const two = queens.tap(one, 0).state; // queen → ✕
  assert.deepEqual(queens.undo(two).marks, one.marks);
  assert.deepEqual(queens.undo(queens.undo(two)).marks, start.marks);
  assert.ok(!queens.canUndo(start));
  // A drag over three squares is one undo step.
  let dragged = queens.paint(start, 1, { first: true });
  dragged = queens.paint(dragged, 2);
  dragged = queens.paint(dragged, 3);
  assert.deepEqual([1, 2, 3].map((i) => dragged.marks[i]), [CROSS, CROSS, CROSS]);
  assert.deepEqual(queens.undo(dragged).marks, start.marks);
  // Dragging over a queen leaves it alone.
  assert.equal(queens.paint(one, 0), one);
});

test("Queens: auto-✕ marks what a queen rules out, and clears it again with the queen", () => {
  const queens = PUZZLES.find((puzzle) => puzzle.id === "queens");
  const start = queens.create("easy", "auto");
  const { size, regions } = start;
  const placed = queens.tap(start, 0, { autoCross: true }).state;
  for (let i = 1; i < size * size; i++) {
    const shouldCross = clash(regions, size, 0, i);
    assert.equal(placed.marks[i], shouldCross ? AUTO_CROSS : 0, `square ${i}`);
  }
  // Taking the queen away (queen → ✕) clears its automatic ✕s.
  const removed = queens.tap(placed, 0, { autoCross: true }).state;
  assert.ok(!removed.marks.includes(AUTO_CROSS));
  assert.equal(removed.marks[0], CROSS);
  // A queen can still go on an automatic ✕ (it then shows as breaking a rule).
  const onAuto = placed.marks.findIndex((mark) => mark === AUTO_CROSS);
  assert.equal(queens.tap(placed, onAuto, { autoCross: true }).state.marks[onAuto], QUEEN);
  // With the setting off, leftover automatic ✕s are cleared on the next tap.
  assert.ok(!queens.tap(placed, size * size - 1).state.marks.includes(AUTO_CROSS));
});

test("Queens: hints explain which row, column or region has one place left", () => {
  const queens = PUZZLES.find((puzzle) => puzzle.id === "queens");
  for (let i = 0; i < 10; i++) {
    const state = queens.create("medium", `why-${i}`);
    const cell = queens.hint(state);
    const text = queens.hintText(state, cell);
    // Either the queen and why, or the first harder step towards it.
    assert.match(text, /(row \d|column \d|the \w+ region) has only one place left|only fits? in|Imagine a queen/);
    assert.match(queens.hintText(state, cell, { regionLetters: true }), /(row \d|column \d|region [A-H]) has only one place left|only fits? in|Imagine a queen/);
  }
});

test("Queens: hints point out a wrong queen, then a ✕ over a queen, then the next queen to find", () => {
  const queens = PUZZLES.find((puzzle) => puzzle.id === "queens");
  const start = queens.create("medium", "hint-order");
  const { answer, size } = start;
  const wrong = [...Array(size * size).keys()].find((i) => !answer.includes(i));
  const marks = start.marks.slice();
  marks[wrong] = QUEEN;
  marks[answer[2]] = CROSS;
  assert.equal(queens.hint({ ...start, marks }), wrong);
  assert.match(queens.hintText({ ...start, marks }, wrong), /doesn't belong/);
  marks[wrong] = 0;
  assert.equal(queens.hint({ ...start, marks }), answer[2]);
  assert.match(queens.hintText({ ...start, marks }, answer[2]), /under that ✕/);
  assert.ok(followQueenHints(start).solved, "following the hints solves the puzzle");
});

/** Does what each Queens hint says: ✕ the glowing squares, or place the queen. */
function followQueenHints(start) {
  const queens = PUZZLES.find((puzzle) => puzzle.id === "queens");
  let state = start;
  let hints = 0;
  const texts = [];
  while (!queens.isWon(state) && hints < 100) {
    const hint = queens.hint(state);
    const text = queens.hintText(state, hint);
    texts.push(text);
    const cells = [hint].flat();
    const cross = /glowing squares\.|So ✕ it\./.test(text);
    if (!cross) assert.ok(cells.length === 1 && state.answer.includes(cells[0]), `a queen hint points at a queen: ${text}`);
    const marks = state.marks.slice();
    for (const cell of cells) {
      assert.ok(!cross || !state.answer.includes(cell), "a step never ✕s a queen's square");
      marks[cell] = cross ? CROSS : QUEEN;
    }
    state = { ...state, marks };
    hints++;
  }
  return { solved: queens.isWon(state), hints, texts };
}

for (const level of LEVELS) {
  test(`Queens ${level}: following hints step by step always solves the puzzle`, () => {
    let sawStep = false;
    for (let i = 0; i < 15; i++) {
      const { solved, texts } = followQueenHints(PUZZLES.find((p) => p.id === "queens").create(level, `follow-${i}`));
      assert.ok(solved, `seed follow-${i}`);
      if (texts.some((t) => /Step \d of \d|Imagine a queen|only fits? in/.test(t))) sawStep = true;
    }
    if (level === "hard") assert.ok(sawStep, "Hard hints explain the harder steps");
  });
}

// ---------- Peg Jump ----------

const pegJump = PUZZLES.find((puzzle) => puzzle.id === "peg-jump");

/** Plays the hinted jump, the way a player following hints would. */
function followHint(state) {
  const [from, to] = pegJump.hint(state);
  return pegJump.tap(pegJump.tap(state, from).state, to).state;
}

test("Peg Jump: board shape, jumps and hole numbering", () => {
  assert.equal(holeCount(5), 15);
  assert.equal(holeCount(6), 21);
  assert.deepEqual(rowCol(holeAt(3, 2)), [3, 2]);
  // On the 15-hole board a peg in a corner has two jumps; the classic board has 36 jumps in all.
  assert.equal(allJumps(5).filter(([from]) => from === 0).length, 2);
  assert.equal(allJumps(5).length, 36);
  // The top hole empty: only the two pegs two rows down can jump into it.
  const pegs = fullBoard(5) & ~1;
  assert.deepEqual(legalJumps(5, pegs).map(([from, over, to]) => [from, over, to]).sort(), [[3, 1, 0], [5, 2, 0]]);
  assert.equal(pegsLeft(applyJump(pegs, [3, 1, 0])), 13);
});

test("Peg Jump: every starting hole can finish with one peg, and Easy and Medium split the 15 holes", () => {
  for (const level of LEVELS) {
    const { rows } = PEG_LEVELS[level];
    for (const hole of startHoles(level)) assert.ok(canFinish(rows, fullBoard(rows) & ~(1 << hole)), `${level} ${hole}`);
  }
  const easy = startHoles("easy");
  const medium = startHoles("medium");
  assert.ok(easy.length && medium.length);
  assert.equal(easy.length + medium.length, 15);
  assert.ok(easy.every((hole) => !medium.includes(hole)));
  assert.ok(easy.includes(0), "the top corner is an Easy start");
  assert.equal(startHoles("hard").length, 21);
});

test("Peg Jump: the same seed makes the same board", () => {
  assert.deepEqual(createPegJump("hard", "abc"), createPegJump("hard", "abc"));
});

test("Peg Jump: tap a peg then a hole to jump; a tap on a hole only one peg can reach jumps at once", () => {
  let state = { ...pegJump.create("easy", "x"), pegs: fullBoard(5) & ~1, start: 0 };
  state = pegJump.tap(state, 3).state;
  assert.equal(state.selected, 3);
  assert.equal(pegJump.tap(state, 3).state.selected, null, "tapping it again puts it down");
  const { state: jumped, moved } = pegJump.tap(state, 0);
  assert.equal(moved, 1);
  assert.equal(pegsLeft(jumped.pegs), 13);
  assert.equal(jumped.history.length, 1);
  // Now hole 3 is empty and only peg 10 (two below) or peg 5 (across) can reach it: two choices,
  // so a tap on hole 3 with nothing picked up does nothing.
  assert.equal(pegJump.tap(jumped, 3).moved, 0);
  // Hole 1 is empty too, and only peg 8 (over 4) can reach it, so tapping hole 1 jumps.
  const auto = pegJump.tap(jumped, 1);
  assert.equal(auto.moved, 1);
  assert.equal(pegsLeft(auto.state.pegs), 12);
  // Undo puts the jumped pegs back.
  const undone = pegJump.undo(jumped);
  assert.equal(undone.pegs, fullBoard(5) & ~1);
  assert.ok(!pegJump.canUndo(undone));
});

for (const level of LEVELS) {
  test(`Peg Jump ${level}: following hints always ends with one peg`, () => {
    for (let i = 0; i < 10; i++) {
      let state = pegJump.create(level, `hint-${i}`);
      while (!pegJump.isWon(state)) {
        assert.ok(!pegJump.isLost(state));
        state = followHint(state);
      }
      assert.equal(pegsLeft(state.pegs), 1);
      assert.equal(state.history.length, holeCount(PEG_LEVELS[level].rows) - 2);
    }
  });
}

test("Peg Jump: stuck with pegs left ends the round with a rating, and hints say to undo", () => {
  // Two pegs far apart on the 15-hole board: no jumps left.
  const state = { ...pegJump.create("easy", "x"), pegs: (1 << 0) | (1 << 14) };
  assert.ok(pegJump.isLost(state));
  const result = pegJump.lostResult(state);
  assert.equal(result.title, "Pretty smart — 2 pegs left");
  assert.equal(result.score, 2, "a ranked finish, with the pegs left as its score");
  assert.equal(result.haptic, "finish", "a neutral feel, not the losing buzz");
  assert.equal(pegJump.hint(state), null);
  assert.equal(goodJump(5, state.pegs), null);
  assert.match(pegJump.noHintText(state), /Undo/);
  assert.equal(rating(1).words, "Genius!");
  assert.equal(rating(5).words, "Keep practicing");
});

test("Peg Jump stays out of the daily set", () => {
  assert.equal(pegJump.daily, false);
  assert.ok(!DAILY_PUZZLES.includes(pegJump));
  assert.equal(DAILY_PUZZLES.length, 15, "the fifteen that take turns in the daily set");
});

// ---------- Moves through the shared puzzle interface ----------

test("every puzzle: restart returns to the starting board, and a tap never changes the start", () => {
  for (const puzzle of PUZZLES) {
    const state = puzzle.create("easy", "restart-check");
    const startCopy = JSON.stringify(state.start);
    let current = state;
    for (let i = 0; i < 5; i++) current = puzzle.tap(current, i * 3, {}).state;
    assert.equal(JSON.stringify(current.start), startCopy, puzzle.id);
    const restarted = puzzle.restart(current);
    const board = (s) => s.board ?? s.revealed ?? s.marks ?? s.pegs;
    assert.equal(JSON.stringify(board(restarted)), JSON.stringify(board(state)), puzzle.id);
  }
});

test("Minesweeper: flags protect squares; tapping a number with its mines flagged digs around it", () => {
  const minesweeper = PUZZLES.find((puzzle) => puzzle.id === "minesweeper");
  // 3×3 with one mine in the corner; the center (a 1) is open.
  const mines = [true, false, false, false, false, false, false, false, false];
  const counts = countMines(mines, 3, 3);
  const revealed = [false, false, false, false, true, false, false, false, false];
  let state = { cols: 3, rows: 3, mines, counts, start: revealed, revealed, flags: new Array(9).fill(false), exploded: null };
  state = minesweeper.flag(state, 0);
  assert.equal(minesweeper.tap(state, 0, {}).state, state, "a flagged square can't be dug");
  state = minesweeper.tap(state, 4, {}).state; // chord on the 1
  assert.ok(minesweeper.isWon(state));
  assert.equal(minesweeper.minesLeft(state), 0);
});

test("Minesweeper: digging a mine loses", () => {
  const minesweeper = PUZZLES.find((puzzle) => puzzle.id === "minesweeper");
  const game = minesweeper.create("easy", "lose-check");
  const mine = game.mines.indexOf(true);
  const after = minesweeper.tap(game, mine, {}).state;
  assert.ok(minesweeper.isLost(after));
  assert.ok(!minesweeper.isWon(after));
});

test("hints point at a useful square", () => {
  for (const puzzle of PUZZLES) {
    const state = puzzle.create("easy", "hint-check");
    const hint = puzzle.hint(state);
    assert.notEqual(hint, null, puzzle.id);
    if (puzzle.id === "minesweeper") assert.equal(state.mines[[hint].flat()[0]], false, "a Minesweeper hint is always safe");
  }
});

test("Minesweeper Hard: hints first catch a wrong flag, then only point at squares the numbers prove safe", () => {
  const minesweeper = PUZZLES.find((puzzle) => puzzle.id === "minesweeper");
  for (let i = 0; i < 15; i++) {
    let state = minesweeper.create("hard", `follow-${i}`);
    const wrong = state.mines.findIndex((mine, j) => !mine && !state.revealed[j]);
    state = { ...state, flags: state.flags.map((_, j) => j === wrong) };
    assert.equal(minesweeper.hint(state), wrong);
    assert.match(minesweeper.hintText(state, wrong), /isn't on a mine/);
    state = minesweeper.flag(state, wrong);
    let hints = 0;
    while (!minesweeper.isWon(state) && hints++ < 200) {
      const hint = minesweeper.hint(state);
      const [cell, ...proof] = [hint].flat();
      assert.equal(state.mines[cell], false, "a hinted square is safe");
      assert.ok(proof.every((p) => state.revealed[p]), "the proof is open numbers");
      assert.doesNotMatch(minesweeper.hintText(state, hint), /^That square is safe/, "every hint says why");
      state = minesweeper.tap(state, cell).state;
    }
    assert.ok(minesweeper.isWon(state), `seed follow-${i}`);
  }
});

for (const level of ["medium", "hard"]) {
  test(`Sliding Tiles ${level}: there's a hint, and following it solves the board`, () => {
    const tiles = PUZZLES.find((puzzle) => puzzle.id === "sliding-tiles");
    for (let i = 0; i < 10; i++) {
      let state = tiles.create(level, `follow-${i}`);
      assert.ok(!tiles.hasHint || tiles.hasHint(state));
      assert.match(tiles.hintText(state), /tile|corner/);
      let moves = 0;
      while (!tiles.isWon(state) && moves++ < 1000) {
        const { state: next, moved } = tiles.tap(state, tiles.hint(state));
        assert.equal(moved, 1, "each hint is one tile next to the gap");
        state = next;
      }
      assert.ok(tiles.isWon(state), `seed follow-${i}`);
    }
  });
}

// ---------- Nonogram ----------

const nonogram = PUZZLES.find((puzzle) => puzzle.id === "nonogram");

test("Nonogram: clues and line logic", () => {
  assert.deepEqual(clueOf([1, 1, 0, 1, 0, 0, 1, 1, 1]), [2, 1, 3]);
  assert.deepEqual(clueOf([0, 0, 0]), []);
  // A 4 in 5 squares: the middle three are always filled.
  assert.deepEqual(solveLine([4], [-1, -1, -1, -1, -1]), [-1, 1, 1, 1, -1]);
  // 2 1 in 4 squares fits only one way.
  assert.deepEqual(solveLine([2, 1], [-1, -1, -1, -1]), [1, 1, 0, 1]);
  // Nothing filled: everything is empty.
  assert.deepEqual(solveLine([], [-1, -1, -1]), [0, 0, 0]);
  // A known filled square pins a 1 next to it; impossible lines give null.
  assert.deepEqual(solveLine([1], [-1, 1, -1]), [0, 1, 0]);
  assert.equal(solveLine([3], [-1, 0, -1]), null);
});

test("Nonogram: every hand-drawn picture has one answer that logic alone finds", () => {
  for (const [size, pictures] of Object.entries(PICTURES)) {
    const names = new Set();
    for (const picture of pictures) {
      assert.equal(picture.rows.length, Number(size), picture.name);
      assert.ok(picture.rows.every((row) => row.length === Number(size)), picture.name);
      assert.ok(solvedByLines(parsePicture(picture.rows), Number(size)), `${size}×${size} ${picture.name}`);
      names.add(picture.name);
    }
    assert.equal(names.size, pictures.length, "no picture twice in a size");
    assert.ok(pictures.length >= 12);
  }
});

test("Nonogram: every event picture is a square that logic alone solves", () => {
  for (const [theme, pictures] of Object.entries(THEMED_PICTURES)) {
    for (const picture of pictures) {
      const size = picture.rows.length;
      assert.ok([5, 8, 10].includes(size), `${theme} ${picture.name}`);
      assert.ok(picture.rows.every((row) => row.length === size), `${theme} ${picture.name}`);
      assert.ok(solvedByLines(parsePicture(picture.rows), size), `${theme} ${picture.name}`);
    }
  }
});

for (const level of LEVELS) {
  test(`Nonogram ${level}: puzzles are seeded, solvable by logic, and following hints solves them`, () => {
    for (let i = 0; i < 25; i++) {
      const state = nonogram.create(level, `n-${i}`);
      assert.deepEqual(nonogram.create(level, `n-${i}`).solution, state.solution);
      assert.ok(solvedByLines(state.solution, state.size));
      assert.deepEqual(state.clues, cluesFor(state.solution, state.size));
      let current = state;
      let hints = 0;
      while (!nonogram.isWon(current) && hints++ < 200) {
        const hint = nonogram.hint(current);
        const cells = [hint].flat();
        const next = nextNonogramHint(current);
        assert.match(nonogram.hintText(current), /(row|column) \d+ \(/, "every hint names its line and clue");
        const marks = current.marks.slice();
        for (const cell of cells) {
          assert.equal(Boolean(current.solution[cell]), next.fill, "a hint is always right");
          marks[cell] = next.fill ? FILLED : NONO_CROSS;
        }
        current = { ...current, marks };
      }
      assert.ok(nonogram.isWon(current), `${level} n-${i}`);
    }
  });
}

test("Nonogram: over the daily rotation, every Medium picture comes up as a daily puzzle", () => {
  const shown = new Set();
  for (let i = 0; i < 200; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    if (dailyRotation(day).some((p) => p.id === "nonogram")) shown.add(nonogram.create("medium", day).name);
  }
  assert.equal(shown.size, PICTURES[8].length);
});

test("Nonogram: daily puzzles are pictures taken in turn; other puzzles are sometimes patterns", () => {
  const playDays = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10))
    .filter((day) => dailyRotation(day).some((p) => p.id === "nonogram"));
  const days = playDays.map((day) => nonogram.create("medium", day));
  assert.ok(days.every((p) => p.name));
  assert.equal(new Set(days.map((p) => p.name)).size, days.length, "a different picture each day it's played");
  const names = Array.from({ length: 60 }, (_, i) => createNonogram("easy", `x-${i}`).name);
  assert.ok(names.some((name) => name === null), "some patterns");
  assert.ok(names.filter(Boolean).length > 30, "mostly pictures");
});

test("Nonogram: tap cycles fill → ✕ → empty; drags paint and undo in one step; hints catch wrong marks first", () => {
  const start = nonogram.create("easy", "taps");
  const filled = nonogram.tap(start, 0).state;
  assert.equal(filled.marks[0], FILLED);
  assert.equal(nonogram.tap(filled, 0).state.marks[0], NONO_CROSS);
  assert.equal(nonogram.tap(nonogram.tap(filled, 0).state, 0).state.marks[0], 0);
  // A drag that starts on an empty square fills the empty squares it passes, not ✕ ones.
  const value = nonogram.paintValue(start, 1);
  assert.equal(value, FILLED);
  const withCross = { ...start, marks: start.marks.map((m, i) => (i === 3 ? NONO_CROSS : m)) };
  let dragged = nonogram.paint(withCross, 1, { first: true, value, from: 0 });
  dragged = nonogram.paint(dragged, 2, { value, from: 0 });
  dragged = nonogram.paint(dragged, 3, { value, from: 0 });
  assert.deepEqual(dragged.marks.slice(1, 4), [FILLED, FILLED, NONO_CROSS]);
  assert.deepEqual(nonogram.undo(dragged).marks, withCross.marks);
  // From a ✕, a drag marks empty squares ✕ (leaving filled ones); from a filled square, it clears.
  const crossValue = nonogram.paintValue(withCross, 3);
  assert.equal(crossValue, NONO_CROSS);
  let crossed = nonogram.paint(dragged, 4, { first: true, value: crossValue, from: NONO_CROSS });
  crossed = nonogram.paint(crossed, 2, { value: crossValue, from: NONO_CROSS });
  assert.equal(crossed.marks[4], NONO_CROSS);
  assert.equal(crossed.marks[2], FILLED);
  const clearValue = nonogram.paintValue(dragged, 1);
  assert.equal(clearValue, 0);
  let cleared = nonogram.paint(dragged, 1, { first: true, value: clearValue, from: FILLED });
  cleared = nonogram.paint(cleared, 3, { value: clearValue, from: FILLED });
  assert.equal(cleared.marks[1], 0);
  assert.equal(cleared.marks[3], NONO_CROSS, "a clearing drag leaves ✕ alone");
  // A wrong fill is pointed out before anything else.
  const wrong = start.solution.findIndex((v) => !v);
  const bad = { ...start, marks: start.marks.map((m, i) => (i === wrong ? FILLED : m)) };
  assert.equal(nonogram.hint(bad), wrong);
  assert.match(nonogram.hintText(bad), /shouldn't be filled/);
  // Winning names the picture.
  const solved = { ...start, marks: start.solution.map((v) => (v ? FILLED : 0)) };
  assert.ok(nonogram.isWon(solved));
  assert.match(nonogram.winText(solved), start.name ? /You drew/ : /complete/);
});

test("the daily set rotates: four of the fifteen each day, each coming up 4 days in 15, in different groups", () => {
  const counts = new Map();
  const sets = new Set();
  for (let i = 0; i < 30; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    const set = dailyRotation(day);
    assert.equal(set.length, 4);
    assert.equal(new Set(set).size, 4, "no puzzle twice in a day");
    assert.deepEqual(dailyRotation(day), set, "the same for everyone");
    assert.ok(!set.some((p) => p.id === "peg-jump"));
    for (const p of set) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
    sets.add(set.map((p) => p.id).sort().join());
  }
  assert.equal(counts.size, 15);
  assert.deepEqual([...counts.values()], new Array(15).fill(8), "each comes up 8 times in 30 days");
  assert.ok(sets.size >= 15, "the groups change from day to day");
});

test("the sixth rotation (four of eleven, before the classics) is kept for streaks from those days", () => {
  const counts = new Map();
  for (let i = 0; i < 22; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    for (const p of sixthDailyRotation(day)) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
  }
  assert.equal(counts.size, 11);
  assert.ok(CLASSICS.every((id) => !counts.has(id)));
  assert.deepEqual([...counts.values()], new Array(11).fill(8));
  assert.deepEqual(sixthDailyRotation("2026-12-14").map((p) => p.id), ["lights-out", "sliding-tiles", "minesweeper", "queens"], "as it was");
  assert.deepEqual(sixthDailyRotation("2026-11-03").map((p) => p.id), ["sliding-tiles", "minesweeper", "queens", "nonogram"], "as it was");
});

test("the fifth rotation (four of ten, before Light Up) is kept for streaks from those days", () => {
  const counts = new Map();
  for (let i = 0; i < 20; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    for (const p of fifthDailyRotation(day)) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
  }
  assert.equal(counts.size, 10);
  assert.ok(!counts.has("light-up") && CLASSICS.every((id) => !counts.has(id)));
  assert.deepEqual([...counts.values()], new Array(10).fill(8));
  assert.deepEqual(fifthDailyRotation("2026-11-03").map((p) => p.id), ["lights-out", "sliding-tiles", "minesweeper", "queens"], "as it was");
});

test("the fourth rotation (four of nine, before Bridges) is kept for streaks from those days", () => {
  const counts = new Map();
  for (let i = 0; i < 18; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    for (const p of fourthDailyRotation(day)) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
  }
  assert.equal(counts.size, 9);
  assert.ok(!counts.has("bridges") && !counts.has("light-up"));
  assert.deepEqual(fourthDailyRotation("2026-11-03").map((p) => p.id), ["zip", "binary", "sudoku", "lights-out"], "as it was");
});

test("the third rotation (four of eight, before Sudoku) is kept for streaks from those days", () => {
  const counts = new Map();
  for (let i = 0; i < 16; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    for (const p of thirdDailyRotation(day)) counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
  }
  assert.equal(counts.size, 8);
  assert.ok(!counts.has("sudoku") && !counts.has("bridges") && !counts.has("light-up"));
  assert.deepEqual([...counts.values()], new Array(8).fill(8));
  assert.deepEqual(thirdDailyRotation("2026-11-03").map((p) => p.id), ["lights-out", "sliding-tiles", "minesweeper", "queens"], "as it was");
});

test("the second rotation (four of seven) is kept exactly as it was, for streaks from those days", () => {
  const seven = DAILY_PUZZLES.filter((p) => p.id !== "binary");
  for (let i = 0; i < 14; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    const n = Math.floor(Date.UTC(2026, 11, 1 + i) / 86_400_000);
    const before = Array.from({ length: 4 }, (_, k) => seven[(n * 4 + k) % 7].id); // the old formula
    assert.deepEqual(secondDailyRotation(day).map((p) => p.id), before);
  }
});

test("the first rotation (four of five) is kept for streaks from those days", () => {
  const set = firstDailyRotation("2026-12-04");
  assert.equal(set.length, 4);
  assert.ok(set.every((p) => ![...CLASSICS, "codebreaker", "zip", "binary", "sudoku", "bridges", "light-up", "peg-jump"].includes(p.id)));
});

test("Nonogram's daily turn counts its own days, so pictures go in order whatever the rotation's length", () => {
  let last = null;
  for (let i = 0; i < 40; i++) {
    const day = new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10);
    if (!dailyRotation(day).some((p) => p.id === "nonogram")) continue;
    const turn = dailyTurn("nonogram", day);
    if (last !== null) assert.equal(turn, last + 1, `one more turn on ${day}`);
    last = turn;
  }
  assert.ok(last > 0);
});

// ---------- Binary Grid ----------

const binary = PUZZLES.find((puzzle) => puzzle.id === "binary");

/** Does what each Binary Grid hint says, tapping as the words say, and checks each hint is right. */
function followBinaryHints(start) {
  let state = start;
  const rules = new Set();
  let hints = 0;
  while (!binary.isWon(state) && hints++ < 200) {
    const hint = binary.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const [cell] = [hint].flat();
    const text = binary.hintText(state);
    const taps = /tap it twice/.test(text) ? 2 : /tap it once/.test(text) ? 1 : 0;
    assert.ok(taps, `every hint says how to tap: ${text}`);
    const wasEmpty = state.marks[cell] === null;
    for (let t = 0; t < taps; t++) state = binary.tap(state, cell).state;
    if (wasEmpty) assert.equal(state.marks[cell], state.solution[cell], `the hint was right: ${text}`);
    const step = binaryStep(state.marks, state.size); // for the record of which steps came up
    if (step) rules.add(step.rule);
  }
  return { solved: binary.isWon(state), rules };
}

for (const level of LEVELS) {
  test(`Binary Grid ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    for (let i = 0; i < 20; i++) {
      const state = binary.create(level, `b-${i}`);
      const { size } = BINARY_LEVELS[level];
      assert.equal(state.size, size);
      assert.deepEqual(binary.create(level, `b-${i}`).givens, state.givens, "same seed, same puzzle");
      assert.ok(binarySolved(state.solution, size), "the answer keeps the rules");
      assert.ok(state.givens.every((v, k) => v === null || v === state.solution[k]));
      const logic = solveBinary(state.givens, size);
      assert.ok(logic.solved, "forced steps alone finish it, so there's only one answer");
      assert.deepEqual(logic.board, state.solution);
      const simple = solveBinary(state.givens, size, { lookAhead: false }).solved;
      if (level === "hard") assert.ok(!simple, "Hard needs the look-ahead step");
      else assert.ok(simple, `${level} needs only the simple steps`);
      assert.ok(followBinaryHints(state).solved, `${level} b-${i}`);
    }
  });
}

test("Binary Grid: puzzles are made quickly, even Hard", () => {
  const start = performance.now();
  for (let i = 0; i < 10; i++) createBinary("hard", `speed-${i}`);
  assert.ok((performance.now() - start) / 10 < 200, "under 0.2 s each");
});

test("Binary Grid: taps cycle empty → 0 → 1 → empty; given numbers don't change; drags paint like a tap", () => {
  const start = binary.create("easy", "taps");
  const free = start.givens.findIndex((v) => v === null);
  const given = start.givens.findIndex((v) => v !== null);
  const zero = binary.tap(start, free).state;
  assert.equal(zero.marks[free], 0);
  const one = binary.tap(zero, free).state;
  assert.equal(one.marks[free], 1);
  assert.equal(binary.tap(one, free).state.marks[free], null);
  assert.equal(binary.tap(start, given).moved, 0, "a given number can't be tapped");
  assert.deepEqual(binary.undo(one).marks, zero.marks);
  assert.deepEqual(binary.restart(one).marks, start.givens);
  // A drag from an empty square fills empty squares with 0, and skips given ones.
  const empties = start.givens.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  const value = binary.paintValue(start, empties[0]);
  assert.equal(value, 0);
  let dragged = binary.paint(start, empties[0], { first: true, value, from: null });
  dragged = binary.paint(dragged, empties[1], { value, from: null });
  dragged = binary.paint(dragged, given, { value, from: null });
  assert.equal(dragged.marks[empties[0]], 0);
  assert.equal(dragged.marks[empties[1]], 0);
  assert.equal(dragged.marks[given], start.givens[given]);
  assert.deepEqual(binary.undo(dragged).marks, start.marks, "a whole drag undoes in one step");
  assert.equal(binary.paintValue(start, given), undefined, "a drag from a given number does nothing");
});

test("Binary Grid: three in a row and too many of a number are both marked as broken", () => {
  const size = 6;
  const board = new Array(36).fill(null);
  board[0] = board[1] = board[2] = 1; // three 1s in row 1
  assert.deepEqual([...brokenSquares(board, size)].sort((a, b) => a - b), [0, 1, 2]);
  const counted = new Array(36).fill(null);
  [6, 8, 10, 11].forEach((i) => { counted[i] = 0; }); // four 0s in a row of six
  assert.deepEqual([...brokenSquares(counted, size)].sort((a, b) => a - b), [6, 8, 10, 11]);
});

test("Binary Grid: hints catch a wrong number first, then explain the pair, gap and count steps", () => {
  const start = binary.create("medium", "hint-order");
  const free = start.givens.findIndex((v) => v === null);
  const wrongValue = 1 - start.solution[free];
  const bad = { ...start, marks: start.marks.map((v, i) => (i === free ? wrongValue : v)) };
  assert.equal([binary.hint(bad)].flat()[0], free);
  assert.match(binary.hintText(bad), /should be [01], not [01]/);
  // Each simple step on a hand-made row.
  const size = 6;
  const blank = () => new Array(36).fill(null);
  const pair = blank();
  pair[1] = pair[2] = 0;
  assert.deepEqual(binaryStep(pair, size), binaryStep(pair, size)); // stable
  const p = binaryStep(pair, size);
  assert.equal(p.rule, "pair");
  assert.equal(p.value, 1);
  assert.ok([0, 3].includes(p.cell));
  const gap = blank();
  gap[0] = gap[2] = 1;
  const g = binaryStep(gap, size);
  assert.equal(g.rule, "gap");
  assert.deepEqual([g.cell, g.value], [1, 0]);
  const count = blank();
  [count[0], count[1], count[2], count[3]] = [1, 1, 0, 1]; // the 1s are all in, so the rest are 0
  const c = binaryStep(count, size);
  assert.equal(c.rule, "count");
  assert.equal(c.value, 0);
  const texts = { pair: /side by side/, gap: /between two/, count: /already has all three/ };
  for (const [rule, board] of [["pair", pair], ["gap", gap], ["count", count]]) {
    const state = { size, givens: blank(), solution: new Array(36).fill(0), marks: board, history: [] };
    // A made-up solution can't be checked for wrong numbers, so ask for the step's words directly.
    const step = binaryStep(board, size);
    state.solution = board.map((v, i) => (i === step.cell ? step.value : v ?? 0));
    assert.match(binary.hintText(state), texts[rule]);
  }
});

test("Binary Grid Hard: the look-ahead hint says what the line still needs", () => {
  for (let i = 0; i < 10; i++) {
    let state = binary.create("hard", `ahead-${i}`);
    for (let n = 0; n < 200 && !binary.isWon(state); n++) {
      const step = binaryStep(state.marks, state.size);
      if (step.rule === "ahead") {
        assert.match(binary.hintText(state), /needs \d+ more 0s? and \d+ more 1s?/);
        return;
      }
      state = { ...state, marks: state.marks.map((v, k) => (k === step.cell ? step.value : v)) };
    }
  }
  assert.fail("no look-ahead step came up");
});

// ---------- Code Breaker ----------

const codeBreaker = PUZZLES.find((puzzle) => puzzle.id === "codebreaker");

test("Code Breaker: scoring counts right spots and right colors in wrong spots", () => {
  assert.deepEqual(score([0, 1, 2, 3], [0, 1, 2, 3]), { exact: 4, near: 0 });
  assert.deepEqual(score([0, 1, 2, 3], [3, 2, 1, 0]), { exact: 0, near: 4 });
  assert.deepEqual(score([0, 0, 1, 1], [1, 0, 2, 0]), { exact: 1, near: 2 });
  assert.deepEqual(score([4, 4, 4, 4], [0, 1, 2, 3]), { exact: 0, near: 0 });
  assert.deepEqual(score([0, 0, 0, 1], [0, 1, 1, 1]), { exact: 2, near: 0 });
});

/** Plays Code Breaker by doing what each hint says, through the real tap interface. */
function followCodeHints(state) {
  const { pegs, maxGuesses } = state;
  const palette = maxGuesses * pegs;
  const check = palette + state.colors;
  let hints = 0;
  while (!codeBreaker.isWon(state) && !codeBreaker.isLost(state) && hints++ < 200) {
    const hint = [codeBreaker.hint(state)].flat();
    const text = codeBreaker.hintText(state);
    assert.ok(text.length > 20);
    const row = state.guesses.length * pegs;
    const preview = hint.filter((i) => i >= row && i < row + pegs).map((i) => [i - row, codeBreaker.hintPreview(state, i - row)]);
    if (/can't be/.test(text)) {
      // Take out the peg the hint says is wrong.
      state = codeBreaker.tap(state, hint[0]).state;
      continue;
    }
    // Fill the guess with the previewed colors (keeping any it doesn't mention), then check.
    const target = state.current.slice();
    for (const [spot, color] of preview) if (color !== null && color !== undefined) target[spot] = color;
    for (let spot = 0; spot < pegs; spot++) if (state.current[spot] !== null) state = codeBreaker.tap(state, row + spot).state;
    const possible = possibleCodes(state, state.guesses);
    const filler = possible.find((code) => target.every((c, i) => c === null || code[i] === c)) ?? possible[0];
    for (let spot = 0; spot < pegs; spot++) state = codeBreaker.tap(state, palette + (target[spot] ?? filler[spot])).state;
    state = codeBreaker.tap(state, check).state;
  }
  return state;
}

/** Does exactly one thing per hint, the way a player would: tap the glowing peg, color or Check. */
function followCodeHintsLiterally(state) {
  const { pegs, maxGuesses } = state;
  const palette = maxGuesses * pegs;
  const check = palette + state.colors;
  for (let taps = 0; taps < 300; taps++) {
    if (codeBreaker.isWon(state) || codeBreaker.isLost(state)) return state;
    const row = state.guesses.length * pegs;
    const hint = [codeBreaker.hint(state)].flat();
    const text = codeBreaker.hintText(state);
    let tap;
    if (/can't be|take out/.test(text)) tap = hint[0]; // the glowing peg comes out
    else if (!state.current.includes(null)) tap = check;
    else {
      // Tapping a color fills the first empty spot, so the hint must say what goes there.
      const spot = state.current.indexOf(null);
      const color = codeBreaker.hintPreview(state, spot);
      assert.ok(color !== null && color !== undefined, `the hint shows a color for spot ${spot + 1}: "${text}"`);
      if (/prove spot/.test(text)) assert.ok(hint.includes(palette + color), "the proven color glows");
      tap = palette + color;
    }
    const next = codeBreaker.tap(state, tap);
    assert.equal(next.moved, 1, `the hinted tap does something: "${text}"`);
    state = next.state;
  }
  assert.fail("following the hints went round in circles");
}

test("Code Breaker: every hint can be followed one tap at a time, and doing so cracks the code", () => {
  for (const [level, games] of [["easy", 150], ["medium", 40], ["hard", 8]]) {
    for (let i = 0; i < games; i++) {
      const end = followCodeHintsLiterally(codeBreaker.create(level, `f${i}`));
      assert.ok(codeBreaker.isWon(end), `${level} f${i}`);
    }
  }
});

test("Code Breaker: a suggested guess keeps the pegs already placed, and pegs that can't go together are pointed out", () => {
  const state = { ...codeBreaker.create("medium", "keep"), code: [0, 0, 2, 3] };
  const after = (taps) => taps.reduce((s, i) => codeBreaker.tap(s, i).state, state);
  const palette = state.maxGuesses * state.pegs;
  const check = palette + state.colors;
  // Guess 1: red red blue blue → the answer rules things out.
  let s = after([palette, palette, palette + 1, palette + 1, check]);
  // Put orange in spot 1 if that's possible, and see that the suggestion keeps it.
  s = codeBreaker.tap(s, palette + 0).state;
  const shown = [0, 1, 2, 3].map((spot) => s.current[spot] ?? codeBreaker.hintPreview(s, spot));
  assert.ok(possibleCodes(s, s.guesses).some((code) => code.join() === shown.join()), `${shown} fits the clues`);
  // A full row that fits says it could be right; one that can't be the code says what to take out.
  const fits = possibleCodes(s, s.guesses)[0];
  let full = { ...s, current: fits };
  assert.match(codeBreaker.hintText(full), /could be right/);
  full = { ...s, current: [2, 2, 2, 2] };
  assert.match(codeBreaker.hintText(full), /can't be|take out/);
  // Each peg could be right on its own, but not all together: blue blue in spots 1–2 after
  // "red red blue blue" scored 2 right spots means red is in spots 1–2 or blue in spots 3–4.
  const clash = { ...s, current: [1, 1, 0, 0] };
  assert.equal(possibleCodes(s, s.guesses).some((code) => code.join() === "1,1,0,0"), false);
  assert.match(codeBreaker.hintText(clash), /can't be|take out the glowing/);
});

test("Code Breaker: hints share one list of codes per level, however many moves are made", () => {
  let state = codeBreaker.create("hard", "memory");
  const palette = state.maxGuesses * state.pegs;
  const t = Date.now();
  for (let i = 0; i < 40; i++) {
    state = codeBreaker.tap(state, palette + (i % state.colors)).state;
    codeBreaker.hintText(state);
    if (!state.current.includes(null)) state = codeBreaker.tap(state, palette + state.colors).state;
    if (codeBreaker.isWon(state) || codeBreaker.isLost(state)) break;
  }
  assert.ok(Date.now() - t < 8000, "a fresh 32,768-code list per move would be far slower");
});

for (const level of LEVELS) {
  test(`Code Breaker ${level}: following the hints cracks the code within the guesses allowed`, () => {
    for (let i = 0; i < 12; i++) {
      const start = codeBreaker.create(level, `cb-${i}`);
      assert.deepEqual(codeBreaker.create(level, `cb-${i}`).code, start.code, "seeded");
      assert.equal(start.code.length, CODE_LEVELS[level].pegs);
      if (!CODE_LEVELS[level].repeats) assert.equal(new Set(start.code).size, start.code.length, "Easy codes use each color once");
      const end = followCodeHints(start);
      assert.ok(codeBreaker.isWon(end), `${level} cb-${i}: cracked in ${end.guesses.length}`);
    }
  });
}

test("Code Breaker: taps fill left to right, a filled peg taps out, Easy blocks repeats, and a wrong color is pointed out", () => {
  let state = codeBreaker.create("easy", "taps");
  const palette = state.maxGuesses * state.pegs;
  state = codeBreaker.tap(state, palette + 2).state;
  state = codeBreaker.tap(state, palette + 4).state;
  assert.deepEqual(state.current, [2, 4, null, null]);
  assert.equal(codeBreaker.tap(state, palette + 2).moved, 0, "no repeats on Easy");
  state = codeBreaker.tap(state, 0).state;
  assert.deepEqual(state.current, [null, 4, null, null]);
  assert.deepEqual(codeBreaker.undo(state).current, [2, 4, null, null]);
  // After a guess with no right colors, putting one of those colors in is called out.
  const code = state.code;
  const none = [0, 1, 2, 3, 4, 5].filter((c) => !code.includes(c));
  if (none.length >= 2) {
    const guess = [...none, ...code].slice(0, 4);
    let s = codeBreaker.restart(state);
    for (const c of guess) s = codeBreaker.tap(s, palette + c).state;
    s = codeBreaker.tap(s, palette + s.colors).state;
    s = codeBreaker.tap(s, palette + none[0]).state;
    assert.match(codeBreaker.hintText(s), /can't be/);
  }
});

// ---------- Zip ----------

const zipPuzzle = PUZZLES.find((puzzle) => puzzle.id === "zip");

for (const level of LEVELS) {
  test(`Zip ${level}: one answer, and following the hints draws it`, () => {
    for (let i = 0; i < 12; i++) {
      const start = zipPuzzle.create(level, `zip-${i}`);
      const { size } = ZIP_LEVELS[level];
      assert.equal(start.size, size);
      assert.deepEqual(zipPuzzle.create(level, `zip-${i}`).numbers, start.numbers, "seeded");
      const paths = findPaths(size, start.numbers, 3);
      assert.equal(paths.length, 1, "exactly one path fits");
      assert.deepEqual(paths[0], start.solution);
      let state = start;
      let hints = 0;
      while (!zipPuzzle.isWon(state) && hints++ < 100) {
        const cell = zipPuzzle.hint(state);
        assert.match(zipPuzzle.hintText(state), /Go to the glowing square next\. \w+/);
        state = zipPuzzle.tap(state, cell).state;
      }
      assert.ok(zipPuzzle.isWon(state));
    }
  });
}

test("Zip: numbers must come in order, a wrong turn is pointed out, and tapping the line backs up", () => {
  const start = zipPuzzle.create("medium", "rules");
  const { size, solution, numbers } = start;
  const stepTo = (s, target) => zipPuzzle.tap(s, target).state;
  // The line can't pass a number out of order: a hand-made 3×3 with 1 top-left, 2 top-right, 3 bottom-right.
  const tiny = { size: 3, numbers: { 0: 1, 2: 2, 8: 3 }, solution: [0, 1, 2, 5, 4, 3, 6, 7, 8], path: [0], history: [] };
  assert.deepEqual(stepTo(stepTo(tiny, 3), 6).path, [0, 3, 6]);
  assert.deepEqual(stepTo(stepTo(stepTo(tiny, 3), 6), 7).path, [0, 3, 6, 7]);
  assert.equal(zipPuzzle.tap(stepTo(stepTo(stepTo(tiny, 3), 6), 7), 8).moved, 0, "3 before 2 isn't allowed");
  // Follow the solution a few steps, then take a wrong turn if there is one.
  let state = start;
  for (let k = 1; k < 6; k++) state = stepTo(state, solution[k]);
  assert.equal(state.path.length, 6);
  const head = state.path[5];
  const wrong = [head - size, head + size, head - 1, head + 1].find((c) => c >= 0 && c < size * size && c !== solution[6] && !state.path.includes(c) && Math.abs((c % size) - (head % size)) <= 1 && numbers[c] === undefined);
  if (wrong !== undefined) {
    const off = stepTo(state, wrong);
    assert.equal(off.path.length, 7);
    assert.match(zipPuzzle.hintText(off), /wrong way/);
    assert.equal(zipPuzzle.hint(off), solution[5]);
    // Tapping the glowing square backs the line up to it.
    assert.deepEqual(stepTo(off, solution[5]).path, solution.slice(0, 6));
  }
  assert.deepEqual(zipPuzzle.undo(state).path, solution.slice(0, 5));
});

test("Zip: a line that reaches the last number but skips squares is called out (the board from a player's screenshot)", () => {
  // 5×5: 1 at row 4 col 2, 2 at row 2 col 1, … 8 at the top right.
  const numbers = { 16: 1, 5: 2, 24: 3, 13: 4, 18: 5, 7: 6, 9: 7, 4: 8 };
  const solution = [16, 11, 6, 1, 0, 5, 10, 15, 20, 21, 22, 23, 24, 19, 14, 13, 18, 17, 12, 7, 2, 3, 8, 9, 4];
  assert.deepEqual(findPaths(5, numbers, 3), [solution], "that board has exactly one answer");
  // The player's line: every number in order, but the top-left four squares skipped.
  const path = [16, 11, 6, 5, 10, 15, 20, 21, 22, 23, 24, 19, 14, 13, 18, 17, 12, 7, 8, 9, 4];
  const state = { size: 5, numbers, solution, path, history: [] };
  assert.ok(!zipPuzzle.isWon(state));
  assert.equal(zipPuzzle.hint(state), 6, "back up to the square after which the line went wrong");
  assert.match(zipPuzzle.hintText(state), /reached 8 but missed 4 squares — it has to go through every one/);
  const before = { ...state, path: path.slice(0, -1) };
  assert.match(zipPuzzle.notice(before, state), /every square — 4 are still empty/);
  assert.equal(zipPuzzle.notice(before, before), null);
});

// ---------- Sudoku ----------

const sudoku = PUZZLES.find((puzzle) => puzzle.id === "sudoku");
const sdShapeOf = (state) => shapeOf(state.size, state.boxRows, state.boxCols);

/** Does what each Sudoku hint says: tap the square, then the number. Checks each hint is right. */
function followSudokuHints(start) {
  let state = start;
  const keys = sudokuKeys(start);
  let hints = 0;
  let advanced = 0;
  while (!sudoku.isWon(state) && hints++ < 120) {
    const hint = sudoku.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const [cell] = [hint].flat();
    const text = sudoku.hintText(state);
    const digit = Number(/the (\d) key/.exec(text)?.[1]);
    assert.ok(digit, `every hint says which number to tap: ${text}`);
    assert.equal(digit, state.solution[cell], `the hint is right: ${text}`);
    if (/outlined/.test(text)) advanced++;
    if (/Tap it, then/.test(text)) state = sudoku.tap(state, cell).state;
    assert.equal(state.selected, cell);
    state = sudoku.tap(state, keys.digit(digit)).state;
  }
  return { solved: sudoku.isWon(state), advanced };
}

for (const level of LEVELS) {
  test(`Sudoku ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    let needsMore = 0;
    for (let i = 0; i < 12; i++) {
      const state = sudoku.create(level, `s-${i}`);
      const shape = sdShapeOf(state);
      assert.equal(state.size, SUDOKU_LEVELS[level].size);
      assert.deepEqual(sudoku.create(level, `s-${i}`).givens, state.givens, "same seed, same puzzle");
      assert.ok(sudokuSolved(state.solution, shape), "the answer keeps the rules");
      assert.ok(state.givens.every((v, k) => !v || v === state.solution[k]));
      const logic = solveSudoku(state.givens, shape);
      assert.ok(logic.solved, "forced steps alone finish it, so there's only one answer");
      assert.deepEqual(logic.board, state.solution);
      const singles = solveSudoku(state.givens, shape, { advanced: false }).solved;
      if (level === "hard") needsMore += singles ? 0 : 1;
      else assert.ok(singles, `${level} needs only the two basic steps`);
      const followed = followSudokuHints(state);
      assert.ok(followed.solved, `${level} s-${i}`);
      if (level === "hard" && !singles) assert.ok(followed.advanced > 0, "Hard hints explain the harder steps");
    }
    if (level === "hard") assert.ok(needsMore >= 11, `nearly every Hard puzzle needs pointing or a pair (${needsMore} of 12)`);
  });
}

test("Sudoku: Medium keeps 30 numbers and Easy 14; puzzles are made quickly, even Hard", () => {
  assert.equal(createSudoku("medium", "count").givens.filter(Boolean).length, 30);
  assert.equal(createSudoku("easy", "count").givens.filter(Boolean).length, 14);
  const start = performance.now();
  for (let i = 0; i < 10; i++) createSudoku("hard", `speed-${i}`);
  assert.ok((performance.now() - start) / 10 < 200, "under 0.2 s each");
});

test("Sudoku: select a square, place and remove numbers, notes, erase, and undo", () => {
  const start = sudoku.create("easy", "taps");
  const keys = sudokuKeys(start);
  const shape = sdShapeOf(start);
  const free = start.givens.findIndex((v) => !v);
  const given = start.givens.findIndex((v) => v);
  let state = sudoku.tap(start, free).state;
  assert.equal(state.selected, free);
  assert.equal(sudoku.tap(state, free).state, state, "tapping the selected square again changes nothing");
  state = sudoku.tap(state, keys.digit(3)).state;
  assert.equal(state.marks[free], 3);
  assert.equal(sudoku.tap(state, keys.digit(3)).state.marks[free], 0, "the same number again takes it out");
  state = sudoku.tap(state, keys.digit(5)).state;
  assert.equal(state.marks[free], 5, "another number replaces it");
  // A given number can't change.
  const onGiven = sudoku.tap(sudoku.tap(state, given).state, keys.digit(1));
  assert.equal(onGiven.moved, 0);
  // Notes: toggle numbers in an empty square; placing a number clears it from notes it can see.
  const other = shape.peers[free].find((p) => !start.givens[p]);
  state = sudoku.tap(state, other).state;
  state = sudoku.tap(state, keys.notes).state;
  assert.equal(state.notesMode, true);
  state = sudoku.tap(state, keys.digit(2)).state;
  state = sudoku.tap(state, keys.digit(4)).state;
  assert.equal(state.notes[other], (1 << 2) | (1 << 4));
  state = sudoku.tap(state, keys.digit(4)).state;
  assert.equal(state.notes[other], 1 << 2, "a second tap takes a note out");
  state = sudoku.tap(state, keys.notes).state;
  state = sudoku.tap(state, free).state;
  state = sudoku.tap(state, keys.digit(2)).state;
  assert.equal(state.notes[other], 0, "placing 2 next door clears the noted 2");
  state = sudoku.tap(state, keys.erase).state;
  assert.equal(state.marks[free], 0);
  state = sudoku.undo(state);
  assert.equal(state.marks[free], 2);
  assert.deepEqual(sudoku.restart(state).marks, start.givens);
});

test("Sudoku: repeats are marked, and a wrong number is the first thing a hint points out", () => {
  const start = sudoku.create("medium", "repeats");
  const shape = sdShapeOf(start);
  const free = start.givens.findIndex((v) => !v);
  const seen = shape.peers[free].find((p) => start.givens[p]);
  const marks = start.marks.slice();
  marks[free] = start.givens[seen];
  assert.ok(clashingSquares(marks, shape).has(free));
  assert.ok(clashingSquares(marks, shape).has(seen));
  const wrongValue = (start.solution[free] % 9) + 1;
  const bad = { ...start, marks: start.marks.map((v, i) => (i === free ? wrongValue : v)) };
  assert.equal([sudoku.hint(bad)].flat()[0], free);
  assert.match(sudoku.hintText(bad), new RegExp(`isn't right: that square is ${start.solution[free]}`));
});

test("Sudoku Hard: a hint explains pointing and pairs before the number it leads to", () => {
  const seen = new Set();
  for (let i = 0; i < 12 && seen.size < 2; i++) {
    const state = sudoku.create("hard", `explain-${i}`);
    const shape = sdShapeOf(state);
    const board = state.givens.slice();
    for (;;) {
      const step = nextPlacement(board, shape);
      if (!step) break;
      assert.ok(step.before.length <= 2, "at most two ruling-out steps per hint, so the words stay short");
      for (const before of step.before) {
        const text = sudoku.hintText({ ...state, marks: board.slice() });
        if (before.rule === "pair") assert.match(text, /can only be \d or \d/);
        else assert.match(text, /can only go/);
        seen.add(before.rule === "pair" ? "pair" : "pointing");
      }
      board[step.cell] = step.digit;
    }
  }
  assert.deepEqual([...seen].sort(), ["pair", "pointing"]);
});

// ---------- Bridges ----------

const bridgesGame = PUZZLES.find((puzzle) => puzzle.id === "bridges");

/** Does what each Bridges hint says, by tapping, and checks each hint is right. */
function followBridgesHints(start) {
  let state = start;
  let hints = 0;
  const rules = new Set();
  while (!bridgesGame.isWon(state) && hints++ < 200) {
    const hint = bridgesGame.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const [a, b, ...path] = hint;
    const text = bridgesGame.hintText(state);
    // Longer messages don't fit beside the board on a small phone held sideways (568×320).
    assert.ok(text.length <= 150, `hint fits a small sideways phone: ${text}`);
    const k = state.links.findIndex((link) => [state.islands[link.a].cell, state.islands[link.b].cell].sort().join() === [a, b].sort().join());
    if (/Tap it once/.test(text)) state = bridgesGame.tap(state, path[0]).state;
    else if (/Tap it twice/.test(text)) state = bridgesGame.tap(bridgesGame.tap(state, path[0]).state, path[0]).state;
    else {
      assert.match(text, /Add a bridge/);
      assert.ok(state.counts[k] < state.solution[k], `the hinted bridge belongs in the answer: ${text}`);
      rules.add(/their only way out/.test(text) ? "ahead" : "room");
      state = bridgesGame.tap(bridgesGame.tap(state, a).state, b).state;
    }
  }
  return { solved: bridgesGame.isWon(state), rules };
}

for (const level of LEVELS) {
  test(`Bridges ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    for (let i = 0; i < 20; i++) {
      const state = bridgesGame.create(level, `br-${i}`);
      assert.equal(state.size, BRIDGES_LEVELS[level].size);
      assert.equal(state.islands.length, BRIDGES_LEVELS[level].islands);
      assert.deepEqual(bridgesGame.create(level, `br-${i}`).islands, state.islands, "same seed, same puzzle");
      assert.ok(bridgesSolved(state.islands, state.links, state.solution), "the answer keeps the rules");
      assert.ok(state.islands.every((island) => island.need >= 1 && island.need <= 8));
      const crossings = crossingsOf(state.links);
      assert.ok(state.solution.every((c, k) => !c || crossings[k].every((j) => !state.solution[j])), "no bridges cross in the answer");
      const logic = solveBridges(state);
      assert.ok(logic.solved, "forced steps alone finish it, so there's only one answer");
      assert.deepEqual(logic.counts, state.solution);
      assert.ok(followBridgesHints(state).solved, `${level} br-${i}`);
    }
  });
}

test("Bridges: puzzles are made quickly, even Hard", () => {
  const start = performance.now();
  for (let i = 0; i < 10; i++) createBridges("hard", `speed-${i}`);
  assert.ok((performance.now() - start) / 10 < 200, "under 0.2 s each");
});

test("Bridges: links join islands that face each other; bridges can't cross", () => {
  // A plus shape: islands left, right, top and bottom of an empty middle.
  const size = 5;
  const islands = [{ cell: 2, need: 1 }, { cell: 10, need: 1 }, { cell: 14, need: 1 }, { cell: 22, need: 1 }];
  const links = linksOf(size, islands);
  assert.equal(links.length, 2, "top to bottom, and left to right");
  const crossings = crossingsOf(links);
  assert.deepEqual(crossings, [[1], [0]], "they cross in the middle");
  const state = { size, islands, links, crossings, solution: [1, 0], counts: [0, 0], selected: null, blocked: 0, history: [] };
  let next = bridgesGame.tap(bridgesGame.tap(state, 2).state, 22).state;
  assert.deepEqual(next.counts, [1, 0]);
  next = bridgesGame.tap(bridgesGame.tap(next, 10).state, 14).state;
  assert.deepEqual(next.counts, [1, 0], "a crossing bridge isn't added");
  assert.match(bridgesGame.notice(state, next) ?? bridgesGame.notice({ ...next, blocked: 0 }, next), /can't cross/);
});

test("Bridges: tap one island then another to add bridges, tap a bridge to change it, drag to add, undo", () => {
  const start = bridgesGame.create("easy", "taps");
  const k = start.links.findIndex((link, j) => start.solution[j] > 0);
  const { a, b, path } = start.links[k];
  const [ca, cb] = [start.islands[a].cell, start.islands[b].cell];
  let state = bridgesGame.tap(start, ca).state;
  assert.equal(state.selected, a);
  state = bridgesGame.tap(state, cb).state;
  assert.equal(state.counts[k], 1);
  assert.equal(state.selected, null);
  state = bridgesGame.tap(state, path[0]).state;
  assert.equal(state.counts[k], 2, "tapping a bridge makes it double");
  state = bridgesGame.tap(state, path[0]).state;
  assert.equal(state.counts[k], 0, "and then takes it away");
  // A drag from one island to the other adds a bridge.
  let dragged = bridgesGame.paint(start, ca, { first: true });
  for (const cell of path) dragged = bridgesGame.paint(dragged, cell, {});
  dragged = bridgesGame.paint(dragged, cb, {});
  assert.equal(dragged.counts[k], 1);
  assert.deepEqual(bridgesGame.undo(dragged).counts, start.counts);
});

test("Bridges: two 1s never join, and a wrong bridge is the first thing a hint points out", () => {
  const start = bridgesGame.create("medium", "wrong");
  const k = start.solution.findIndex((c) => c === 0);
  if (k !== -1 && !start.crossings[k].length) {
    const bad = { ...start, counts: start.counts.map((c, j) => (j === k ? 1 : c)) };
    assert.equal(bridgesGame.hintText(bad).startsWith("There shouldn't be a bridge"), true);
  }
  const ones = { size: 5, islands: [{ cell: 0, need: 1 }, { cell: 2, need: 1 }, { cell: 4, need: 2 }, { cell: 14, need: 2 }] };
  ones.links = linksOf(5, ones.islands);
  ones.crossings = crossingsOf(ones.links);
  const step = nextBridge({ ...ones, counts: ones.links.map(() => 0) }, { ahead: false });
  const oneOne = ones.links.findIndex((l) => l.a === 0 && l.b === 1);
  assert.notEqual(step.link, oneOne, "the two 1s are never hinted to join");
});

// ---------- Light Up ----------

const lightUp = PUZZLES.find((puzzle) => puzzle.id === "light-up");

/** Does what each Light Up hint says, tapping as the words say, and checks each hint is right. */
function followLightUpHints(start) {
  let state = start;
  let hints = 0;
  const rules = new Set();
  while (!lightUp.isWon(state) && hints++ < 300) {
    const hint = lightUp.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const cell = hint[0];
    const text = lightUp.hintText(state);
    // Longer messages don't fit beside the board on a small phone held sideways (568×320).
    assert.ok(text.length <= 150, `hint fits a small sideways phone: ${text}`);
    const taps = /tap it twice|tap twice/i.test(text) ? 2 : 1;
    const step = lightUpStep(state.walls, state.size, state.marks);
    if (step && state.marks[cell] === null) {
      rules.add(step.rule);
      const value = taps === 1 ? BULB : DOT;
      assert.equal(state.solution[cell], value === BULB, `the hint is right: ${text}`);
    }
    for (let t = 0; t < taps; t++) state = lightUp.tap(state, cell).state;
  }
  return { solved: lightUp.isWon(state), rules };
}

for (const level of LEVELS) {
  test(`Light Up ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    const { size } = LIGHTUP_LEVELS[level];
    const seen = new Set();
    for (let i = 0; i < (level === "hard" ? 15 : 30); i++) {
      const state = lightUp.create(level, `l-${i}`);
      assert.equal(state.size, size);
      assert.deepEqual(lightUp.create(level, `l-${i}`).walls, state.walls, "same seed, same puzzle");
      const answer = state.solution.map((b) => (b ? BULB : null));
      assert.ok(lightUpSolved(state.walls, size, answer), "the answer keeps the rules");
      const logic = solveLightUp(state.walls, size);
      assert.ok(logic.solved, "solvable by forced steps, so the answer is the only one");
      assert.deepEqual(logic.marks.map((m) => m === BULB), state.solution);
      if (level === "hard") assert.ok(logic.usedLookAhead, "Hard needs the look-ahead step");
      else assert.ok(solveLightUp(state.walls, size, { lookAhead: false }).solved, `${level} needs only the simple steps`);
      const { solved, rules } = followLightUpHints(state);
      assert.ok(solved, `${level} l-${i}`);
      for (const r of rules) seen.add(r);
    }
    assert.ok(seen.has("number") && seen.has("only"), `the main steps come up: ${[...seen]}`);
    if (level === "hard") assert.ok(seen.has("ahead"));
  });
}

test("Light Up: following hints after mistakes still solves it, and a wrong mark is pointed out first", () => {
  for (let i = 0; i < 20; i++) {
    let state = lightUp.create("medium", `oops-${i}`);
    const wrongBulb = state.walls.findIndex((v, k) => v === null && !state.solution[k]);
    const wrongDot = state.solution.findIndex((b) => b);
    state = lightUp.tap(state, wrongBulb).state; // a bulb where none belongs
    assert.deepEqual(lightUp.hint(state), [wrongBulb]);
    assert.match(lightUp.hintText(state), /doesn't belong/);
    state = lightUp.tap(lightUp.tap(state, wrongDot).state, wrongDot).state; // ✕ where a bulb belongs
    assert.ok(followLightUpHints(state).solved);
  }
});

test("Light Up: puzzles are made quickly, even Hard", () => {
  const started = Date.now();
  for (let i = 0; i < 10; i++) createLightUp("hard", `speed-${i}`);
  assert.ok(Date.now() - started < 2000, `10 Hard puzzles in ${Date.now() - started} ms`);
});

test("Light Up: bulbs light their row and column up to a wall; clashes and wrong numbers show", () => {
  // . . # .
  // . . 1 .
  // . . . .
  // # . . .
  const N = null;
  const walls = [N, N, WALL, N, N, N, 1, N, N, N, N, N, WALL, N, N, N];
  const marks = walls.map(() => null);
  marks[0] = BULB;
  const lit = litSquares(walls, 4, marks);
  assert.deepEqual([0, 1, 4, 8].map((i) => lit[i]), [true, true, true, true]);
  assert.equal(lit[3], false, "the wall stops the light");
  assert.equal(lit[12], false, "a wall is never lit");
  marks[8] = BULB; // shines on the bulb at 0
  assert.ok(luBroken(walls, 4, marks).has(0) && luBroken(walls, 4, marks).has(8));
  const crowded = walls.map(() => null);
  crowded[5] = BULB;
  crowded[7] = BULB; // two bulbs beside the 1
  assert.ok(luBroken(walls, 4, crowded).has(6));
});

test("Light Up: taps cycle empty → bulb → ✕ → empty; walls don't change; drags paint like a tap; undo", () => {
  const start = lightUp.create("easy", "taps");
  const free = start.walls.indexOf(null);
  const wall = start.walls.findIndex((v) => v !== null);
  const bulb = lightUp.tap(start, free).state;
  assert.equal(bulb.marks[free], BULB);
  const dot = lightUp.tap(bulb, free).state;
  assert.equal(dot.marks[free], DOT);
  assert.equal(lightUp.tap(dot, free).state.marks[free], null);
  assert.equal(lightUp.tap(start, wall).moved, 0, "a wall can't be tapped");
  assert.deepEqual(lightUp.undo(dot).marks, bulb.marks);
  const others = start.walls.flatMap((v, i) => (v === null && i !== free ? [i] : [])).slice(0, 2);
  const value = lightUp.paintValue(start, free);
  let dragged = lightUp.paint(start, free, { first: true, value, from: null });
  for (const i of others) dragged = lightUp.paint(dragged, i, { value, from: null });
  assert.deepEqual([free, ...others].map((i) => dragged.marks[i]), [BULB, BULB, BULB]);
  assert.equal(lightUp.paint(dragged, wall, { value, from: null }).marks[wall], null, "a drag skips walls");
  assert.deepEqual(lightUp.undo(dragged).marks, start.marks, "one drag, one undo");
});

// ---------- Twists ----------

test("Twists: ten games have one, with a name, rule and size", () => {
  assert.deepEqual(PUZZLES.filter((p) => p.twist).map((p) => p.id).sort(), ["binary", "cages", "codebreaker", "kakuro", "lights-out", "loop", "minesweeper", "sudoku", "tents", "zip"]);
  for (const p of PUZZLES) assert.deepEqual(levelsOf(p), p.twist ? [...LEVELS, "twist"] : LEVELS);
  for (const p of PUZZLES.filter((x) => x.twist)) assert.ok(p.sizes.twist && p.twist.name && p.twist.rule);
});

test("Sudoku Twist (Diagonals): both diagonals hold 1 to 9, one answer by singles, and hints solve it", () => {
  for (const seed of ["a", "b", "c", "d", "e"]) {
    const { givens, solution, diagonal } = createSudoku("twist", seed);
    assert.equal(diagonal, true);
    const shape = shapeOf(9, 3, 3, true);
    assert.equal(shape.units.filter((u) => u.kind === "diagonal").length, 2);
    for (const d of [0, 1]) {
      const values = Array.from({ length: 9 }, (_, k) => solution[d === 0 ? k * 10 : k * 9 + 8 - k]);
      assert.deepEqual(values.sort(), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    }
    assert.ok(givens.filter(Boolean).length >= SUDOKU_LEVELS.twist.keep);
    assert.deepEqual(solveSudoku(givens, shape, { advanced: false }).board, solution);
    // Without the diagonals, the same numbers don't pin down one answer.
    assert.equal(solveSudoku(givens, shapeOf(9, 3, 3), { advanced: true }).solved, false);
    const marks = givens.slice();
    for (let n = 0; n < 81 && marks.includes(0); n++) {
      const hint = nextSudokuHint({ size: 9, boxRows: 3, boxCols: 3, diagonal: true, marks, solution });
      assert.ok(hint && !hint.wrong);
      marks[hint.cell] = hint.digit;
    }
    assert.deepEqual(marks, solution);
  }
  // A repeat on a diagonal is a clash only on the Twist.
  const board = new Array(81).fill(0);
  board[0] = 5;
  board[80] = 5;
  assert.equal(clashingSquares(board, shapeOf(9, 3, 3, true)).size, 2);
  assert.equal(clashingSquares(board, shapeOf(9, 3, 3)).size, 0);
});

test("Sudoku Twist: the hint names the diagonal when it's the reason", () => {
  const sudoku = PUZZLES.find((p) => p.id === "sudoku");
  let named = false;
  for (const seed of ["a", "b", "c", "d", "e", "f"]) {
    let state = sudoku.create("twist", seed);
    for (let n = 0; n < 81 && !sudoku.isWon(state); n++) {
      const text = sudoku.hintText(state);
      if (/diagonal/.test(text)) named = true;
      const [cell] = sudoku.hint(state);
      const digit = sudoku.hintPreview(state);
      const marks = state.marks.slice();
      marks[cell] = digit;
      state = { ...state, marks };
    }
    assert.ok(sudoku.isWon(state));
  }
  assert.ok(named);
});

test("Binary Grid Twist (Signs): signs match the answer, it solves without look-ahead, and hints solve it", () => {
  const binary = PUZZLES.find((p) => p.id === "binary");
  let signHints = 0;
  for (const seed of ["a", "b", "c", "d", "e", "f"]) {
    const { size, givens, solution, signs } = createBinary("twist", seed);
    assert.equal(size, 8);
    assert.ok(signs.length >= 6, `${signs.length} signs`);
    for (const { a, b, same } of signs) {
      assert.ok(b === a + 1 ? a % size < size - 1 : b === a + size);
      assert.equal(solution[a] === solution[b], same);
    }
    assert.ok(binarySolved(solution, size, signs));
    const solved = solveBinary(givens, size, { signs, lookAhead: false });
    assert.deepEqual(solved.board, solution);
    // The signs are needed: the numbers alone don't solve it.
    assert.equal(solveBinary(givens, size).solved, false);
    let state = binary.create("twist", seed);
    for (let n = 0; n < 64 && !binary.isWon(state); n++) {
      const hint = nextBinaryHint(state);
      assert.ok(hint && !hint.wrong);
      if (hint.rule === "sign") {
        signHints++;
        assert.match(binary.hintText(state), /sign says/);
      }
      const marks = state.marks.slice();
      marks[hint.cell] = hint.value;
      state = { ...state, marks };
    }
    assert.ok(binary.isWon(state));
  }
  assert.ok(signHints > 10);
});

test("Binary Grid Twist: a broken sign turns both squares red, and a wrong grid doesn't win", () => {
  const signs = [{ a: 0, b: 1, same: true }, { a: 2, b: 8, same: false }];
  const board = new Array(64).fill(null);
  board[0] = 0;
  board[1] = 1;
  board[2] = 1;
  board[8 + 2] = 1;
  assert.deepEqual([...brokenSquares(board, 8, signs)].sort((x, y) => x - y), [0, 1]);
  board[8] = null;
  board[2] = 1;
  const signs2 = [{ a: 2, b: 10, same: false }];
  assert.deepEqual([...brokenSquares(board, 8, signs2)].sort((x, y) => x - y), [2, 10]);
  const binary = PUZZLES.find((p) => p.id === "binary");
  const state = binary.create("twist", "x");
  // The answer with one sign flipped can't be a win.
  const flipped = { ...state, marks: state.solution, signs: state.signs.map((s, k) => (k === 0 ? { ...s, same: !s.same } : s)) };
  assert.equal(binary.isWon(flipped), false);
  assert.ok(binary.isWon({ ...state, marks: state.solution }));
});

test("Lights Out Twist (Wraparound): a tap on an edge flips the far side, and the fewest taps solve it", () => {
  // A corner flips itself, its two neighbours, and the squares across both edges.
  assert.deepEqual(lightNeighbors(5, 0, true).sort((a, b) => a - b), [0, 1, 4, 5, 20]);
  assert.deepEqual(lightNeighbors(5, 0).sort((a, b) => a - b), [0, 1, 5]);
  for (const seed of ["a", "b", "c", "d", "e"]) {
    const { size, board, par, wrap } = createLightsOut("twist", seed);
    assert.equal(size, 5);
    assert.equal(wrap, true);
    const taps = solve(board, size, true);
    assert.equal(taps.length, par);
    let b = board;
    for (const cell of taps) b = press(b, size, cell, true);
    assert.ok(lightsOff(b));
  }
  const lights = PUZZLES.find((p) => p.id === "lights-out");
  const state = lights.create("twist", "a");
  assert.match(lights.hintText(state, 0), /bottom and right edges/);
  assert.equal(lights.hintText(state, 12), undefined);
  assert.equal(lights.hintText(lights.create("easy", "a"), 0), undefined);
});

test("Zip Twist (Walls): walls never block the answer, it's the only path, and hints solve it", () => {
  const zip = PUZZLES.find((p) => p.id === "zip");
  for (const seed of ["a", "b", "c", "d", "e", "f"]) {
    const { size, numbers, solution, walls } = createZip("twist", seed);
    assert.equal(size, 6);
    assert.ok(walls.length >= 1);
    const blocked = wallSet(walls);
    for (let k = 1; k < solution.length; k++) assert.ok(!blocked.has(wallKey(solution[k - 1], solution[k])));
    const paths = findPaths(size, numbers, 2, null, Infinity, blocked);
    assert.equal(paths.length, 1);
    assert.deepEqual(paths[0], solution);
    // Without the walls, the same numbers fit more than one path.
    assert.equal(findPaths(size, numbers, 2).length, 2);
    let state = zip.create("twist", seed);
    for (let n = 0; n < 40 && !zip.isWon(state); n++) {
      const hint = nextZipHint(state);
      assert.equal(hint.kind, "next");
      state = zip.tap(state, hint.cells[0]).state;
    }
    assert.ok(zip.isWon(state));
  }
  // A tap can't take the line through a wall.
  const state = zip.create("twist", "a");
  const [a, b] = state.walls[0];
  const at = { ...state, path: [a] };
  assert.equal(zip.tap(at, b).moved, 0);
});

test("Code Breaker Twist (Right spots only): answers show no ○, and following hints always cracks it in 10", () => {
  const L = CODE_LEVELS.twist;
  assert.deepEqual(answerFor(L, [0, 1, 2, 3], [1, 0, 2, 4]), { exact: 1, near: 0 });
  assert.deepEqual(answerFor(CODE_LEVELS.easy, [0, 1, 2, 3], [1, 0, 2, 4]), { exact: 1, near: 2 });
  const codes = allCodes(L);
  let worst = 0;
  for (let k = 0; k < codes.length; k += 7) {
    const code = codes[k];
    const guesses = [];
    for (let g = 0; g < L.guesses; g++) {
      let current = new Array(L.pegs).fill(null);
      let guess = null;
      for (let s = 0; s <= L.pegs && !guess; s++) {
        const hint = nextCodeHint(L, guesses, current);
        if (hint.code) guess = hint.code;
        else {
          assert.equal(hint.kind, "known");
          current = current.slice();
          current[hint.spot] = hint.color;
        }
      }
      const answer = answerFor(L, guess, code);
      guesses.push({ guess, ...answer });
      if (answer.exact === L.pegs) break;
    }
    assert.equal(guesses.at(-1).exact, L.pegs);
    worst = Math.max(worst, guesses.length);
  }
  assert.ok(worst <= L.guesses);
  // In the game, a checked guess records no near pegs.
  const cb = PUZZLES.find((p) => p.id === "codebreaker");
  let state = cb.create("twist", "a");
  const wrong = [0, 1, 2, 3].some((c, i) => state.code[i] === c) ? [5, 4, 3, 2] : [0, 1, 2, 3];
  const slots = state.maxGuesses * state.pegs;
  for (const c of wrong) state = cb.tap(state, slots + c).state;
  state = cb.tap(state, slots + state.colors).state;
  assert.equal(state.guesses[0].near, 0);
});

test("Minesweeper Twist (Wraparound): every square has 8 neighbours, and boards solve without guessing", () => {
  assert.deepEqual(around(9, 9, 0, true).sort((a, b) => a - b), [1, 8, 9, 10, 17, 72, 73, 80]);
  assert.equal(around(9, 9, 0).length, 3);
  for (const seed of ["a", "b", "c", "d", "e"]) {
    const board = createMinesweeper("twist", seed);
    assert.equal(board.wrap, true);
    assert.equal(board.mines.filter(Boolean).length, MINESWEEPER_LEVELS.twist.mines);
    assert.deepEqual(board.counts, countMines(board.mines, 9, 9, true));
    assert.ok(solvableWithoutGuessing(board));
    // Following the proved-safe squares clears it.
    let revealed = board.revealed;
    for (let n = 0; n < 81 && !isCleared(revealed, board.mines); n++) {
      const proved = provedSafe({ ...board, revealed });
      assert.ok(proved && !board.mines[proved.cell]);
      revealed = open(revealed, board.counts, board.mines, 9, 9, proved.cell, true);
    }
    assert.ok(isCleared(revealed, board.mines));
  }
});

// ---------- Tents ----------

const tentsGame = PUZZLES.find((puzzle) => puzzle.id === "tents");

/** Does what each Tents hint says, tapping as the words say, and checks each hint is right. */
function followTentsHints(start) {
  let state = start;
  let hints = 0;
  const rules = new Set();
  while (!tentsGame.isWon(state) && hints++ < 400) {
    const hint = tentsGame.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const cell = hint[0];
    const text = tentsGame.hintText(state);
    assert.ok(text.length <= 150, `hint fits a small sideways phone: ${text}`);
    const taps = /tap it twice|tap twice/i.test(text) ? 2 : 1;
    const step = tentsStep(state.trees, state.size, state.rows, state.cols, state.marks);
    if (step && state.marks[cell] === null) {
      rules.add(step.rule);
      assert.equal(state.solution[cell], taps === 1, `the hint is right: ${text}`);
    }
    for (let t = 0; t < taps; t++) state = tentsGame.tap(state, cell).state;
  }
  return { solved: tentsGame.isWon(state), rules };
}

for (const level of LEVELS) {
  test(`Tents ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    const { size } = TENTS_LEVELS[level];
    const seen = new Set();
    for (let i = 0; i < 30; i++) {
      const state = tentsGame.create(level, `t-${i}`);
      assert.equal(state.size, size);
      assert.deepEqual(tentsGame.create(level, `t-${i}`).trees, state.trees, "same seed, same puzzle");
      const answer = state.solution.map((b) => (b ? TN_TENT : null));
      assert.ok(tentsSolved(state.trees, size, state.rows, state.cols, answer), "the answer keeps the rules");
      const logic = solveTents(state.trees, size, state.rows, state.cols, { lookAhead: level === "hard" });
      assert.ok(logic.solved, "solvable by forced steps, so the answer is the only one");
      assert.deepEqual(logic.marks.map((m) => m === TN_TENT), state.solution);
      if (level === "hard") assert.ok(logic.usedLookAhead, "Hard needs the look-ahead step");
      if (level === "medium") assert.ok(["tree", "taken", "room"].some((r) => logic.rules.has(r)), "Medium needs a harder step");
      const { solved, rules } = followTentsHints(state);
      assert.ok(solved, `${level} t-${i}`);
      for (const r of rules) seen.add(r);
    }
    assert.ok(seen.has("touch") && seen.has("full") && seen.has("fill"), `the main steps come up: ${[...seen]}`);
    if (level === "hard") assert.ok(seen.has("ahead"));
  });
}

test("Tents: following hints after mistakes still solves it, and a wrong mark is pointed out first", () => {
  for (let i = 0; i < 20; i++) {
    let state = tentsGame.create("medium", `oops-${i}`);
    const wrongTent = state.trees.findIndex((t, k) => !t && !state.solution[k]);
    const wrongGrass = state.solution.findIndex((b) => b);
    state = tentsGame.tap(state, wrongTent).state;
    assert.deepEqual(tentsGame.hint(state), [wrongTent]);
    assert.match(tentsGame.hintText(state), /doesn't belong/);
    state = tentsGame.tap(tentsGame.tap(state, wrongGrass).state, wrongGrass).state;
    assert.ok(followTentsHints(state).solved);
  }
});

test("Tents: puzzles are made quickly, even Hard", () => {
  const started = Date.now();
  for (let i = 0; i < 10; i++) createTents("hard", `speed-${i}`);
  assert.ok(Date.now() - started < 2000, `10 Hard puzzles in ${Date.now() - started} ms`);
});

test("Tents: tents pair with trees beside them, never touch, and counts must match", () => {
  // 🌳 .  .
  // .  .  🌳
  // .  .  .
  const trees = [true, false, false, false, false, true, false, false, false];
  const marks = trees.map(() => null);
  marks[1] = TN_TENT;
  marks[8] = TN_TENT;
  assert.ok(tentsSolved(trees, 3, [1, 0, 1], [0, 1, 1], marks));
  assert.ok(!tentsSolved(trees, 3, [1, 0, 1], [0, 1, 1], marks.map((m, i) => (i === 8 ? null : m))), "a count is short");
  const touching = trees.map(() => null);
  touching[1] = TN_TENT;
  touching[2] = TN_TENT;
  assert.deepEqual([...touchingTents(3, touching)].sort(), [1, 2]);
  assert.equal(pairedTents(trees, 3, [3, 1]), 1, "two tents can't share the corner tree");
});

test("Tents: tap cycles tent → ✕ → empty; a drag marks grass on empty squares in one undo", () => {
  const start = tentsGame.create("easy", "taps");
  const free = start.trees.findIndex((t) => !t);
  const tree = start.trees.findIndex(Boolean);
  const tent = tentsGame.tap(start, free).state;
  assert.equal(tent.marks[free], TN_TENT);
  const grass = tentsGame.tap(tent, free).state;
  assert.equal(grass.marks[free], TN_GRASS);
  assert.equal(tentsGame.tap(grass, free).state.marks[free], null);
  assert.equal(tentsGame.tap(start, tree).moved, 0, "a tree can't be tapped");
  const value = tentsGame.paintValue(start, free);
  assert.equal(value, TN_GRASS);
  const others = start.trees.flatMap((t, k) => (!t && k !== free ? [k] : [])).slice(0, 3);
  let dragged = tentsGame.paint(start, free, { first: true, value, from: null });
  for (const i of others) dragged = tentsGame.paint(dragged, i, { value, from: null });
  assert.ok([free, ...others].every((i) => dragged.marks[i] === TN_GRASS));
  assert.deepEqual(tentsGame.undo(dragged).marks, start.marks, "one drag, one undo");
  assert.equal(tentsGame.paintValue(tent, free), undefined, "a drag can't start on a tent");
});

// ---------- Kakuro ----------

const kakuroGame = PUZZLES.find((puzzle) => puzzle.id === "kakuro");

/** Does what each Kakuro hint says (select the square, tap the key) and checks each hint is right. */
function followKakuroHints(start) {
  let state = start;
  let hints = 0;
  const rules = new Set();
  const keys = kakuroKeys(start);
  while (!kakuroGame.isWon(state) && hints++ < 200) {
    const hint = kakuroGame.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const text = kakuroGame.hintText(state);
    assert.ok(text.length <= 150, `hint fits a small sideways phone: ${text}`);
    const cell = hint[0];
    const digit = Number(/the (\d) key/.exec(text)[1]);
    assert.equal(digit, state.solution[cell], `the hint is right: ${text}`);
    const step = kkStep(state.clues, state.size, state.values);
    if (step && !state.values[cell]) rules.add(step.rule);
    state = kakuroGame.tap(state, cell).state;
    state = kakuroGame.tap(state, keys.digit(digit)).state;
  }
  return { solved: kakuroGame.isWon(state), rules };
}

for (const level of LEVELS) {
  test(`Kakuro ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    const { size, rules } = KAKURO_LEVELS[level];
    const seen = new Set();
    for (let i = 0; i < 15; i++) {
      const state = kakuroGame.create(level, `k-${i}`);
      assert.equal(state.size, size);
      assert.deepEqual(kakuroGame.create(level, `k-${i}`).clues, state.clues, "same seed, same puzzle");
      assert.ok(kakuroSolved(state.clues, size, state.solution), "the answer keeps the rules");
      const { runs } = kkRuns(state.clues, size);
      assert.ok(runs.every((run) => run.cells.length >= 2), "no run of a single square");
      const logic = solveKakuro(state.clues, size, { rules });
      assert.ok(logic.solved, "solvable by forced steps, so the answer is the only one");
      assert.deepEqual(logic.values, state.solution);
      if (level !== "easy") assert.ok(logic.rules.has("only"), `${level} needs the only-square step`);
      const { solved, rules: used } = followKakuroHints(state);
      assert.ok(solved, `${level} k-${i}`);
      for (const r of used) seen.add(r);
    }
    assert.ok(seen.has("cross"));
  });
}

test("Kakuro: a wrong number is pointed out first, and hints still solve it", () => {
  for (let i = 0; i < 10; i++) {
    let state = kakuroGame.create("medium", `oops-${i}`);
    const keys = kakuroKeys(state);
    const cell = state.clues.findIndex((c) => !c);
    const wrong = state.solution[cell] === 9 ? 8 : state.solution[cell] + 1;
    state = kakuroGame.tap(kakuroGame.tap(state, cell).state, keys.digit(wrong)).state;
    assert.equal(kakuroGame.hint(state)[0], cell);
    assert.match(kakuroGame.hintText(state), /isn't right/);
    assert.ok(followKakuroHints(state).solved);
  }
});

test("Kakuro: puzzles are made quickly, even Hard", () => {
  const started = Date.now();
  for (let i = 0; i < 10; i++) createKakuro("hard", `speed-${i}`);
  assert.ok(Date.now() - started < 4000, `10 Hard puzzles in ${Date.now() - started} ms`);
});

test("Kakuro: totals, repeats, notes and keys", () => {
  assert.deepEqual(kkCombos(2, 4), [0b1010], "4 in two squares is only 1 + 3");
  assert.equal(kkCombos(3, 6).length, 1, "6 in three is only 1 + 2 + 3");
  const state = kakuroGame.create("easy", "keys");
  const keys = kakuroKeys(state);
  const { runs } = kkRuns(state.clues, state.size);
  const [a, b] = runs[0].cells;
  let s = kakuroGame.tap(state, a).state;
  assert.equal(s.selected, a);
  assert.equal(kakuroGame.tap(state, runs[0].clue).moved, 0, "a dark square can't be chosen");
  s = kakuroGame.tap(s, keys.notes).state;
  s = kakuroGame.tap(s, keys.digit(5)).state;
  assert.equal(s.notes[a], 1 << 5, "a note");
  s = kakuroGame.tap(s, keys.notes).state;
  s = kakuroGame.tap(s, b).state;
  s = kakuroGame.tap(s, keys.digit(5)).state;
  assert.equal(s.values[b], 5);
  assert.equal(s.notes[a], 0, "placing a 5 clears the 5 noted in its run");
  s = kakuroGame.tap(kakuroGame.tap(s, a).state, keys.digit(5)).state;
  assert.ok(kkClashes(s.clues, s.size, s.values).has(a) && kkClashes(s.clues, s.size, s.values).has(b), "repeats show");
  s = kakuroGame.tap(s, keys.erase).state;
  assert.equal(s.values[a], 0);
  assert.deepEqual(kakuroGame.undo(s).values, kakuroGame.tap(kakuroGame.tap(s, a).state, keys.digit(5)).state.values);
  // Every key has a place, inside the board.
  for (const wide of [false, true]) {
    const [cols, rows] = kakuroGame.grid(state, { wide });
    for (let i = keys.squares; i < kakuroGame.cellCount(state); i++) {
      const { row, col, span = 1 } = kakuroGame.place(state, i, { wide });
      assert.ok(row >= 1 && row <= Math.ceil(rows) && col >= 1 && col + span - 1 <= Math.ceil(cols), `key ${i} fits (${wide ? "wide" : "upright"})`);
    }
  }
});

// ---------- Math Cages ----------

const cagesGame = PUZZLES.find((puzzle) => puzzle.id === "cages");

/** Does what each Math Cages hint says (choose the square, tap the key) and checks each hint is right. */
function followCagesHints(start) {
  let state = start;
  let hints = 0;
  const rules = new Set();
  const keys = sudokuKeys(start);
  while (!cagesGame.isWon(state) && hints++ < 100) {
    const hint = cagesGame.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const text = cagesGame.hintText(state);
    assert.ok(text.length <= 150, `hint fits a small sideways phone: ${text}`);
    const cell = hint[0];
    const digit = Number(/the (\d) key/.exec(text)[1]);
    assert.equal(digit, state.solution[cell], `the hint is right: ${text}`);
    const step = cgStep(state.cages, state.size, state.marks);
    if (step && !state.marks[cell]) rules.add(step.rule);
    state = cagesGame.tap(state, cell).state;
    state = cagesGame.tap(state, keys.digit(digit)).state;
  }
  return { solved: cagesGame.isWon(state), rules };
}

for (const level of LEVELS) {
  test(`Math Cages ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    const { size, ops, rules, needs } = CAGES_LEVELS[level];
    const seen = new Set();
    for (let i = 0; i < 25; i++) {
      const state = cagesGame.create(level, `c-${i}`);
      assert.equal(state.size, size);
      assert.deepEqual(cagesGame.create(level, `c-${i}`).cages, state.cages, "same seed, same puzzle");
      assert.ok(cagesSolved(state.cages, size, state.solution), "the answer keeps the rules");
      assert.ok(state.cages.every((cage) => cage.op === "" || ops.includes(cage.op)), "only this level's signs");
      assert.ok(state.cages.every((cage) => !["−", "÷"].includes(cage.op) || cage.cells.length === 2), "− and ÷ only on two squares");
      const logic = solveCages(state.cages, size, { rules });
      assert.ok(logic.solved, "solvable by forced steps, so the answer is the only one");
      assert.deepEqual(logic.values, state.solution);
      if (needs) assert.ok(logic.rules.has(needs), `${level} needs the ${needs} step`);
      const { solved, rules: used } = followCagesHints(state);
      assert.ok(solved, `${level} c-${i}`);
      for (const r of used) seen.add(r);
    }
    assert.ok(seen.has("single"));
  });
}

test("Math Cages: targets, repeats, wrong cages and a wrong number pointed out first", () => {
  assert.ok(makesTarget("−", 2, [1, 3]) && makesTarget("−", 2, [3, 1]));
  assert.ok(makesTarget("÷", 3, [2, 6]) && !makesTarget("÷", 3, [6, 3]));
  assert.ok(makesTarget("×", 12, [3, 4, 1]) && makesTarget("+", 7, [3, 4]));
  let state = cagesGame.create("medium", "oops");
  const keys = sudokuKeys(state);
  const cage = state.cages.find((c) => c.cells.length >= 2);
  const cell = 0;
  const wrong = state.solution[cell] === 1 ? 2 : 1;
  state = cagesGame.tap(cagesGame.tap(state, cell).state, keys.digit(wrong)).state;
  assert.equal(cagesGame.hint(state)[0], cell);
  assert.match(cagesGame.hintText(state), /isn't right/);
  assert.ok(followCagesHints(state).solved);
  const twice = state.solution.map(() => 0);
  twice[0] = twice[1] = 3;
  assert.deepEqual([...cgClashes(5, twice)].sort(), [0, 1]);
  const off = state.solution.slice();
  off[cage.cells[0]] = off[cage.cells[0]] === 1 ? 2 : 1;
  if (!makesTarget(cage.op, cage.target, cage.cells.map((i) => off[i]))) assert.ok(wrongCages(state.cages, off).has(state.cages.indexOf(cage)));
});

test("Math Cages: puzzles are made quickly, even Hard", () => {
  const started = Date.now();
  for (let i = 0; i < 10; i++) createCages("hard", `speed-${i}`);
  assert.ok(Date.now() - started < 2000, `10 Hard puzzles in ${Date.now() - started} ms`);
});

// ---------- Loop ----------

const loopGame = PUZZLES.find((puzzle) => puzzle.id === "loop");

/** Does what each Loop hint says, tapping as the words say, and checks each hint is right. */
function followLoopHints(start) {
  let state = start;
  let hints = 0;
  const rules = new Set();
  while (!loopGame.isWon(state) && hints++ < 400) {
    const hint = loopGame.hint(state);
    assert.notEqual(hint, null, "there's always a hint until the puzzle is solved");
    const edge = hint[0];
    const text = loopGame.hintText(state);
    assert.ok(text.length <= 150, `hint fits a small sideways phone: ${text}`);
    const taps = /tap it twice|tap twice/i.test(text) ? 2 : 1;
    const step = loopStep(state.clues, state.size, state.marks, { visits: state.visits });
    if (step && state.marks[edge] === null) {
      rules.add(step.rule);
      assert.equal(state.solution[edge], taps === 1, `the hint is right: ${text}`);
    }
    for (let t = 0; t < taps; t++) state = loopGame.tap(state, edge).state;
  }
  return { solved: loopGame.isWon(state), rules };
}

for (const level of LEVELS) {
  test(`Loop ${level}: seeded, one answer by logic alone, and following hints solves it`, () => {
    const { size, ahead } = LOOP_LEVELS[level];
    const seen = new Set();
    for (let i = 0; i < (level === "hard" ? 10 : 25); i++) {
      const state = loopGame.create(level, `lp-${i}`);
      assert.equal(state.size, size);
      assert.deepEqual(loopGame.create(level, `lp-${i}`).clues, state.clues, "same seed, same puzzle");
      const answer = state.solution.map((b) => (b ? LP_LINE : null));
      assert.ok(loopSolved(state.clues, size, answer), "the answer is one loop matching every number");
      const logic = solveLoop(state.clues, size, { lookAhead: ahead });
      assert.ok(logic.solved, "solvable by forced steps, so the answer is the only one");
      assert.deepEqual(logic.marks.map((m) => m === LP_LINE), state.solution);
      if (ahead) assert.ok(logic.usedLookAhead, "Hard needs the look-ahead step");
      const { solved, rules } = followLoopHints(state);
      assert.ok(solved, `${level} lp-${i}`);
      for (const r of rules) seen.add(r);
    }
    assert.ok(seen.has("full") && seen.has("busy") && seen.has("carry"), `the main steps come up: ${[...seen]}`);
    if (ahead) assert.ok(seen.has("ahead"));
  });
}

test("Loop: following hints after mistakes still solves it, and a wrong mark is pointed out first", () => {
  for (let i = 0; i < 15; i++) {
    let state = loopGame.create("medium", `oops-${i}`);
    const wrongLine = state.solution.findIndex((b) => !b);
    const wrongCross = state.solution.findIndex((b) => b);
    state = loopGame.tap(state, wrongLine).state;
    assert.deepEqual(loopGame.hint(state)[0], wrongLine);
    assert.match(loopGame.hintText(state), /isn't part of the loop/);
    state = loopGame.tap(loopGame.tap(state, wrongCross).state, wrongCross).state;
    assert.ok(followLoopHints(state).solved);
  }
});

test("Loop: puzzles are made quickly, even Hard", () => {
  const started = Date.now();
  for (let i = 0; i < 10; i++) createLoop("hard", `speed-${i}`);
  assert.ok(Date.now() - started < 4000, `10 Hard puzzles in ${Date.now() - started} ms`);
});

test("Loop: one loop only, no branches, numbers count their sides; squares don't take taps", () => {
  // A 2×2 board: the loop around the whole board.
  const { edgeCount, squareEdges, across, down } = loopGeometry(2);
  const marks = new Array(edgeCount).fill(null);
  for (const e of [across(0, 0), across(0, 1), across(2, 0), across(2, 1), down(0, 0), down(1, 0), down(0, 2), down(1, 2)]) marks[e] = LP_LINE;
  assert.ok(loopSolved([2, 2, 2, 2], 2, marks));
  assert.ok(!loopSolved([2, 2, 2, 1], 2, marks), "a number must match");
  assert.deepEqual(squareEdges[0], [across(0, 0), down(0, 1), across(1, 0), down(0, 0)]);
  const branch = marks.slice();
  branch[across(1, 0)] = LP_LINE; // a third line at the left middle dot
  assert.ok(!loopSolved([null, null, null, null], 2, branch));
  assert.ok(loopBroken([null, null, null, null], 2, branch).edges.has(across(1, 0)));
  const state = loopGame.create("easy", "taps");
  const line = loopGame.tap(state, 0).state;
  assert.equal(line.marks[0], LP_LINE);
  assert.equal(loopGame.tap(line, 0).state.marks[0], LP_CROSS);
  assert.equal(loopGame.tap(state, state.marks.length).moved, 0, "a square can't be tapped");
  let drag = loopGame.paint(state, 0, { first: true, value: loopGame.paintValue(state, 0) });
  drag = loopGame.paint(drag, 1, { value: loopGame.paintValue(state, 0) });
  assert.ok(drag.marks[0] === LP_LINE && drag.marks[1] === LP_LINE, "a drag draws lines");
  assert.deepEqual(loopGame.undo(drag).marks, state.marks, "one drag, one undo");
});

// ---------- Twists for the classics ----------

test("Tents Twist (Big trees): big trees have two tents on opposite sides, one answer by logic, and hints solve it", () => {
  let pairHints = 0;
  for (let i = 0; i < 12; i++) {
    const state = tentsGame.create("twist", `tw-${i}`);
    const { size, trees, rows, cols, solution } = state;
    assert.equal(size, TENTS_LEVELS.twist.size);
    const big = trees.flatMap((t, k) => (t === 2 ? [k] : []));
    assert.equal(big.length, TENTS_LEVELS.twist.twins);
    const tents = solution.filter(Boolean).length;
    assert.equal(tents, TENTS_LEVELS.twist.tents);
    assert.equal(tentsGame.counter(state)[1], `0/${tents}`, "the counter counts two tents per big tree");
    for (const t of big) {
      const opposite = [[t - size, t + size], [t - 1, t + 1]].some(([a, b]) => solution[a] && solution[b] && (a === t - size || Math.floor(a / size) === Math.floor(t / size)));
      assert.ok(opposite, "a big tree has a tent on two opposite sides");
    }
    const answer = solution.map((b) => (b ? TN_TENT : null));
    assert.ok(tentsSolved(trees, size, rows, cols, answer));
    const logic = solveTents(trees, size, rows, cols);
    assert.ok(logic.solved);
    assert.deepEqual(logic.marks.map((m) => m === TN_TENT), solution);
    assert.ok(logic.rules.has("pair") || logic.rules.has("ahead"), "the big trees take some thought");
    const { solved, rules } = followTentsHints(state);
    assert.ok(solved, `twist tw-${i}`);
    if (rules.has("pair")) pairHints++;
  }
  assert.ok(pairHints > 0, "hints use the big trees' opposite sides");
  // A big tree with only one tent isn't done, and two tents for one ordinary tree don't count.
  const trees = [false, 2, false, false, false, false, false, false, false];
  const marks = [TN_TENT, null, TN_TENT, null, null, null, null, null, null];
  assert.equal(tentsSolved(trees, 3, [2, 0, 0], [1, 0, 1], marks), true);
  assert.equal(tentsSolved([false, true, false, ...trees.slice(3)], 3, [2, 0, 0], [1, 0, 1], marks), false);
});

test("Kakuro Twist (Hidden totals): a few totals are hidden, it's still one answer by logic, and hints solve it", () => {
  for (let i = 0; i < 10; i++) {
    const state = kakuroGame.create("twist", `tw-${i}`);
    const { size, clues, solution } = state;
    const { runs } = kkRuns(clues, size);
    const hidden = runs.filter((run) => run.sum === 0);
    assert.ok(hidden.length >= 3 && hidden.length <= 5, `${hidden.length} hidden totals`);
    assert.ok(kakuroSolved(clues, size, solution));
    assert.ok(solveKakuro(clues, size, { rules: KAKURO_LEVELS.twist.rules }).solved, "one answer by logic");
    // With the hidden totals, any sum is allowed but repeats aren't.
    const run = hidden[0];
    const values = solution.slice();
    assert.equal(kakuroGame.wrongTotals({ ...state, values }).across.has(run.clue) || kakuroGame.wrongTotals({ ...state, values }).down.has(run.clue), false);
    values[run.cells[0]] = values[run.cells[1]];
    assert.ok(kkClashes(clues, size, values).has(run.cells[0]));
    assert.ok(followKakuroHints(state).solved, `twist tw-${i}`);
  }
  assert.deepEqual(kkCombos(2, 0).length, 36, "a hidden total of two squares: any two different numbers");
});

test("Math Cages Twist (Hidden signs): cages show no sign, any sign that makes the target counts, and hints solve it", () => {
  for (let i = 0; i < 12; i++) {
    const state = cagesGame.create("twist", `tw-${i}`);
    const { size, cages, solution } = state;
    assert.equal(size, CAGES_LEVELS.twist.size);
    assert.ok(cages.every((cage) => (cage.cells.length === 1 ? cage.op === "" : cage.op === "?")));
    assert.ok(cagesSolved(cages, size, solution));
    const logic = solveCages(cages, size, { rules: CAGES_LEVELS.twist.rules });
    assert.ok(logic.solved);
    assert.deepEqual(logic.values, solution);
    assert.ok(followCagesHints(state).solved, `twist tw-${i}`);
  }
  assert.ok(makesTarget("?", 2, [4, 2]), "4 ÷ 2 or 4 − 2");
  assert.ok(makesTarget("?", 8, [4, 2]), "4 × 2");
  assert.ok(makesTarget("?", 6, [4, 2]), "4 + 2");
  assert.ok(!makesTarget("?", 5, [4, 2]));
  assert.ok(makesTarget("?", 24, [4, 2, 3]) && makesTarget("?", 9, [4, 2, 3]));
  assert.ok(!makesTarget("?", 1, [4, 2, 3]), "three squares only add or multiply");
});

test("Loop Twist (Checkpoints): the loop passes every ringed dot, the rings are needed, and hints solve it", () => {
  const seen = new Set();
  for (let i = 0; i < 10; i++) {
    const state = loopGame.create("twist", `tw-${i}`);
    const { size, clues, solution, visits } = state;
    assert.equal(size, LOOP_LEVELS.twist.size);
    assert.equal(visits.length, LOOP_LEVELS.twist.visits);
    const { dotEdges } = loopGeometry(size);
    const answer = solution.map((b) => (b ? LP_LINE : null));
    for (const d of visits) assert.equal(dotEdges[d].filter((e) => solution[e]).length, 2, "the loop passes each ringed dot");
    assert.ok(loopSolved(clues, size, answer, visits));
    const logic = solveLoop(clues, size, { visits });
    assert.ok(logic.solved);
    assert.deepEqual(logic.marks.map((m) => m === LP_LINE), solution);
    assert.equal(solveLoop(clues, size).solved, false, "without the rings, the numbers alone aren't enough");
    const { solved, rules } = followLoopHints(state);
    assert.ok(solved, `twist tw-${i}`);
    for (const r of rules) seen.add(r);
  }
  assert.ok(seen.has("visit"), "a hint uses a ringed dot");
  // A loop that misses a ringed dot doesn't count.
  const state = loopGame.create("twist", "tw-0");
  const { dotEdges } = loopGeometry(state.size);
  const off = dotEdges.findIndex((edges) => edges.every((e) => !state.solution[e]));
  const answer = state.solution.map((b) => (b ? LP_LINE : null));
  assert.equal(loopSolved(state.clues, state.size, answer, [...state.visits, off]), false);
});

test("Twists for the classics are made quickly", () => {
  for (const make of [createTents, createKakuro, createCages, createLoop]) {
    const started = Date.now();
    for (let i = 0; i < 10; i++) make("twist", `speed-${i}`);
    assert.ok(Date.now() - started < 4000, `${make.name}: 10 twists in ${Date.now() - started} ms`);
  }
});

test("doneGroups: full rows, boxes, cages and runs with no mistakes count as done", () => {
  for (const id of ["sudoku", "cages", "kakuro"]) {
    const puzzle = PUZZLES.find((p) => p.id === id);
    const state = puzzle.create("easy", "done-groups");
    const field = id === "kakuro" ? "values" : "marks";
    const before = puzzle.doneGroups(state).length;
    const solved = { ...state, [field]: state.solution };
    const all = puzzle.doneGroups(solved);
    assert.ok(all.length > before, `${id}: the solved board has more done groups`);
    assert.ok(all.every((cells) => cells.every((i) => solved[field][i])), `${id}: every done group is full`);
    // One wrong number takes its groups off the list.
    const cell = all[0][0];
    const wrong = { ...solved, [field]: solved[field].map((v, i) => (i === cell ? (v === 9 ? 1 : v + 1) : v)) };
    assert.ok(puzzle.doneGroups(wrong).length < all.length, `${id}: a wrong number undoes its groups`);
  }
});
