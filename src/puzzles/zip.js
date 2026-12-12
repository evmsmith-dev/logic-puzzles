// Zip: draw one line that passes through every square exactly once, moving up, down, left or
// right, and visits the numbered squares in order: 1, 2, 3, … ending on the last number.
// Pure functions. Squares are numbered row by row. `numbers` maps a square to its number.
import { randomInt, seededRandom, shuffle } from "../lib/random.js";

// `spacing`: roughly how many squares apart the numbers start. `keep`: the share of numbers
// that could be removed that stay anyway (Easy keeps some extra help).
export const ZIP_LEVELS = {
  easy: { size: 5, spacing: 4, keep: 0.4 },
  medium: { size: 6, spacing: 6, keep: 0 },
  // On Hard a uniqueness check may only search so long before it counts as "not sure" (and a
  // number is added), so the odd puzzle can't take seconds to make on a phone.
  hard: { size: 7, spacing: 9, keep: 0, budget: 12000 },
  // Twist: Walls. Thick walls between some squares that the line can't cross, so fewer numbers
  // are needed. `walls`: how many to start with, before any that aren't needed are taken away.
  twist: { size: 6, spacing: 6, keep: 0, walls: 14 },
};

/** A wall between squares `a` and `b`, as one number (the same either way round). */
export const wallKey = (a, b) => (a < b ? a * 1024 + b : b * 1024 + a);
/** The walls of a puzzle ([[a, b], …]) as a set of wallKeys, or null for none. */
export const wallSet = (walls) => (walls?.length ? new Set(walls.map(([a, b]) => wallKey(a, b))) : null);

/** The squares the line can go to from `i`: up, down, left and right, except through a wall. */
export function neighbors(size, i, walls = null) {
  const r = Math.floor(i / size);
  const c = i % size;
  const list = [];
  if (r > 0) list.push(i - size);
  if (r < size - 1) list.push(i + size);
  if (c > 0) list.push(i - 1);
  if (c < size - 1) list.push(i + 1);
  return walls ? list.filter((n) => !walls.has(wallKey(i, n))) : list;
}

export const adjacent = (size, a, b, walls = null) => neighbors(size, a, walls).includes(b);

/** A random path through every square, made by "backbite" moves on a zigzag path. */
function randomPath(size, random) {
  let path = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) path.push(r * size + (r % 2 ? size - 1 - c : c));
  }
  const moves = size * size * 40;
  for (let m = 0; m < moves; m++) {
    if (random() < 0.5) path.reverse();
    const end = path[path.length - 1];
    const options = neighbors(size, end).filter((n) => n !== path[path.length - 2]);
    const pick = options[randomInt(random, options.length)];
    const at = path.indexOf(pick);
    // Join the end to `pick` and reverse the stretch after it: still one path through every square.
    path = [...path.slice(0, at + 1), ...path.slice(at + 1).reverse()];
  }
  return path;
}

/**
 * Finds up to `limit` paths that fit the numbers, starting from `start` (a path already drawn).
 * Prunes paths that strand a square or would have to visit numbers out of order.
 */
