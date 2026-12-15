// Light Up: put torches (BULB marks) in open squares so every open square is lit. A torch lights its own
// square and shines along its row and column until a wall stops it. No torch may shine on
// another, and a number on a wall says how many torches touch its sides.
//
// `walls` is a flat array, row by row: null for a white square, WALL for a plain wall, or 0–4
// for a numbered wall. `marks` holds the player's marks on white squares: null, BULB or DOT
// (a ✕, "no bulb here"). Puzzles are made from a seed by laying out walls, lighting the board
// with random bulbs, numbering every wall, then taking numbers away while the hint solver can
// still finish it. The solver only makes moves that are forced, so a puzzle it finishes has
// exactly one answer, and following the hints always solves it.
import { seededRandom, shuffle } from "../lib/random.js";

export const WALL = -1;
export const BULB = 1;
export const DOT = 2;

export const LIGHTUP_LEVELS = {
  easy: { size: 7, walls: 0.22, keep: 6 }, // keeps a few extra numbers, so first games are gentle
  medium: { size: 9, walls: 0.2, keep: 0 },
  hard: { size: 10, walls: 0.18, keep: 0 }, // needs the look-ahead step at least once
};

const isWall = (v) => v !== null;
const isNumber = (v) => v !== null && v >= 0;

const GEOMETRY = new WeakMap(); // worked out once per walls array (walls arrays are never changed)
/**
 * For a wall layout: each square's neighbors (above, below, left, right) and, for white
 * squares, every square a bulb there would shine on.
 */
export function geometryOf(walls, size) {
  if (GEOMETRY.has(walls)) return GEOMETRY.get(walls);
  const neighbors = [];
  const sight = [];
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size);
    const col = i % size;
    const near = [];
    if (row > 0) near.push(i - size);
    if (row < size - 1) near.push(i + size);
    if (col > 0) near.push(i - 1);
    if (col < size - 1) near.push(i + 1);
    neighbors.push(near);
    const seen = [];
    if (!isWall(walls[i])) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < size && c >= 0 && c < size && !isWall(walls[r * size + c])) {
          seen.push(r * size + c);
          r += dr;
          c += dc;
        }
      }
    }
    sight.push(seen);
  }
  const geometry = { neighbors, sight, whites: walls.flatMap((v, i) => (isWall(v) ? [] : [i])), numbered: walls.flatMap((v, i) => (isNumber(v) ? [i] : [])) };
  GEOMETRY.set(walls, geometry);
  return geometry;
}

/** Which squares are lit by the bulbs in `marks`. */
export function litSquares(walls, size, marks) {
  const { sight } = geometryOf(walls, size);
  const lit = new Array(size * size).fill(false);
  marks.forEach((m, i) => {
    if (m !== BULB) return;
    lit[i] = true;
    for (const j of sight[i]) lit[j] = true;
  });
  return lit;
}

const bulbsAround = (near, marks) => near.filter((j) => marks[j] === BULB).length;

/**
 * Squares that break a rule: bulbs that shine on each other, and numbered walls with too many
 * bulbs, or too few with no room left for more.
 */
export function brokenSquares(walls, size, marks) {
  const { neighbors, sight, numbered } = geometryOf(walls, size);
  const lit = litSquares(walls, size, marks);
  const bad = new Set();
  marks.forEach((m, i) => {
    if (m === BULB && sight[i].some((j) => marks[j] === BULB)) bad.add(i);
  });
  for (const w of numbered) {
    const bulbs = bulbsAround(neighbors[w], marks);
    const open = neighbors[w].filter((j) => !isWall(walls[j]) && marks[j] === null && !lit[j]).length;
    if (bulbs > walls[w] || bulbs + open < walls[w]) bad.add(w);
  }
  return bad;
}

/** Every white square lit, no bulb shining on another, and every number matched. */
export function isSolved(walls, size, marks) {
  const { neighbors, sight, whites, numbered } = geometryOf(walls, size);
  const lit = litSquares(walls, size, marks);
  if (!whites.every((i) => lit[i])) return false;
  if (whites.some((i) => marks[i] === BULB && sight[i].some((j) => marks[j] === BULB))) return false;
  return numbered.every((w) => bulbsAround(neighbors[w], marks) === walls[w]);
}

// ---------- Steps a player can take ----------

/** Squares that could still take a bulb: white, empty, not ✕ and not lit. */
const canHold = (walls, marks, lit, j) => !isWall(walls[j]) && marks[j] === null && !lit[j];

/**
 * The simple steps, as { cell, value, rule, ... }:
 *   number: a numbered wall needs as many more bulbs as it has open squares beside it, so they
 *           all get bulbs;
 *   only:   a dark square can be lit from just one square, so that square gets a bulb;
 *   full:   a numbered wall has all its bulbs, so its other open squares get ✕.
 */
function simpleStep(walls, size, marks) {
  const { neighbors, sight, whites, numbered } = geometryOf(walls, size);
  const lit = litSquares(walls, size, marks);
  for (const w of numbered) {
    const bulbs = bulbsAround(neighbors[w], marks);
    const open = neighbors[w].filter((j) => canHold(walls, marks, lit, j));
    if (open.length && bulbs < walls[w] && bulbs + open.length === walls[w]) {
      return { cell: open[0], value: BULB, rule: "number", wall: w, need: walls[w] - bulbs, open };
    }
  }
  for (const i of whites) {
    if (lit[i]) continue;
    const from = [i, ...sight[i]].filter((j) => canHold(walls, marks, lit, j));
    if (from.length === 1) return { cell: from[0], value: BULB, rule: "only", dark: i };
  }
  for (const w of numbered) {
    if (bulbsAround(neighbors[w], marks) !== walls[w]) continue;
    const open = neighbors[w].filter((j) => canHold(walls, marks, lit, j));
    if (open.length) return { cell: open[0], value: DOT, rule: "full", wall: w };
  }
  return null;
}

