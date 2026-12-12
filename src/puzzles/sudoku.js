// Sudoku: fill the grid so every row, column and box has each number once.
//
// A board is a flat array, row by row: 1..n for a number, 0 for an empty square. Easy is 6×6
// with 2×3 boxes; Medium and Hard are 9×9 with 3×3 boxes. Puzzles are made from a seed by
// filling a random valid grid, then taking numbers away while the hint solver can still finish
// it. The solver only makes moves that are forced, so a puzzle it finishes has exactly one
// answer, and following the hints always solves it.
//
// Every step ends with a number to place, so a hint can always be followed with a tap. On Hard
// a step can first rule numbers out (pointing, or a pair), and the hint says how.
import { seededRandom, shuffle } from "../lib/random.js";

export const SUDOKU_LEVELS = {
  easy: { size: 6, boxRows: 2, boxCols: 3, keep: 14, advanced: false },
  medium: { size: 9, boxRows: 3, boxCols: 3, keep: 30, advanced: false },
  hard: { size: 9, boxRows: 3, boxCols: 3, keep: 0, advanced: true }, // needs pointing or a pair at least once
  // Twist: Diagonals. Both long diagonals must also hold every number once. Singles only, like
  // Medium; the diagonals do the extra work, so fewer numbers are given.
  twist: { size: 9, boxRows: 3, boxCols: 3, keep: 24, advanced: false, diagonal: true },
};

const SHAPES = new Map();
/**
 * The board's shape: its units (rows, columns, boxes, each { kind, n, cells }) and, for every
 * square, the units it belongs to and the squares it can see.
 */
export function shapeOf(size, boxRows, boxCols, diagonal = false) {
  const key = `${size}:${boxRows}x${boxCols}${diagonal ? ":x" : ""}`;
  if (SHAPES.has(key)) return SHAPES.get(key);
  const units = [];
  for (let n = 0; n < size; n++) units.push({ kind: "row", n, cells: Array.from({ length: size }, (_, k) => n * size + k) });
  for (let n = 0; n < size; n++) units.push({ kind: "column", n, cells: Array.from({ length: size }, (_, k) => k * size + n) });
  const across = size / boxCols;
  for (let n = 0; n < size; n++) {
    const top = Math.floor(n / across) * boxRows;
    const left = (n % across) * boxCols;
    const cells = [];
    for (let r = 0; r < boxRows; r++) for (let c = 0; c < boxCols; c++) cells.push((top + r) * size + left + c);
    units.push({ kind: "box", n, cells });
  }
  if (diagonal) {
    // n 0 runs from the top left to the bottom right (↘), n 1 from the top right (↙).
    units.push({ kind: "diagonal", n: 0, cells: Array.from({ length: size }, (_, k) => k * size + k) });
    units.push({ kind: "diagonal", n: 1, cells: Array.from({ length: size }, (_, k) => k * size + size - 1 - k) });
  }
  const unitsOf = Array.from({ length: size * size }, () => []);
  for (const unit of units) for (const cell of unit.cells) unitsOf[cell].push(unit);
  const peers = unitsOf.map((list, cell) => [...new Set(list.flatMap((u) => u.cells))].filter((p) => p !== cell));
  // Boxes first when looking for a number with one place left: they're the easiest to see.
  const order = [...units.filter((u) => u.kind === "box"), ...units.filter((u) => u.kind !== "box")];
  const shape = { size, boxRows, boxCols, diagonal, units, unitsOf, peers, order };
  SHAPES.set(key, shape);
  return shape;
}

const rowOf = (shape, cell) => Math.floor(cell / shape.size);
const colOf = (shape, cell) => cell % shape.size;

/** Squares whose number is repeated in a row, column or box. */
export function clashingSquares(board, shape) {
  const bad = new Set();
  for (const { cells } of shape.units) {
    const seen = new Map();
    for (const cell of cells) {
      const v = board[cell];
      if (!v) continue;
      if (seen.has(v)) {
        bad.add(cell);
        bad.add(seen.get(v));
      } else seen.set(v, cell);
    }
  }
  return bad;
}

export const isSolved = (board, shape) => board.every((v) => v > 0) && clashingSquares(board, shape).size === 0;

/** A random finished grid. */
function randomSolution(shape, random) {
  const { size, peers } = shape;
  const board = new Array(size * size).fill(0);
  const digits = Array.from({ length: size }, (_, k) => k + 1);
  const fill = (i) => {
    if (i === board.length) return true;
    for (const v of shuffle(digits.slice(), random)) {
      if (peers[i].some((p) => board[p] === v)) continue;
      board[i] = v;
      if (fill(i + 1)) return true;
    }
    board[i] = 0;
    return false;
  };
  fill(0);
  return board;
}

/** The numbers each empty square could still be, from the numbers it can see. */
function candidatesOf(board, shape) {
  const { size, peers } = shape;
  return board.map((v, cell) => {
    if (v) return null;
    const options = new Set(Array.from({ length: size }, (_, k) => k + 1));
    for (const p of peers[cell]) options.delete(board[p]);
    return options;
  });
}

