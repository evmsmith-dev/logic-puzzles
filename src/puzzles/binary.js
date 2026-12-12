// Binary Grid: fill every square with 0 or 1 so that no row or column has three of the same
// number side by side, and every row and column has as many 0s as 1s.
//
// A board is a flat array, row by row: 0, 1, or null for an empty square. Puzzles are made from
// a seed by filling a random valid grid, then taking numbers away while the hint solver can
// still finish it. The solver only makes moves that are forced, so a puzzle it finishes has
// exactly one answer, and following the hints always solves it.
import { seededRandom, shuffle } from "../lib/random.js";

export const BINARY_LEVELS = {
  easy: { size: 6, keep: 13 }, // keeps a few extra numbers, so first games are gentle
  medium: { size: 8, keep: 0 },
  hard: { size: 10, keep: 0 }, // needs the look-ahead step at least once
};

/** The squares of row or column `n`, in order. */
export function lineCells(size, kind, n) {
  return Array.from({ length: size }, (_, k) => (kind === "row" ? n * size + k : k * size + n));
}

const LINES = new Map();
/** Every row and column of a board, as { kind, n, cells }. */
function linesOf(size) {
  if (!LINES.has(size)) {
    const lines = [];
    for (const kind of ["row", "column"]) for (let n = 0; n < size; n++) lines.push({ kind, n, cells: lineCells(size, kind, n) });
    LINES.set(size, lines);
  }
  return LINES.get(size);
}

const VALID = new Map();
/** Every finished line of length `size` that keeps the rules, as arrays of 0s and 1s. */
function validLines(size) {
  if (!VALID.has(size)) {
    const lines = [];
    const line = [];
    const build = (zeros, ones) => {
      if (line.length === size) {
        lines.push(line.slice());
        return;
      }
      for (const v of [0, 1]) {
        if ((v === 0 ? zeros : ones) === size / 2) continue;
        const k = line.length;
        if (k >= 2 && line[k - 1] === v && line[k - 2] === v) continue;
        line.push(v);
        build(zeros + (v === 0), ones + (v === 1));
        line.pop();
      }
    };
    build(0, 0);
    VALID.set(size, lines);
  }
  return VALID.get(size);
}

/** Squares that break a rule: three the same in a line, or too many of one number in a line. */
export function brokenSquares(board, size) {
  const bad = new Set();
  for (const { cells } of linesOf(size)) {
    for (let k = 0; k + 2 < size; k++) {
      const [a, b, c] = [cells[k], cells[k + 1], cells[k + 2]];
      if (board[a] !== null && board[a] === board[b] && board[b] === board[c]) [a, b, c].forEach((i) => bad.add(i));
    }
    for (const v of [0, 1]) {
      const these = cells.filter((i) => board[i] === v);
      if (these.length > size / 2) these.forEach((i) => bad.add(i));
    }
  }
  return bad;
}

export const isFull = (board) => board.every((v) => v !== null);
export const isSolved = (board, size) => isFull(board) && brokenSquares(board, size).size === 0;

/** A random finished grid that keeps both rules. */
function randomSolution(size, random) {
  const board = new Array(size * size).fill(null);
  const fits = (i, v) => {
    const row = Math.floor(i / size);
    const col = i % size;
    if (col >= 2 && board[i - 1] === v && board[i - 2] === v) return false;
    if (row >= 2 && board[i - size] === v && board[i - 2 * size] === v) return false;
    let inRow = 0;
    let inCol = 0;
    for (let k = 0; k < size; k++) {
      if (board[row * size + k] === v) inRow++;
      if (board[k * size + col] === v) inCol++;
    }
    return inRow < size / 2 && inCol < size / 2;
  };
  const fill = (i) => {
    if (i === board.length) return true;
    for (const v of random() < 0.5 ? [0, 1] : [1, 0]) {
      if (!fits(i, v)) continue;
      board[i] = v;
      if (fill(i + 1)) return true;
    }
    board[i] = null;
    return false;
  };
  fill(0);
  return board;
}

// ---------- Steps a player can take ----------

const other = (v) => 1 - v;

/**
 * The simple steps, easiest first, as { cell, value, rule, line, proof }:
 *   pair:  two the same side by side, so the squares at each end are the other number;
 *   gap:   the same number on both sides of an empty square, so it's the other number;
 *   count: a line already has half of one number, so the rest are the other.
 */