/**
 * What goes wrong with these marks, if anything: a dark square nothing can light
 * ({ dark }) or a numbered wall without room for its bulbs ({ wall }).
 */
function deadEnd(walls, size, marks, lit = litSquares(walls, size, marks)) {
  const { neighbors, sight, whites, numbered } = geometryOf(walls, size);
  for (const w of numbered) {
    const bulbs = bulbsAround(neighbors[w], marks);
    const open = neighbors[w].filter((j) => canHold(walls, marks, lit, j)).length;
    if (bulbs > walls[w] || bulbs + open < walls[w]) return { wall: w };
  }
  for (const i of whites) {
    if (!lit[i] && ![i, ...sight[i]].some((j) => canHold(walls, marks, lit, j))) return { dark: i };
  }
  return null;
}

/**
 * The look-ahead step: a bulb on some open square would leave a dark square with no way to
 * be lit, or a number without room for its bulbs, so that square gets ✕.
 */
function lookAheadStep(walls, size, marks) {
  const lit = litSquares(walls, size, marks);
  const { whites, sight } = geometryOf(walls, size);
  for (const c of whites) {
    if (!canHold(walls, marks, lit, c)) continue;
    const tried = marks.slice();
    tried[c] = BULB;
    const triedLit = lit.slice();
    triedLit[c] = true;
    for (const j of sight[c]) triedLit[j] = true;
    const why = deadEnd(walls, size, tried, triedLit);
    if (why) return { cell: c, value: DOT, rule: "ahead", ...why };
  }
  return null;
}

/** The next forced step on `marks`, or null if there is none. */
export function nextStep(walls, size, marks, { lookAhead = true } = {}) {
  return simpleStep(walls, size, marks) ?? (lookAhead ? lookAheadStep(walls, size, marks) : null);
}

/**
 * Solves by forced steps only. Returns { marks, solved, usedLookAhead }. When `solved` is true
 * the puzzle has exactly one answer.
 */
export function solveByLogic(walls, size, { lookAhead = true } = {}) {
  const marks = walls.map(() => null);
  let usedLookAhead = false;
  for (;;) {
    if (isSolved(walls, size, marks)) break;
    const step = nextStep(walls, size, marks, { lookAhead });
    if (!step) break;
    if (step.rule === "ahead") usedLookAhead = true;
    marks[step.cell] = step.value;
  }
  return { marks, solved: isSolved(walls, size, marks), usedLookAhead };
}

// ---------- Making puzzles ----------

/** Walls placed at random, the same when the board is turned upside down. */
function randomWalls(size, density, random) {
  const walls = new Array(size * size).fill(null);
  for (let i = 0; i < walls.length; i++) {
    const twin = walls.length - 1 - i;
    if (twin < i) break;
    if (random() < density) {
      walls[i] = WALL;
      walls[twin] = WALL;
    }
  }
  return walls;
}

/** Bulbs placed at random until every white square is lit: a true for each bulb. */
function randomBulbs(walls, size, random) {
  const { whites } = geometryOf(walls, size);
  const marks = walls.map(() => null);
  for (const i of shuffle(whites.slice(), random)) {
    if (!litSquares(walls, size, marks)[i]) marks[i] = BULB;
  }
  return marks.map((m) => m === BULB);
}

/** Takes numbers off walls, in a random order, while the puzzle stays solvable by logic. */
function carve(walls, size, random, lookAhead, keep) {
  let result = walls;
  let left = result.filter(isNumber).length;
  for (const w of shuffle(result.flatMap((v, i) => (isNumber(v) ? [i] : [])), random)) {
    if (left <= keep) break;
    const tried = result.slice();
    tried[w] = WALL;
    // The quick check first: most puzzles that can be finished don't need the look-ahead.
    if (solveByLogic(tried, size, { lookAhead: false }).solved || (lookAhead && solveByLogic(tried, size).solved)) {
      result = tried;
      left--;
    }
  }
  return result;
}

/**
 * A new puzzle, the same every time for the same level and seed: { size, walls, solution },
 * where `solution` has a true for each bulb. Easy and Medium need only the simple steps; Hard
 * needs the look-ahead step too.
 */
export function createLightUp(level, seed) {
  const { size, walls: density, keep } = LIGHTUP_LEVELS[level];
  const random = seededRandom(`light-up-${level}-${seed}`);
  const hard = level === "hard";
  let best = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    const layout = randomWalls(size, density, random);
    const solution = randomBulbs(layout, size, random);
    const { neighbors } = geometryOf(layout, size);
    const numbered = layout.map((v, i) => (isWall(v) ? neighbors[i].filter((j) => solution[j]).length : null));
    if (!solveByLogic(numbered, size, { lookAhead: hard }).solved) continue;
    const walls = carve(numbered, size, random, hard, keep);
    best = { size, walls, solution };
    if (!hard || solveByLogic(walls, size).usedLookAhead) break;
  }
  return best;
}

/**
 * The next hint for a game in progress: a wrong mark first ({ cell, wrong: true }), then the
 * next forced step on the player's board (see nextStep).
 */
export function nextLightUpHint({ size, walls, marks, solution }) {
  const wrong = marks.findIndex((m, i) => (m === BULB && !solution[i]) || (m === DOT && solution[i]));
  if (wrong !== -1) return { cell: wrong, value: solution[wrong] ? BULB : DOT, wrong: true };
  return nextStep(walls, size, marks);
}
