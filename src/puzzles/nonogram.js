// Nonogram (Picross): the numbers beside each row and above each column give the lengths of
// the filled blocks in that line, in order, with at least one empty square between blocks.
// Fill the right squares and a picture appears.
// Pure functions. A solution is a list of 0/1 per square, row by row. A player's marks are
// 0 empty, 1 filled, 2 ✕ (marked empty).
import { randomInt, seededRandom } from "../lib/random.js";
import { PICTURES } from "./nonogram-pictures.js";

export const EMPTY = 0;
export const FILLED = 1;
export const CROSS = 2;

export const NONOGRAM_LEVELS = {
  easy: { size: 5 },
  medium: { size: 8 },
  hard: { size: 10 },
};

/** Block lengths of a line of 0/1 values, e.g. [1,1,0,1] → [2, 1]. An empty line is []. */
export function clueOf(line) {
  const clue = [];
  let run = 0;
  for (const cell of line) {
    if (cell === 1) run++;
    else if (run) {
      clue.push(run);
      run = 0;
    }
  }
  if (run) clue.push(run);
  return clue;
}

export const rowOf = (grid, size, r) => grid.slice(r * size, (r + 1) * size);
export const colOf = (grid, size, c) => Array.from({ length: size }, (_, r) => grid[r * size + c]);

/** The clues for a solution: { rows: [[…], …], cols: [[…], …] }. */
export function cluesFor(solution, size) {
  const rows = [];
  const cols = [];
  for (let i = 0; i < size; i++) {
    rows.push(clueOf(rowOf(solution, size, i)));
    cols.push(clueOf(colOf(solution, size, i)));
  }
  return { rows, cols };
}

/**
 * Line logic, the way a player reasons about one row or column: given its clue and what's
 * known (1 filled, 0 empty, -1 unknown), every square that's filled in *every* way the blocks
 * can fit must be filled, and every square that's empty in every way must be empty.
 * Returns the line with those squares filled in, or null if the blocks can't fit at all.
 */
export function solveLine(clue, known) {
  const n = known.length;
  const k = clue.length;
  // fits[b][i]: blocks b.. can be placed in squares i.. (memoized).
  const memo = new Map();
  const canEmpty = (from, to) => {
    for (let i = from; i < to; i++) if (known[i] === 1) return false;
    return true;
  };
  const canFill = (from, to) => {
    for (let i = from; i < to; i++) if (known[i] === 0) return false;
    return true;
  };
  const fits = (b, i) => {
    const key = b * (n + 2) + i;
    if (memo.has(key)) return memo.get(key);
    let ok = false;
    if (b === k) ok = canEmpty(i, n);
    else {
      const len = clue[b];
      for (let start = i; start + len <= n && !ok; start++) {
        if (!canEmpty(i, start)) break; // a filled square can't be skipped
        if (!canFill(start, start + len)) continue;
        const end = start + len;
        if (end < n && known[end] === 1) continue; // needs a gap after the block
        ok = fits(b + 1, Math.min(n, end + 1));
      }
    }
    memo.set(key, ok);
    return ok;
  };
  if (!fits(0, 0)) return null;
  // Walk every valid placement and note which values each square can take.
  const couldFill = new Array(n).fill(false);
  const couldEmpty = new Array(n).fill(false);
  const seen = new Set();
  const walk = (b, i) => {
    const key = b * (n + 2) + i;
    if (seen.has(key)) return;
    seen.add(key);
    if (b === k) {
      for (let x = i; x < n; x++) couldEmpty[x] = true;
      return;
    }
    const len = clue[b];
    for (let start = i; start + len <= n; start++) {
      if (!canEmpty(i, start)) break;
      if (!canFill(start, start + len)) continue;
      const end = start + len;
      if (end < n && known[end] === 1) continue;
      if (!fits(b + 1, Math.min(n, end + 1))) continue;
      for (let x = i; x < start; x++) couldEmpty[x] = true;
      for (let x = start; x < end; x++) couldFill[x] = true;
      if (end < n) couldEmpty[end] = true;
      walk(b + 1, Math.min(n, end + 1));
    }
  };
  walk(0, 0);
  return known.map((value, x) => {
    if (value !== -1) return value;
    if (couldFill[x] && !couldEmpty[x]) return 1;
    if (couldEmpty[x] && !couldFill[x]) return 0;
    return -1;
  });
}

/**
 * Solves by line logic alone, starting from `known` (1, 0 or -1 per square). Returns the
 * squares it could work out (same form), or null on a contradiction. A puzzle "can be solved by
 * logic" when this fills every square from an empty start.
 */
export function solveByLines(clues, size, known = new Array(size * size).fill(-1)) {
  const grid = known.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let line = 0; line < 2 * size; line++) {
      const isRow = line < size;
      const n = line % size;
      const cells = Array.from({ length: size }, (_, x) => (isRow ? n * size + x : x * size + n));
      const result = solveLine(isRow ? clues.rows[n] : clues.cols[n], cells.map((c) => grid[c]));
      if (!result) return null;
      result.forEach((value, x) => {
        if (grid[cells[x]] !== value) {
          grid[cells[x]] = value;
          changed = true;
        }
      });
    }
  }
  return grid;
}