function simpleStep(board, size) {
  const lines = linesOf(size);
  for (const line of lines) {
    const { cells } = line;
    for (let k = 0; k + 1 < size; k++) {
      const v = board[cells[k]];
      if (v === null || board[cells[k + 1]] !== v) continue;
      for (const end of [k - 1, k + 2]) {
        if (end >= 0 && end < size && board[cells[end]] === null) {
          return { cell: cells[end], value: other(v), rule: "pair", line, proof: [cells[k], cells[k + 1]] };
        }
      }
    }
  }
  for (const line of lines) {
    const { cells } = line;
    for (let k = 0; k + 2 < size; k++) {
      const v = board[cells[k]];
      if (v !== null && board[cells[k + 1]] === null && board[cells[k + 2]] === v) {
        return { cell: cells[k + 1], value: other(v), rule: "gap", line, proof: [cells[k], cells[k + 2]] };
      }
    }
  }
  for (const line of lines) {
    const { cells } = line;
    const empty = cells.filter((i) => board[i] === null);
    if (!empty.length) continue;
    for (const v of [0, 1]) {
      const these = cells.filter((i) => board[i] === v);
      if (these.length === size / 2) return { cell: empty[0], value: other(v), rule: "count", line, proof: these };
    }
  }
  return null;
}

/**
 * The look-ahead step: in some line, one number in an empty square would leave no way to
 * finish the line, so the square must be the other number. `why` says what goes wrong.
 */
function lookAheadStep(board, size) {
  const all = validLines(size);
  for (const line of linesOf(size)) {
    const { cells } = line;
    const known = cells.map((i) => board[i]);
    if (!known.includes(null)) continue;
    const fits = all.filter((full) => full.every((v, k) => known[k] === null || known[k] === v));
    if (!fits.length) continue;
    for (let k = 0; k < size; k++) {
      if (known[k] !== null) continue;
      const v = fits[0][k];
      if (!fits.every((full) => full[k] === v)) continue;
      // Putting the other number here can't work. Say why: too many of it, or three in a row.
      const tried = known.slice();
      tried[k] = other(v);
      const count = tried.filter((x) => x === other(v)).length;
      const why = count > size / 2 ? "count" : "three";
      return { cell: cells[k], value: v, rule: "ahead", line, proof: cells.filter((i) => i !== cells[k]), why };
    }
  }
  return null;
}

/** The next forced step on `board` (a list of 0, 1 or null), or null if there is none. */
export function nextStep(board, size, { lookAhead = true } = {}) {
  return simpleStep(board, size) ?? (lookAhead ? lookAheadStep(board, size) : null);
}

/**
 * Solves by forced steps only. Returns { board, solved, usedLookAhead }. When `solved` is true
 * the puzzle has exactly one answer.
 */
export function solveByLogic(givens, size, { lookAhead = true } = {}) {
  const board = givens.slice();
  let usedLookAhead = false;
  for (;;) {
    const step = nextStep(board, size, { lookAhead });
    if (!step) break;
    if (step.rule === "ahead") usedLookAhead = true;
    board[step.cell] = step.value;
  }
  return { board, solved: isSolved(board, size), usedLookAhead };
}

/** Takes numbers away, in a random order, while the puzzle stays solvable by logic. */
function carve(solution, size, random, lookAhead, keep) {
  const givens = solution.slice();
  let left = givens.length;
  for (const i of shuffle(solution.map((_, k) => k), random)) {
    if (left <= keep) break;
    givens[i] = null;
    left--;
    if (!solveByLogic(givens, size, { lookAhead }).solved) {
      givens[i] = solution[i];
      left++;
    }
  }
  return givens;
}

/**
 * A new puzzle, the same every time for the same level and seed: { size, givens, solution }.
 * Easy and Medium need only the simple steps; Hard needs the look-ahead step too.
 */
export function createBinary(level, seed) {
  const { size, keep } = BINARY_LEVELS[level];
  const random = seededRandom(`binary-${level}-${seed}`);
  const hard = level === "hard";
  let best = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const solution = randomSolution(size, random);
    const givens = carve(solution, size, random, hard, keep);
    best = { size, givens, solution };
    if (!hard || solveByLogic(givens, size).usedLookAhead) break;
  }
  return best;
}

/**
 * The next hint for a game in progress: a wrong number first ({ cell, wrong: true }), then the
 * next forced step on the player's board (see nextStep).
 */
export function nextBinaryHint({ size, marks, solution }) {
  const wrong = marks.findIndex((v, i) => v !== null && v !== solution[i]);
  if (wrong !== -1) return { cell: wrong, value: solution[wrong], wrong: true, proof: [] };
  return nextStep(marks, size);
}
