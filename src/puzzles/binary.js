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
  // Twist: Signs. Some neighbours have a sign between them: = means the same number, × means
  // different. Fewer numbers are given, so the signs carry the logic.
  twist: { size: 8, keep: 0, signs: true },
};

/**
 * A sign between two neighbouring squares, as { a, b, same }: b is a's right-hand (a + 1) or
 * lower (a + size) neighbour, and `same` is true for = and false for ×.
 */
const signOk = (board, { a, b, same }) => board[a] === null || board[b] === null || (board[a] === board[b]) === same;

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

/** Squares that break a rule: three the same in a line, too many of one number in a line, or a sign not kept. */
export function brokenSquares(board, size, signs = []) {
  const bad = new Set();
  for (const sign of signs) {
    if (!signOk(board, sign)) {
      bad.add(sign.a);
      bad.add(sign.b);
    }
  }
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
export const isSolved = (board, size, signs = []) => isFull(board) && brokenSquares(board, size, signs).size === 0;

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
 * The sign step (Twist): a sign with a number on one side and an empty square on the other, so
 * the empty one is the same number (=) or the other one (×).
 */
function signStep(board, signs) {
  for (const sign of signs) {
    const { a, b, same } = sign;
    if ((board[a] === null) === (board[b] === null)) continue;
    const [cell, known] = board[a] === null ? [a, b] : [b, a];
    return { cell, value: same ? board[known] : other(board[known]), rule: "sign", sign, proof: [known] };
  }
  return null;
}

/** The signs with both squares in `line`, as pairs of positions along it: [k, k + 1, same]. */
function signsIn(line, signs) {
  const at = new Map(line.cells.map((cell, k) => [cell, k]));
  return signs.filter(({ a, b }) => at.has(a) && at.has(b)).map(({ a, b, same }) => [at.get(a), at.get(b), same]);
}
const keepsSigns = (full, pairs) => pairs.every(([j, k, same]) => (full[j] === full[k]) === same);

/**
 * The look-ahead step: in some line, one number in an empty square would leave no way to
 * finish the line (keeping its signs, on the Twist), so the square must be the other number.
 * `why` says what goes wrong: too many of one number, three in a row, or a sign broken.
 */
function lookAheadStep(board, size, signs = []) {
  const all = validLines(size);
  for (const line of linesOf(size)) {
    const { cells } = line;
    const known = cells.map((i) => board[i]);
    if (!known.includes(null)) continue;
    const pairs = signsIn(line, signs);
    const fits = all.filter((full) => full.every((v, k) => known[k] === null || known[k] === v) && keepsSigns(full, pairs));
    if (!fits.length) continue;
    for (let k = 0; k < size; k++) {
      if (known[k] !== null) continue;
      const v = fits[0][k];
      if (!fits.every((full) => full[k] === v)) continue;
      // Putting the other number here can't work. Say why: too many of it, or three in a row.
      const tried = known.slice();
      tried[k] = other(v);
      const count = tried.filter((x) => x === other(v)).length;
      const withoutSigns = all.some((full) => full.every((x, j) => tried[j] === null || tried[j] === x));
      const why = count > size / 2 ? "count" : withoutSigns ? "signs" : "three";
      return { cell: cells[k], value: v, rule: "ahead", line, proof: cells.filter((i) => i !== cells[k]), why };
    }
  }
  return null;
}

/** The next forced step on `board` (a list of 0, 1 or null), or null if there is none. */
export function nextStep(board, size, { lookAhead = true, signs = [] } = {}) {
  return signStep(board, signs) ?? simpleStep(board, size) ?? (lookAhead ? lookAheadStep(board, size, signs) : null);
}

/**
 * Solves by forced steps only. Returns { board, solved, usedLookAhead }. When `solved` is true
 * the puzzle has exactly one answer.
 */
export function solveByLogic(givens, size, { lookAhead = true, signs = [] } = {}) {
  const board = givens.slice();
  let usedLookAhead = false;
  let signSteps = 0;
  for (;;) {
    const step = nextStep(board, size, { lookAhead, signs });
    if (!step) break;
    if (step.rule === "ahead") usedLookAhead = true;
    if (step.rule === "sign" || step.why === "signs") signSteps++;
    board[step.cell] = step.value;
  }
  return { board, solved: isSolved(board, size, signs), usedLookAhead, signSteps };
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

/** Every pair of neighbours in the solution, with the sign it would get. */
const allSigns = (solution, size) => solution.flatMap((v, a) => [
  ...(a % size < size - 1 ? [{ a, b: a + 1, same: v === solution[a + 1] }] : []),
  ...(a + size < solution.length ? [{ a, b: a + size, same: v === solution[a + size] }] : []),
]);

/**
 * The Twist: starts from a handful of numbers and a sign on every third pair of neighbours,
 * then takes numbers and signs away, in a random order, while the puzzle stays solvable by
 * logic. Numbers go first when either could, so the signs carry the puzzle.
 */
function carveSigns(solution, size, random) {
  const givens = solution.slice();
  let signs = shuffle(allSigns(solution, size), random).slice(0, Math.round(size * size / 3));
  const solvable = () => solveByLogic(givens, size, { signs, lookAhead: false }).solved;
  if (!solvable()) signs = allSigns(solution, size);
  for (const i of shuffle(solution.map((_, k) => k), random)) {
    givens[i] = null;
    if (!solvable()) givens[i] = solution[i];
  }
  for (const sign of shuffle(signs.slice(), random)) {
    const kept = signs;
    signs = signs.filter((s) => s !== sign);
    if (!solvable()) signs = kept;
  }
  // In reading order, so a hint names the first sign it can.
  signs.sort((x, y) => x.a - y.a || x.b - y.b);
  return { givens, signs };
}

/**
 * A new puzzle, the same every time for the same level and seed: { size, givens, solution }
 * (and `signs` on the Twist). Easy and Medium need only the simple steps; Hard needs the
 * look-ahead step too.
 */
export function createBinary(level, seed) {
  const { size, keep, signs } = BINARY_LEVELS[level];
  if (signs) {
    const random = seededRandom(`binary-${level}-${seed}`);
    let best = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const solution = randomSolution(size, random);
      best = { size, solution, ...carveSigns(solution, size, random) };
      if (solveByLogic(best.givens, size, { signs: best.signs }).signSteps >= size) break;
    }
    return best;
  }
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
export function nextBinaryHint({ size, marks, solution, signs = [] }) {
  const wrong = marks.findIndex((v, i) => v !== null && v !== solution[i]);
  if (wrong !== -1) return { cell: wrong, value: solution[wrong], wrong: true, proof: [] };
  return nextStep(marks, size, { signs });
}
