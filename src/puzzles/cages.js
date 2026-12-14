// Math Cages: fill the grid so every row and column has each number once (1 to the grid's
// size). The thick outlines are cages: the numbers in a cage make its target with its sign,
// added (+), multiplied (×), subtracted (−, the bigger minus the smaller) or divided (÷). A
// cage of one square just shows its number. Numbers may repeat in a cage if they're in
// different rows and columns.
//
// A cage is { cells, op, target } with op "+", "−", "×", "÷" or "" (one square). `values`
// holds the numbers placed (0 = empty). Puzzles are made from a seed: a random grid of numbers,
// random cages over it with their targets worked out, kept only if a solver that places only
// forced numbers can finish it. So every puzzle has exactly one answer, and following the hints
// always solves it.
import { randomInt, seededRandom, shuffle } from "../lib/random.js";

// `ops`: the signs a level uses. `biggest`: the largest cage. `rules`: how far the solver may go
// ("single", "hidden", "cage"); `needs`: a step a puzzle must use at least once. `hide`: the
// Twist shows only each cage's target, not its sign (op "?"): any sign that makes it will do.
export const CAGES_LEVELS = {
  easy: { size: 4, ops: ["+", "−"], biggest: 3, rules: ["single", "hidden"], needs: null },
  medium: { size: 5, ops: ["+", "−", "×"], biggest: 3, rules: ["single", "hidden"], needs: "hidden" },
  hard: { size: 6, ops: ["+", "−", "×", "÷"], biggest: 4, rules: ["single", "hidden", "cage"], needs: "cage" },
  twist: { size: 5, ops: ["+", "−", "×", "÷"], biggest: 3, rules: ["single", "hidden", "cage"], needs: "cage", hide: true },
};
/** The signs a hidden-sign cage ("?") could be using. */
const ANY_SIGN = ["+", "−", "×", "÷"];

const bits = (mask) => {
  const out = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) out.push(d);
  return out;
};
export const digitsOf = bits;

/** The cage each square is in. */
export const cageOf = (cages, size) => {
  const of = new Array(size * size).fill(-1);
  cages.forEach((cage, k) => { for (const i of cage.cells) of[i] = k; });
  return of;
};

/** True if numbers `nums` make the cage's target. */
export function makesTarget(op, target, nums) {
  if (op === "") return nums[0] === target;
  if (op === "?") return ANY_SIGN.some((sign) => (nums.length === 2 || sign === "+" || sign === "×") && makesTarget(sign, target, nums));
  if (op === "+") return nums.reduce((a, b) => a + b, 0) === target;
  if (op === "×") return nums.reduce((a, b) => a * b, 1) === target;
  const [a, b] = nums[0] > nums[1] ? nums : [nums[1], nums[0]];
  return op === "−" ? a - b === target : a === b * target;
}

/** A cage's label: "12×", "2÷", "3−", "7+", or just "4" for one square (or a hidden sign). */
export const cageLabel = (cage) => `${cage.target}${cage.op === "?" ? "" : cage.op}`;

/** Squares whose number repeats in its row or column (shown in red). */
export function clashingSquares(size, values) {
  const bad = new Set();
  for (let i = 0; i < values.length; i++) {
    if (!values[i]) continue;
    const r = Math.floor(i / size);
    const c = i % size;
    for (let k = 0; k < size; k++) {
      const a = r * size + k;
      const b = k * size + c;
      if (a !== i && values[a] === values[i]) bad.add(i);
      if (b !== i && values[b] === values[i]) bad.add(i);
    }
  }
  return bad;
}

/** Cages that are full but miss their target (their label turns red). */
export function wrongCages(cages, values) {
  const wrong = new Set();
  cages.forEach((cage, k) => {
    const nums = cage.cells.map((i) => values[i]);
    if (nums.every(Boolean) && !makesTarget(cage.op, cage.target, nums)) wrong.add(k);
  });
  return wrong;
}

/** Every square filled, no repeats in a row or column, and every cage on target. */
export function isSolved(cages, size, values) {
  return values.every(Boolean) && clashingSquares(size, values).size === 0 && wrongCages(cages, values).size === 0;
}

// ---------- Steps a player can take ----------