export function findPaths(size, numbers, limit = 2, start = null, budget = Infinity, walls = null) {
  const total = size * size;
  const cells = Object.keys(numbers).map(Number);
  const last = Math.max(...Object.values(numbers));
  const cellOf = new Map(cells.map((cell) => [numbers[cell], cell]));
  const finish = cellOf.get(last);
  const path = start ? start.slice() : [cellOf.get(1)];
  const visited = new Uint8Array(total);
  path.forEach((cell) => { visited[cell] = 1; });
  let nextNumber = 1;
  for (const cell of path) if (numbers[cell] === nextNumber) nextNumber++;
  const found = [];

  // Worked out once: this check runs at every step of the search, so it avoids making new lists.
  const around = Array.from({ length: total }, (_, i) => neighbors(size, i, walls));
  const seen = new Uint32Array(total);
  const queue = new Int32Array(total);
  let stamp = 0;
  const stuck = (head) => {
    // Every square left must still be reachable, and have room for the line to pass through.
    let first = -1;
    let freeCount = 0;
    for (let cell = 0; cell < total; cell++) {
      if (visited[cell]) continue;
      if (first === -1) first = cell;
      freeCount++;
      let ways = 0;
      for (const n of around[cell]) if (!visited[n] || n === head) ways++;
      // With one way or none, the line could get in but never out again: only the end can be like that.
      if (ways === 0 || (ways === 1 && cell !== finish)) return true;
    }
    if (first === -1) return false;
    // Connected?
    stamp++;
    seen[first] = stamp;
    queue[0] = first;
    let top = 1;
    let reached = 1;
    while (top) {
      for (const n of around[queue[--top]]) {
        if (!visited[n] && seen[n] !== stamp) {
          seen[n] = stamp;
          queue[top++] = n;
          reached++;
        }
      }
    }
    if (reached !== freeCount) return true;
    return !around[head].some((n) => !visited[n]);
  };

  let steps = 0;
  const walk = (head, expect) => {
    if (found.length >= limit) return;
    if (++steps > budget) {
      found.gaveUp = true;
      return;
    }
    if (path.length === total) {
      if (head === finish) found.push(path.slice());
      return;
    }
    if (head === finish || stuck(head)) return;
    for (const n of around[head]) {
      if (visited[n]) continue;
      const number = numbers[n];
      if (number !== undefined && number !== expect) continue;
      visited[n] = 1;
      path.push(n);
      walk(n, number !== undefined ? expect + 1 : expect);
      path.pop();
      visited[n] = 0;
    }
  };
  walk(path[path.length - 1], nextNumber);
  return found;
}

/** Numbers placed along `path` at the given indexes (always the first and last square). */
function numbersAlong(path, indexes) {
  const sorted = [...new Set([0, path.length - 1, ...indexes])].sort((a, b) => a - b);
  return Object.fromEntries(sorted.map((index, n) => [path[index], n + 1]));
}

/**
 * A new puzzle for `level`, the same every time for the same seed: { size, numbers, solution }
 * (and `walls` on the Twist). Numbers are added until only one path fits them, so it can always
 * be worked out.
 */
export function createZip(level, seed) {
  const { size, spacing, keep, budget = Infinity, walls: wallCount = 0 } = ZIP_LEVELS[level];
  const random = seededRandom(`zip-${level}-${seed}`);
  const path = randomPath(size, random);
  // The Twist's walls go between neighbours the line doesn't step between.
  let walls = [];
  if (wallCount) {
    const used = new Set(path.slice(1).map((cell, k) => wallKey(path[k], cell)));
    const open = [];
    for (let i = 0; i < size * size; i++) for (const n of neighbors(size, i)) if (n > i && !used.has(wallKey(i, n))) open.push([i, n]);
    walls = shuffle(open, random).slice(0, wallCount);
  }
  const blocked = () => wallSet(walls);
  const indexes = new Set();
  for (let i = spacing + randomInt(random, 2); i < path.length - 2; i += spacing + randomInt(random, 3) - 1) indexes.add(i);
  for (;;) {
    const numbers = numbersAlong(path, indexes);
    const paths = findPaths(size, numbers, 2, null, budget, blocked());
    const other = paths.find((p) => p.join() !== path.join());
    if (!other && paths.gaveUp) {
      // Too many ways to check: add a number in the middle of the longest stretch without one.
      const marks = [...new Set([0, path.length - 1, ...indexes])].sort((a, b) => a - b);
      let at = 0;
      for (let i = 1; i < marks.length; i++) if (marks[i] - marks[i - 1] > marks[at + 1] - marks[at]) at = i - 1;
      if (marks[at + 1] - marks[at] < 2) return createZip(level, `${seed}+`); // every square numbered: start again
      indexes.add(Math.floor((marks[at] + marks[at + 1]) / 2));
      continue;
    }
    if (!other) {
      // Take away every number that isn't needed for the path to stay the only one.
      // A proper seeded shuffle: sorting with a random comparator differs between browsers.
      for (const index of shuffle([...indexes].sort((x, y) => x - y), random)) {
        if (random() < keep) continue;
        indexes.delete(index);
        const check = findPaths(size, numbersAlong(path, indexes), 2, null, budget, blocked());
        if (check.length > 1 || check.gaveUp) indexes.add(index);
      }
      // Then every wall that isn't needed either.
      for (const wall of shuffle(walls.slice(), random)) {
        const kept = walls;
        walls = walls.filter((w) => w !== wall);
        const check = findPaths(size, numbersAlong(path, indexes), 2, null, budget, blocked());
        if (check.length > 1 || check.gaveUp) walls = kept;
      }
      walls.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      return { size, numbers: numbersAlong(path, indexes), solution: path, ...(wallCount ? { walls } : {}) };
    }
    // Another path also fits: add a number where it first goes a different way (on the square
    // the right path takes, or the one the other path takes), whichever doesn't have one yet.
    const split = other.findIndex((cell, i) => cell !== path[i]);
    const options = [split, path.indexOf(other[split]), split + 1, split - 1, path.indexOf(other[split + 1])]
      .filter((i) => i > 0 && i < path.length - 1 && !indexes.has(i));
    if (!options.length) return createZip(level, `${seed}+`); // very unlikely: start again
    indexes.add(options[0]);
  }
}

