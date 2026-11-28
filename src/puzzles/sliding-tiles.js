// Sliding Tiles: slide the numbered tiles into order, with the gap in the bottom-right corner.
// Tapping a tile in the same row or column as the gap slides it (and any tiles between) over.
// Pure functions; the board is an array of numbers, row by row, with 0 for the gap.
import { seededRandom, shuffle } from "../lib/random.js";

export const SLIDING_LEVELS = {
  easy: { size: 3 },
  medium: { size: 4 },
  hard: { size: 5 },
};

export const solvedBoard = (size) => [...Array.from({ length: size * size - 1 }, (_, i) => i + 1), 0];

export const isSolved = (board) => board.every((tile, i) => tile === (i === board.length - 1 ? 0 : i + 1));

/** Whether a shuffled board can be put back in order (half of all shuffles can't). */
export function isSolvable(board, size) {
  const tiles = board.filter((tile) => tile !== 0);
  let inversions = 0;
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) if (tiles[i] > tiles[j]) inversions++;
  }
  if (size % 2 === 1) return inversions % 2 === 0;
  const gapRowFromBottom = size - Math.floor(board.indexOf(0) / size);
  return (inversions + gapRowFromBottom) % 2 === 1;
}

/** Slides toward the gap. Returns { board, moved } (moved = tiles moved, 0 if not allowed). */
export function slide(board, size, index) {
  const gap = board.indexOf(0);
  const [row, col] = [Math.floor(index / size), index % size];
  const [gapRow, gapCol] = [Math.floor(gap / size), gap % size];
  if (index === gap || (row !== gapRow && col !== gapCol)) return { board, moved: 0 };
  const step = row === gapRow ? (col < gapCol ? -1 : 1) : (row < gapRow ? -size : size);
  const next = board.slice();
  let at = gap;
  let moved = 0;
  while (at !== index) {
    next[at] = next[at + step];
    at += step;
    moved++;
  }
  next[index] = 0;
  return { board: next, moved };
}

/** A random board that can be solved and isn't already close to solved. */
export function createSlidingTiles(level, seed) {
  const { size } = SLIDING_LEVELS[level];
  const random = seededRandom(`sliding|${level}|${seed}`);
  for (;;) {
    const board = shuffle(solvedBoard(size), random);
    if (!isSolvable(board, size)) continue;
    const inPlace = board.filter((tile, i) => tile !== 0 && tile === i + 1).length;
    if (inPlace <= Math.floor((size * size) / 4)) {
      return { size, board, par: size === 3 ? solveSmall(board).length : null };
    }
  }
}

/**
 * The shortest list of taps that solves a 3×3 board (each tap moves one tile). Uses IDA*:
 * a depth-first search that gives up on any path that, counting how far every tile still is
 * from its place, can't finish within the current limit, raising the limit until it does.
 * Used for the hint and for "fewest moves" on Easy.
 */
export function solveSmall(board) {
  const size = 3;
  const state = board.slice();
  const distance = () => state.reduce((sum, tile, i) => {
    if (tile === 0) return sum;
    const goal = tile - 1;
    return sum + Math.abs(Math.floor(goal / size) - Math.floor(i / size)) + Math.abs((goal % size) - (i % size));
  }, 0);
  const path = [];
  let gap = state.indexOf(0);
  const search = (moves, limit, cameFrom) => {
    const estimate = distance();
    if (estimate === 0) return true;
    if (moves + estimate > limit) return moves + estimate;
    let nextLimit = Infinity;
    const [row, col] = [Math.floor(gap / size), gap % size];
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const tile = r * size + c;
      if (tile === cameFrom) continue;
      const oldGap = gap;
      [state[gap], state[tile]] = [state[tile], state[gap]];
      gap = tile;
      path.push(tile);
      const result = search(moves + 1, limit, oldGap);
      if (result === true) return true;
      path.pop();
      gap = oldGap;
      [state[gap], state[tile]] = [state[tile], state[gap]];
      nextLimit = Math.min(nextLimit, result);
    }
    return nextLimit;
  };
  if (!isSolvable(board, size)) return null;
  for (let limit = distance(); ; ) {
    const result = search(0, limit, -1);
    if (result === true) return path.slice();
    limit = result;
  }
}

// ---------- Hints for the bigger boards ----------
//
// The shortest solution is too slow to find on 4×4 and 5×5, so hints follow the way people
// solve them: finish the top row, then the next, until two rows are left; then finish those two
// rows a column at a time, until a 2×3 corner is left. The last two tiles of each row (and each
// column pair) are placed together, which avoids the classic "last tile won't fit" trap. Each
// stage is a small breadth-first search over just the gap and the tiles being placed.

/** Taps that move `tiles` to `targets` without touching `locked` squares, or null. */
function placeTiles(board, size, tiles, targets, locked) {
  const start = [board.indexOf(0), ...tiles.map((tile) => board.indexOf(tile))];
  const done = (state) => targets.every((target, i) => state[i + 1] === target);
  if (done(start)) return [];
  const seen = new Map([[start.join(","), null]]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    const gap = state[0];
    const [row, col] = [Math.floor(gap / size), gap % size];
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const cell = r * size + c;
      if (locked.has(cell)) continue;
      // Tapping `cell` slides whatever is there into the gap.
      const next = state.map((at) => (at === cell ? gap : at));
      next[0] = cell;
      const key = next.join(",");
      if (seen.has(key)) continue;
      seen.set(key, { from: state.join(","), tap: cell });
      if (done(next)) {
        const taps = [];
        for (let at = key; seen.get(at); at = seen.get(at).from) taps.unshift(seen.get(at).tap);
        return taps;
      }
      queue.push(next);
    }
  }
  return null;
}

/** The stages for a board: which tiles go where, in order. */
function stages(size) {
  const goal = (row, col) => row * size + col;
  const tileAt = (row, col) => goal(row, col) + 1;
  const list = [];
  for (let row = 0; row < size - 2; row++) {
    for (let col = 0; col < size - 2; col++) list.push([[tileAt(row, col)], [goal(row, col)]]);
    list.push([[tileAt(row, size - 2), tileAt(row, size - 1)], [goal(row, size - 2), goal(row, size - 1)]]);
  }
  for (let col = 0; col < size - 3; col++) {
    list.push([[tileAt(size - 2, col), tileAt(size - 1, col)], [goal(size - 2, col), goal(size - 1, col)]]);
  }
  // The last 2×3 corner: every tile left, with the gap in the bottom-right.
  const tiles = [];
  const targets = [];
  for (let row = size - 2; row < size; row++) {
    for (let col = size - 3; col < size; col++) {
      if (row === size - 1 && col === size - 1) continue;
      tiles.push(tileAt(row, col));
      targets.push(goal(row, col));
    }
  }
  list.push([tiles, targets]);
  return list;
}

/**
 * The next tap towards solving a bigger board, and which tiles it's working on: { tap, tiles },
 * or null when the board is solved (or can't be).
 */
export function nextStep(board, size) {
  if (isSolved(board) || !isSolvable(board, size)) return null;
  const locked = new Set();
  for (const [tiles, targets] of stages(size)) {
    const taps = placeTiles(board, size, tiles, targets, locked);
    if (taps === null) return null;
    if (taps.length) return { tap: taps[0], tiles };
    targets.forEach((target) => locked.add(target));
  }
  return null;
}