// ---------- Steps ----------

/**
 * A number that is forced with the candidates as they stand:
 *   hidden: in some unit, the number has only one square it can go in (boxes first: easiest to see);
 *   naked:  a square can only be one number.
 */
function single(board, shape, cands) {
  for (const unit of shape.order) {
    for (let v = 1; v <= shape.size; v++) {
      // A number already in the unit is no square's candidate, so it never shows up here.
      let spot = -1;
      let count = 0;
      for (const c of unit.cells) {
        if (cands[c]?.has(v)) {
          spot = c;
          if (++count > 1) break;
        }
      }
      if (count === 1) return { cell: spot, digit: v, rule: "hidden", unit };
    }
  }
  for (let cell = 0; cell < board.length; cell++) {
    if (cands[cell]?.size === 1) return { cell, digit: [...cands[cell]][0], rule: "naked" };
  }
  return null;
}

/**
 * A step that rules numbers out without placing one, as { rule, digits, from, why, unit, proof }:
 *   pointing: in a box, a number's spots all lie in one row or column, so it can't be anywhere
 *             else in that row or column (and the same the other way round: claiming);
 *   pair:     two squares in a unit can only be the same two numbers, so no other square in
 *             the unit can be either of them.
 * Only steps that actually remove something are returned.
 */
function* eliminations(board, shape, cands) {
  const { units, size } = shape;
  const boxes = units.filter((u) => u.kind === "box");
  const lines = units.filter((u) => u.kind !== "box");
  for (const box of boxes) {
    for (let v = 1; v <= size; v++) {
      const spots = box.cells.filter((c) => cands[c]?.has(v));
      if (spots.length < 2) continue;
      for (const line of lines) {
        if (!spots.every((c) => line.cells.includes(c))) continue;
        const from = line.cells.filter((c) => !box.cells.includes(c) && cands[c]?.has(v));
        if (from.length) yield { rule: "pointing", digits: [v], from, unit: box, line, proof: spots };
      }
    }
  }
  for (const line of lines) {
    for (let v = 1; v <= size; v++) {
      const spots = line.cells.filter((c) => cands[c]?.has(v));
      if (spots.length < 2) continue;
      for (const box of boxes) {
        if (!spots.every((c) => box.cells.includes(c))) continue;
        const from = box.cells.filter((c) => !line.cells.includes(c) && cands[c]?.has(v));
        if (from.length) yield { rule: "claiming", digits: [v], from, unit: line, line: box, proof: spots };
      }
    }
  }
  for (const unit of units) {
    const twos = unit.cells.filter((c) => cands[c]?.size === 2);
    for (let a = 0; a < twos.length; a++) {
      for (let b = a + 1; b < twos.length; b++) {
        const [x, y] = [cands[twos[a]], cands[twos[b]]];
        if (![...x].every((v) => y.has(v))) continue;
        const digits = [...x].sort((m, n) => m - n);
        const from = unit.cells.filter((c) => c !== twos[a] && c !== twos[b] && digits.some((v) => cands[c]?.has(v)));
        if (from.length) yield { rule: "pair", digits, from, unit, proof: [twos[a], twos[b]] };
      }
    }
  }
}

/** The candidates with one ruling-out step applied. */
function ruledOut(cands, step) {
  const next = cands.map((c) => (c ? new Set(c) : c));
  for (const cell of step.from) for (const v of step.digits) next[cell].delete(v);
  return next;
}

/**
 * The next number to place on `board`: { cell, digit, rule, unit, before }, where `before` lists
 * the ruling-out steps it took to get there (empty unless `advanced`). It looks for the fewest
 * steps that lead straight to a number (one, then two), so a hint explains only what matters.
 * Null if stuck.
 */
export function nextPlacement(board, shape, { advanced = true } = {}) {
  const cands = candidatesOf(board, shape);
  const found = single(board, shape, cands);
  if (found) return { ...found, before: [] };
  if (!advanced) return null;
  const firsts = [...eliminations(board, shape, cands)];
  for (const a of firsts) {
    const next = single(board, shape, ruledOut(cands, a));
    if (next) return { ...next, before: [a] };
  }
  for (const a of firsts) {
    const after = ruledOut(cands, a);
    for (const b of eliminations(board, shape, after)) {
      const next = single(board, shape, ruledOut(after, b));
      if (next) return { ...next, before: [a, b] };
    }
  }
  // Rarely it takes more: keep ruling out until a number is forced.
  let current = cands;
  const before = [];
  for (let round = 0; round < 40; round++) {
    const { value: step } = eliminations(board, shape, current).next();
    if (!step) return null;
    current = ruledOut(current, step);
    before.push(step);
    const next = single(board, shape, current);
    if (next) return { ...next, before };
  }
  return null;
}

