// Zip: draw one line that passes through every square exactly once, moving up, down, left or
// right, and visits the numbered squares in order: 1, 2, 3, … ending on the last number.
// Pure functions. Squares are numbered row by row. `numbers` maps a square to its number.
import { randomInt, seededRandom, shuffle } from "../lib/random.js";

// `spacing`: roughly how many squares apart the numbers start. `keep`: the share of numbers
// that could be removed that stay anyway (Easy keeps some extra help).
export const ZIP_LEVELS = {
  easy: { size: 5, spacing: 4, keep: 0.4 },
  medium: { size: 6, spacing: 6, keep: 0 },
  hard: { size: 7, spacing: 9, keep: 0 },
};

export function neighbors(size, i) {
  const r = Math.floor(i / size);
  const c = i % size;
  const list = [];
  if (r > 0) list.push(i - size);
  if (r < size - 1) list.push(i + size);
  if (c > 0) list.push(i - 1);
  if (c < size - 1) list.push(i + 1);
  return list;
}

export const adjacent = (size, a, b) => neighbors(size, a).includes(b);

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
export function findPaths(size, numbers, limit = 2, start = null) {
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

  const stuck = (head) => {
    // Every square left must still be reachable, and have room for the line to pass through.
    const free = [];
    for (let i = 0; i < total; i++) if (!visited[i]) free.push(i);
    if (!free.length) return false;
    let deadEnds = 0;
    for (const cell of free) {
      let ways = 0;
      for (const n of neighbors(size, cell)) if (!visited[n] || n === head) ways++;
      if (ways === 0) return true;
      if (ways === 1 && cell !== finish) {
        deadEnds++;
        // A square with one way in must be the next one (its only way is from the head).
        if (!neighbors(size, cell).includes(head) || deadEnds > 1) return true;
      }
    }
    // Connected?
    const seen = new Set([free[0]]);
    const queue = [free[0]];
    while (queue.length) {
      for (const n of neighbors(size, queue.pop())) {
        if (!visited[n] && !seen.has(n)) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    if (seen.size !== free.length) return true;
    return !neighbors(size, head).some((n) => !visited[n]);
  };

  const walk = (head, expect) => {
    if (found.length >= limit) return;
    if (path.length === total) {
      if (head === finish) found.push(path.slice());
      return;
    }
    if (head === finish || stuck(head)) return;
    for (const n of neighbors(size, head)) {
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
 * A new puzzle for `level`, the same every time for the same seed: { size, numbers, solution }.
 * Numbers are added until only one path fits them, so it can always be worked out.
 */
export function createZip(level, seed) {
  const { size, spacing, keep } = ZIP_LEVELS[level];
  const random = seededRandom(`zip-${level}-${seed}`);
  const path = randomPath(size, random);
  const indexes = new Set();
  for (let i = spacing + randomInt(random, 2); i < path.length - 2; i += spacing + randomInt(random, 3) - 1) indexes.add(i);
  for (;;) {
    const numbers = numbersAlong(path, indexes);
    const paths = findPaths(size, numbers, 2);
    const other = paths.find((p) => p.join() !== path.join());
    if (!other) {
      // Take away every number that isn't needed for the path to stay the only one.
      // A proper seeded shuffle: sorting with a random comparator differs between browsers.
      for (const index of shuffle([...indexes].sort((x, y) => x - y), random)) {
        if (random() < keep) continue;
        indexes.delete(index);
        if (findPaths(size, numbersAlong(path, indexes), 2).length > 1) indexes.add(index);
      }
      return { size, numbers: numbersAlong(path, indexes), solution: path };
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
function whyNot(size, numbers, path, cell) {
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
    const ways = neighbors(size, square).filter((n) => !visited.has(n) || n === cell).length;
    if (ways === 0 || (ways === 1 && square !== finish && !neighbors(size, square).includes(cell))) return "trap";
  }
  if (free.length) {
    const seen = new Set([free[0]]);
    const queue = [free[0]];
    while (queue.length) {
      for (const n of neighbors(size, queue.pop())) {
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
export function nextZipHint({ size, numbers, solution, path }) {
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
  const others = neighbors(size, head).filter((n) => n !== next && !path.includes(n));
  const reasons = others.map((cell) => whyNot(size, numbers, path, cell));
  let why;
  if (!others.length) why = "It's the only square you can reach from the end of your line.";
  else if (reasons.includes("trap")) why = "Going any other way would leave a square that the line could never pass through.";
  else if (reasons.includes("split")) why = "Going any other way would cut the empty squares in two, and one line can't cover both parts.";
  else if (reasons.includes("order")) why = "Going any other way would reach a number out of order.";
  else why = "The other ways look open, but each one runs into a dead end further on.";
  return { cells: [next], kind: "next", text: `Go to the glowing square next. ${why}` };
}