const lineUsed = (size, values, i) => {
  const r = Math.floor(i / size);
  const c = i % size;
  let mask = 0;
  for (let k = 0; k < size; k++) {
    if (k !== c && values[r * size + k]) mask |= 1 << values[r * size + k];
    if (k !== r && values[k * size + c]) mask |= 1 << values[k * size + c];
  }
  return mask;
};
const sameLine = (size, a, b) => Math.floor(a / size) === Math.floor(b / size) || a % size === b % size;

/**
 * What each square of a cage can be: for every way to fill the cage's open squares from
 * `allowed` (masks by square) that makes its target, without repeating a number along a row or
 * column inside the cage, the number each square gets. A map from square to mask.
 */
function cageOptions(cage, size, values, allowed) {
  const open = cage.cells.filter((i) => !values[i]);
  const result = new Map(open.map((i) => [i, 0]));
  const pick = cage.cells.map((i) => values[i]);
  const fill = (k) => {
    if (k === cage.cells.length) {
      if (makesTarget(cage.op, cage.target, pick)) cage.cells.forEach((i, p) => { if (!values[i]) result.set(i, result.get(i) | (1 << pick[p])); });
      return;
    }
    const i = cage.cells[k];
    if (values[i]) return fill(k + 1);
    for (const d of bits(allowed[i])) {
      if (cage.cells.some((j, p) => p < k && pick[p] === d && sameLine(size, i, j))) continue;
      pick[k] = d;
      fill(k + 1);
    }
    pick[k] = 0;
  };
  fill(0);
  return result;
}

const all = (size) => ((1 << (size + 1)) - 2);

/**
 * What each open square could be judging by its cage alone (with the numbers already in the
 * cage), and by its cage and the numbers already in its row and column (`options`).
 */
function simpleOptions(cages, size, values) {
  const byCage = new Array(values.length).fill(0);
  const options = new Array(values.length).fill(0);
  const full = new Array(values.length).fill(all(size));
  for (const cage of cages) {
    for (const [i, mask] of cageOptions(cage, size, values, full)) {
      byCage[i] = mask;
      options[i] = mask & ~lineUsed(size, values, i);
    }
  }
  return { byCage, options };
}

/**
 * The next square whose number is forced, as { cell, digit, rule, ... }:
 *   single: its cage allows some numbers there and its row and column already have all but one
 *           ({ cage, allows, used });
 *   hidden: in a row or column, a number can only go in this square ({ line });
 *   cage:   working through every way to fill its cage (each square taking only numbers its row
 *           and column allow) leaves one number here ({ cage }).
 */
export function nextPlacement(cages, size, values, { rules = ["single", "hidden", "cage"] } = {}) {
  const of = cageOf(cages, size);
  const { byCage, options } = simpleOptions(cages, size, values);
  const count = (mask) => bits(mask).length;
  for (let i = 0; i < values.length; i++) {
    if (!values[i] && count(options[i]) === 1) {
      return { cell: i, digit: bits(options[i])[0], rule: "single", cage: cages[of[i]], allows: bits(byCage[i]), used: bits(byCage[i] & lineUsed(size, values, i)) };
    }
  }
  if (rules.includes("hidden")) {
    for (const kind of ["row", "column"]) {
      for (let n = 0; n < size; n++) {
        const cells = Array.from({ length: size }, (_, k) => (kind === "row" ? n * size + k : k * size + n));
        for (let d = 1; d <= size; d++) {
          if (cells.some((i) => values[i] === d)) continue;
          const spots = cells.filter((i) => !values[i] && options[i] & (1 << d));
          if (spots.length === 1) return { cell: spots[0], digit: d, rule: "hidden", line: { kind, n, cells } };
        }
      }
    }
  }
  if (rules.includes("cage")) {
    for (const cage of cages) {
      for (const [i, mask] of cageOptions(cage, size, values, options)) {
        if (count(mask) === 1 && count(options[i]) > 1) return { cell: i, digit: bits(mask)[0], rule: "cage", cage };
      }
    }
  }
  return null;
}

/**
 * Solves by forced placements only. Returns { values, solved, rules } (`rules`: the steps
 * used). When `solved` is true the puzzle has exactly one answer.
 */
export function solveByLogic(cages, size, options) {
  const values = new Array(size * size).fill(0);
  const used = new Set();
  for (;;) {
    const step = nextPlacement(cages, size, values, options);
    if (!step) break;
    used.add(step.rule);
    values[step.cell] = step.digit;
  }
  return { values, solved: isSolved(cages, size, values), rules: used };
}