/** Solves by forced steps only: { board, solved, usedAdvanced, longest }. Solved means one answer. */
export function solveByLogic(givens, shape, { advanced = true } = {}) {
  const board = givens.slice();
  let usedAdvanced = false;
  let longest = 0; // the most ruling-out steps any one number needed
  for (;;) {
    const step = nextPlacement(board, shape, { advanced });
    if (!step) break;
    if (step.before.length) usedAdvanced = true;
    longest = Math.max(longest, step.before.length);
    board[step.cell] = step.digit;
  }
  return { board, solved: isSolved(board, shape), usedAdvanced, longest };
}

/**
 * The same as solveByLogic, but quicker, for making puzzles: candidates are kept up to date as
 * numbers go in, and numbers ruled out stay ruled out. True when it finishes the board.
 */
function quickSolve(givens, shape, advanced) {
  const { size, peers, units } = shape;
  const all = ((1 << size) - 1) << 1; // bits 1..size
  const board = givens.slice();
  const cands = board.map(() => all);
  const place = (cell, digit) => {
    board[cell] = digit;
    cands[cell] = 0;
    const bit = 1 << digit;
    for (const p of peers[cell]) {
      if (board[p] || !(cands[p] & bit)) continue;
      cands[p] &= ~bit;
      if (!cands[p]) return false; // a square with no number left
    }
    return true;
  };
  let empty = 0;
  for (let cell = 0; cell < board.length; cell++) if (!board[cell]) empty++;
  for (let cell = 0; cell < board.length; cell++) if (board[cell] && !place(cell, board[cell])) return false;
  while (empty) {
    let progress = false;
    for (let cell = 0; cell < board.length && !progress; cell++) {
      const m = cands[cell];
      if (!board[cell] && m && !(m & (m - 1))) {
        if (!place(cell, 31 - Math.clz32(m))) return false;
        empty--;
        progress = true;
      }
    }
    for (let u = 0; u < units.length && !progress; u++) {
      let once = 0;
      let twice = 0;
      for (const c of units[u].cells) {
        twice |= once & cands[c];
        once |= cands[c];
      }
      const unique = once & ~twice;
      if (!unique) continue;
      const bit = unique & -unique;
      const cell = units[u].cells.find((c) => cands[c] & bit);
      if (!place(cell, 31 - Math.clz32(bit))) return false;
      empty--;
      progress = true;
    }
    if (progress) continue;
    if (!advanced) return false;
    // Stuck on singles: rule something out (rare enough to use the plain version).
    const sets = cands.map((m, cell) => (board[cell] ? null : new Set(Array.from({ length: size }, (_, k) => k + 1).filter((v) => m & (1 << v)))));
    const { value: step } = eliminations(board, shape, sets).next();
    if (!step) return false;
    for (const cell of step.from) {
      for (const v of step.digits) cands[cell] &= ~(1 << v);
      if (!cands[cell]) return false;
    }
  }
  return true;
}

/** Takes numbers away in a random order while the puzzle stays solvable by logic. */
function carve(solution, shape, random, { advanced, keep }) {
  const givens = solution.slice();
  let left = givens.length;
  for (const i of shuffle(solution.map((_, k) => k), random)) {
    if (left <= keep) break;
    givens[i] = 0;
    if (quickSolve(givens, shape, advanced)) left--;
    else givens[i] = solution[i];
  }
  return givens;
}

/** A new puzzle, the same every time for the same level and seed: { size, boxRows, boxCols, diagonal, givens, solution }. */
export function createSudoku(level, seed) {
  const { size, boxRows, boxCols, keep, advanced, diagonal = false } = SUDOKU_LEVELS[level];
  const shape = shapeOf(size, boxRows, boxCols, diagonal);
  const random = seededRandom(`sudoku-${level}-${seed}`);
  let best = null;
  for (let attempt = 0; attempt < 16; attempt++) {
    const solution = randomSolution(shape, random);
    const givens = carve(solution, shape, random, { advanced, keep });
    // The hints work from the board alone, so check they can finish it too.
    // and that no hint needs more than two ruling-out steps, so every hint stays short.
    const check = solveByLogic(givens, shape, { advanced });
    if (!check.solved || check.longest > 2) continue;
    best = { size, boxRows, boxCols, diagonal, givens, solution };
    if (!advanced || check.usedAdvanced) break;
  }
  return best;
}

/**
 * The next hint for a game in progress: a wrong number first ({ cell, digit, wrong: true }),
 * then the next number to place (see nextPlacement).
 */
export function nextSudokuHint({ size, boxRows, boxCols, diagonal = false, marks, solution }) {
  const wrong = marks.findIndex((v, i) => v && v !== solution[i]);
  if (wrong !== -1) return { cell: wrong, digit: solution[wrong], wrong: true, before: [] };
  return nextPlacement(marks, shapeOf(size, boxRows, boxCols, diagonal));
}

export { rowOf, colOf };