// ---------- Hints ----------

/** Why a square can't come next: "trap", "split", "order" or "later" (a dead end further on). */
function whyNot(size, numbers, path, cell, walls = null) {
  const next = [...path, cell];
  const total = size * size;
  const visited = new Set(next);
  // Out of order?
  const expect = 1 + next.filter((c) => numbers[c] !== undefined).length - 1;
  if (numbers[cell] !== undefined && numbers[cell] !== expect) return "order";
  const free = [];
  for (let i = 0; i < total; i++) if (!visited.has(i)) free.push(i);
  const last = Math.max(...Object.values(numbers));
  const finish = Number(Object.keys(numbers).find((c) => numbers[c] === last));
  for (const square of free) {
    const ways = neighbors(size, square, walls).filter((n) => !visited.has(n) || n === cell).length;
    if (ways === 0 || (ways === 1 && square !== finish && !neighbors(size, square, walls).includes(cell))) return "trap";
  }
  if (free.length) {
    const seen = new Set([free[0]]);
    const queue = [free[0]];
    while (queue.length) {
      for (const n of neighbors(size, queue.pop(), walls)) {
        if (!visited.has(n) && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (seen.size !== free.length) return "split";
  }
  return "later";
}

/**
 * The next hint for a path drawn so far: { cells, kind, text }.
 * - "back": the path left the only way that works; back up to the glowing square.
 * - "next": where to go next, and why the other ways fail.
 */
export function nextZipHint({ size, numbers, solution, path, walls: wallList = null }) {
  const walls = wallSet(wallList);
  const wrong = path.findIndex((cell, i) => cell !== solution[i]);
  if (wrong !== -1) {
    const keep = path[wrong - 1];
    const missed = size * size - path.length;
    const last = Math.max(...Object.values(numbers));
    // The line reached the last number but left squares empty: say so, as that's easy to miss.
    const why = numbers[path[path.length - 1]] === last && missed
      ? `Your line reached ${last} but missed ${missed} square${missed === 1 ? "" : "s"} — it has to go through every one. `
      : "";
    return { cells: [keep], kind: "back", text: `${why}Your line goes the wrong way after the glowing square — tap it to back up to there.` };
  }
  if (path.length >= solution.length) return null;
  const head = path[path.length - 1];
  const next = solution[path.length];
  const others = neighbors(size, head, walls).filter((n) => n !== next && !path.includes(n));
  const reasons = others.map((cell) => whyNot(size, numbers, path, cell, walls));
  // A free square next to the end that only a wall keeps the line from.
  const walled = walls && neighbors(size, head).some((n) => n !== next && !path.includes(n) && walls.has(wallKey(head, n)));
  let why;
  if (!others.length) why = walled ? "The walls leave it as the only square you can reach from the end of your line." : "It's the only square you can reach from the end of your line.";
  else if (reasons.includes("trap")) why = "Going any other way would leave a square that the line could never pass through.";
  else if (reasons.includes("split")) why = "Going any other way would cut the empty squares in two, and one line can't cover both parts.";
  else if (reasons.includes("order")) why = "Going any other way would reach a number out of order.";
  else why = "The other ways look open, but each one runs into a dead end further on.";
  return { cells: [next], kind: "next", text: `Go to the glowing square next. ${why}` };
}