// ---------- Making puzzles ----------

/** A random grid with each number once in every row and column. */
function randomGrid(size, random) {
  const grid = new Array(size * size).fill(0);
  const fill = (i) => {
    if (i === grid.length) return true;
    const r = Math.floor(i / size);
    const c = i % size;
    for (const d of shuffle(Array.from({ length: size }, (_, k) => k + 1), random)) {
      let ok = true;
      for (let k = 0; k < size && ok; k++) if (grid[r * size + k] === d || grid[k * size + c] === d) ok = false;
      if (!ok) continue;
      grid[i] = d;
      if (fill(i + 1)) return true;
    }
    grid[i] = 0;
    return false;
  };
  fill(0);
  return grid;
}

/** Random cages: groups of squares side by side, mostly of 2 or 3, a few of one. */
function randomCages(size, biggest, random) {
  const owner = new Array(size * size).fill(-1);
  const groups = [];
  for (const start of shuffle(Array.from({ length: size * size }, (_, k) => k), random)) {
    if (owner[start] !== -1) continue;
    const roll = random();
    const want = roll < 0.08 ? 1 : roll < 0.55 ? 2 : roll < 0.9 || biggest < 4 ? Math.min(3, biggest) : 4;
    const cells = [start];
    owner[start] = groups.length;
    while (cells.length < want) {
      const edge = [];
      for (const i of cells) {
        const r = Math.floor(i / size);
        const c = i % size;
        for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
          if (nr >= 0 && nr < size && nc >= 0 && nc < size && owner[nr * size + nc] === -1) edge.push(nr * size + nc);
        }
      }
      if (!edge.length) break;
      const next = edge[randomInt(random, edge.length)];
      owner[next] = groups.length;
      cells.push(next);
    }
    groups.push(cells.sort((a, b) => a - b));
  }
  return groups;
}

/** A sign and target for a cage over the grid's numbers. */
function signFor(cells, grid, ops, random) {
  const nums = cells.map((i) => grid[i]);
  if (cells.length === 1) return { op: "", target: nums[0] };
  const choices = [];
  if (cells.length === 2) {
    const [a, b] = nums[0] > nums[1] ? nums : [nums[1], nums[0]];
    if (ops.includes("÷") && a % b === 0) choices.push({ op: "÷", target: a / b }, { op: "÷", target: a / b }); // ÷ when it works
    if (ops.includes("−")) choices.push({ op: "−", target: a - b });
  }
  if (ops.includes("+")) choices.push({ op: "+", target: nums.reduce((x, y) => x + y, 0) });
  if (ops.includes("×")) choices.push({ op: "×", target: nums.reduce((x, y) => x * y, 1) });
  return choices[randomInt(random, choices.length)];
}

/**
 * A new puzzle, the same every time for the same level and seed: { size, cages, solution }.
 * Easy and Medium need only the single and hidden steps (Medium the hidden one at least once);
 * Hard also needs working through a cage, and so does the Twist, whose cages hide their signs.
 */
export function createCages(level, seed) {
  const { size, ops, biggest, rules, needs, hide = false } = CAGES_LEVELS[level];
  const random = seededRandom(`cages-${level}-${seed}`);
  let fallback = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const grid = randomGrid(size, random);
    const groups = randomCages(size, biggest, random);
    if (groups.filter((g) => g.length === 1).length > Math.ceil(size / 2)) continue; // not too many given
    const cages = groups.map((cells) => {
      const sign = signFor(cells, grid, ops, random);
      return { cells, ...sign, ...(hide && sign.op ? { op: "?" } : {}) };
    });
    const logic = solveByLogic(cages, size, { rules });
    if (!logic.solved) continue;
    const puzzle = { size, cages, solution: grid };
    if (!needs || logic.rules.has(needs)) return puzzle;
    fallback ??= puzzle;
  }
  return fallback;
}

/**
 * The next hint for a game in progress: a wrong number first ({ cell, digit, wrong: true }),
 * then the next forced placement on the player's board (see nextPlacement).
 */
export function nextCagesHint({ size, cages, marks: values, solution }) {
  const wrong = values.findIndex((v, i) => v && v !== solution[i]);
  if (wrong !== -1) return { cell: wrong, digit: solution[wrong], wrong: true };
  return nextPlacement(cages, size, values);
}