export const solvedByLines = (solution, size) => {
  const grid = solveByLines(cluesFor(solution, size), size);
  return Boolean(grid) && grid.every((value, i) => value === solution[i]);
};

// ---------- Making puzzles ----------

/** Parses a picture drawn with "#" (filled) and "." (empty). */
export const parsePicture = (rows) => rows.join("").split("").map((ch) => (ch === "#" ? 1 : 0));

/**
 * A random shape, mirrored left to right so it looks designed, that logic can solve, or null if
 * none turns up in a reasonable number of tries.
 */
function randomPattern(size, random) {
  for (let tries = 0; tries < 400; tries++) {
    let grid = Array.from({ length: size * size }, () => (random() < 0.58 ? 1 : 0));
    // Smooth into blobs: a square follows the majority of its neighbors.
    for (let pass = 0; pass < 2; pass++) {
      grid = grid.map((cell, i) => {
        const r = Math.floor(i / size);
        const c = i % size;
        let on = 0;
        let all = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
            all++;
            on += grid[rr * size + cc];
          }
        }
        return on * 2 > all ? 1 : on * 2 < all ? 0 : cell;
      });
    }
    for (let r = 0; r < size; r++) {
      for (let c = Math.ceil(size / 2); c < size; c++) grid[r * size + c] = grid[r * size + (size - 1 - c)];
    }
    const filled = grid.filter(Boolean).length;
    if (filled < size * size * 0.35 || filled > size * size * 0.75) continue;
    // Skip dull shapes, like a couple of full rows: the clues should vary, and some line should
    // have more than one block.
    const { rows, cols } = cluesFor(grid, size);
    const distinct = (list) => new Set(list.map((clue) => clue.join())).size;
    if (distinct(rows) < Math.ceil(size * 0.5) || distinct(cols) < Math.ceil(size * 0.5)) continue;
    if (![...rows, ...cols].some((clue) => clue.length > 1)) continue;
    if (solvedByLines(grid, size)) return grid;
  }
  return null;
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A new puzzle for `level`, the same every time for the same seed: { size, solution, clues,
 * name, emoji }. Mostly hand-drawn pictures; sometimes a generated pattern for variety. A
 * daily puzzle (seeded with a date) always shows a picture, going through them in turn.
 */
export function createNonogram(level, seed, { turn = null, picture: chosen = null } = {}) {
  const { size } = NONOGRAM_LEVELS[level];
  const random = seededRandom(`nonogram-${level}-${seed}`);
  const pictures = PICTURES[size];
  const day = DAY.exec(String(seed));
  let picture = chosen; // an event's door can name its picture
  if (!picture && day) {
    // `turn` counts Nonogram's own daily appearances (see dailyTurn in index.js), so every
    // picture gets a turn however many puzzles share the daily set. Without it, the day number.
    const index = turn ?? Math.floor(Date.UTC(+day[1], +day[2] - 1, +day[3]) / 86_400_000);
    picture = pictures[index % pictures.length];
  }
  // Mostly pictures; sometimes a generated pattern, or a picture if no good pattern turns up.
  const pattern = !day && !picture && random() >= 0.8 ? randomPattern(size, random) : null;
  picture ??= pattern ? null : pictures[randomInt(random, pictures.length)];
  const solution = picture ? parsePicture(picture.rows) : pattern;
  return {
    size,
    solution,
    clues: cluesFor(solution, size),
    name: picture?.name ?? null,
    emoji: picture?.emoji ?? "🧩",
  };
}

// ---------- Hints ----------

/** What the player's marks say: 1 filled, 0 marked ✕, -1 not marked. */
export const knownFromMarks = (marks) => marks.map((mark) => (mark === FILLED ? 1 : mark === CROSS ? 0 : -1));

/**
 * The next hint for a board: a wrong mark first, then the line where logic shows the most new
 * squares. Returns { cells, line: { kind: "row" | "column", n }, fill: true/false, wrong } or
 * null when there's nothing left to work out.
 */
export function nextNonogramHint({ size, solution, clues, marks }) {
  const wrongFill = marks.findIndex((mark, i) => mark === FILLED && !solution[i]);
  if (wrongFill !== -1) return { cells: [wrongFill], wrong: "filled" };
  const wrongCross = marks.findIndex((mark, i) => mark === CROSS && solution[i]);
  if (wrongCross !== -1) return { cells: [wrongCross], wrong: "cross" };
  const known = knownFromMarks(marks);
  let best = null;
  for (let line = 0; line < 2 * size; line++) {
    const isRow = line < size;
    const n = line % size;
    const cells = Array.from({ length: size }, (_, x) => (isRow ? n * size + x : x * size + n));
    const result = solveLine(isRow ? clues.rows[n] : clues.cols[n], cells.map((c) => known[c]));
    if (!result) continue;
    const fills = cells.filter((c, x) => known[c] === -1 && result[x] === 1);
    const empties = cells.filter((c, x) => known[c] === -1 && result[x] === 0);
    // Filled squares matter most (they solve the puzzle); empties only help.
    for (const [list, fill] of [[fills, true], [empties, false]]) {
      if (list.length && (!best || (fill && !best.fill) || (fill === best.fill && list.length > best.cells.length))) {
        best = { cells: list, line: { kind: isRow ? "row" : "column", n }, fill };
      }
    }
  }
  return best;
}
