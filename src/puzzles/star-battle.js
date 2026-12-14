// Star Battle: place two stars in every row, every column and every outlined region. Stars
// never touch each other, not even at a corner.
//
// `regions` is a flat array of region numbers, row by row. `marks` holds the player's marks:
// null, STAR or DOT (a ✕, "no star here"). Puzzles are made from a seed: a random answer, a
// region grown around each pair of its stars, squares moved between regions until no other
// answer fits, and the board kept only if a solver that makes forced moves alone can finish it.
// So every puzzle has exactly one answer, and following the hints always solves it.
import { randomInt, seededRandom, shuffle } from "../lib/random.js";

export const STAR = 1;
export const DOT = 2;
export const STARS = 2; // stars in every row, column and region

// `group`: the level may use the "regions inside rows" step; `ahead`: the look-ahead step.
// `needs`: a step a puzzle must use at least once, so each level is harder than the last.
export const STARBATTLE_LEVELS = {
  easy: { size: 8, group: false, ahead: true, needs: null },
  medium: { size: 9, group: true, ahead: true, needs: "group" },
  hard: { size: 10, group: true, ahead: true, deep: true, needs: "both" },
};

const GEOMETRY = new Map(); // by size
/** Each square's neighbors beside it (`side`) and all around it (`around`); rows and columns. */
function geometryOf(size) {
  if (GEOMETRY.has(size)) return GEOMETRY.get(size);
  const side = [];
  const around = [];
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size);
    const col = i % size;
    const s = [];
    const a = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = row + dr;
        const c = col + dc;
        if ((!dr && !dc) || r < 0 || r >= size || c < 0 || c >= size) continue;
        a.push(r * size + c);
        if (!dr || !dc) s.push(r * size + c);
      }
    }
    side.push(s);
    around.push(a);
  }
  const geometry = { side, around };
  GEOMETRY.set(size, geometry);
  return geometry;
}

const touches = (size, a, b) => a !== b && Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 && Math.abs((a % size) - (b % size)) <= 1;

const UNITS = new WeakMap(); // by regions array (never changed)
/** Every row, column and region: { kind, n, cells }. */
export function unitsOf(regions, size) {
  if (UNITS.has(regions)) return UNITS.get(regions);
  const units = [];
  for (let n = 0; n < size; n++) units.push({ kind: "row", n, cells: Array.from({ length: size }, (_, k) => n * size + k) });
  for (let n = 0; n < size; n++) units.push({ kind: "column", n, cells: Array.from({ length: size }, (_, k) => k * size + n) });
  for (let n = 0; n < size; n++) units.push({ kind: "region", n, cells: regions.flatMap((r, i) => (r === n ? [i] : [])) });
  UNITS.set(regions, units);
  return units;
}

const starsIn = (cells, marks) => cells.filter((i) => marks[i] === STAR).length;

/** Stars that touch another star, and rows, columns or regions with too many (shown in red). */
export function clashingStars(regions, size, marks) {
  const { around } = geometryOf(size);
  const bad = new Set();
  marks.forEach((m, i) => {
    if (m === STAR && around[i].some((j) => marks[j] === STAR)) bad.add(i);
  });
  for (const unit of unitsOf(regions, size)) {
    if (starsIn(unit.cells, marks) > STARS) for (const i of unit.cells) if (marks[i] === STAR) bad.add(i);
  }
  return bad;
}

/** Two stars in every row, column and region, and none touching. */
export function isSolved(regions, size, marks) {
  return unitsOf(regions, size).every((unit) => starsIn(unit.cells, marks) === STARS) && clashingStars(regions, size, marks).size === 0;
}

// ---------- Steps a player can take ----------

/** True if `m` stars fit among `cells` without touching (m is at most 2). */
function fits(size, cells, m) {
  if (m <= 0) return true;
  if (m === 1) return cells.length > 0;
  for (let a = 0; a < cells.length; a++) for (let b = a + 1; b < cells.length; b++) if (!touches(size, cells[a], cells[b])) return true;
  return false;
}

/**
 * The simple steps, as { cell, value, rule, ... }:
 *   touch: an open square touches a star, so it's ✕;
 *   full:  a row, column or region has its two stars, so its other open squares are ✕;
 *   fill:  a row, column or region needs a star on every open square it has left.
 */
function simpleStep(regions, size, marks) {
  const { around } = geometryOf(size);
  for (let i = 0; i < marks.length; i++) {
    if (marks[i] !== null) continue;
    const star = around[i].find((j) => marks[j] === STAR);
    if (star !== undefined) return { cell: i, value: DOT, rule: "touch", star };
  }
  for (const unit of unitsOf(regions, size)) {
    const need = STARS - starsIn(unit.cells, marks);
    const open = unit.cells.filter((i) => marks[i] === null);
    if (!open.length) continue;
    if (need === 0) return { cell: open[0], value: DOT, rule: "full", unit };
    if (need === open.length) return { cell: open[0], value: STAR, rule: "fill", unit, need };
  }
  return null;
}

function* subsets(items, maxSize, start = 0, chosen = []) {
  if (chosen.length) yield chosen;
  if (chosen.length === maxSize) return;
  for (let i = start; i < items.length; i++) yield* subsets(items, maxSize, i + 1, [...chosen, items[i]]);
}

/**
 * The counting step: when the unfinished parts of N regions all lie inside N rows (or columns),
 * those rows' stars all belong to those regions, so every other open square in the rows is ✕.
 * The same works the other way, with rows (or columns) inside N regions.
 */
function groupStep(regions, size, marks) {
  const units = unitsOf(regions, size);
  const byKind = (kind) => units.filter((u) => u.kind === kind);
  const spanOf = { row: (i) => Math.floor(i / size), column: (i) => i % size, region: (i) => regions[i] };
  const pairs = [["region", "row"], ["region", "column"], ["row", "region"], ["column", "region"]];
  for (const [groupKind, spanKind] of pairs) {
    const left = byKind(groupKind).filter((u) => u.cells.some((i) => marks[i] === null) && starsIn(u.cells, marks) < STARS);
    for (const group of subsets(left, Math.min(4, left.length - 1))) {
      // Squares that can still hold a star, or already do, in the group.
      const covered = new Set();
      for (const u of group) for (const i of u.cells) if (marks[i] !== DOT) covered.add(spanOf[spanKind](i));
      if (covered.size !== group.length) continue;
      const inGroup = new Set(group.map((u) => u.n));
      const spans = byKind(spanKind).filter((u) => covered.has(u.n));
      for (const span of spans) {
        const cell = span.cells.find((i) => marks[i] === null && !inGroup.has(spanOf[groupKind](i)));
        if (cell !== undefined) return { cell, value: DOT, rule: "group", group, spans };
      }
    }
  }
  return null;
}

/**
 * What goes wrong with these marks, if anything: a row, column or region with too many stars,
 * or without room left for its stars ({ unit }).
 */
function deadEnd(regions, size, marks) {
  for (const unit of unitsOf(regions, size)) {
    const need = STARS - starsIn(unit.cells, marks);
    if (need < 0 || !fits(size, unit.cells.filter((i) => marks[i] === null), need)) return { unit };
  }
  return null;
}

/**
 * The look-ahead step: a star on an open square (which rules out the squares around it) would
 * leave a row, column or region without room for its stars, so the square is ✕. Or a ✕ there
 * would, so it's a star.
 */
function lookAheadStep(regions, size, marks, deep = false) {
  const { around } = geometryOf(size);
  for (let c = 0; c < marks.length; c++) {
    if (marks[c] !== null) continue;
    const tried = marks.slice();
    tried[c] = STAR;
    for (const j of around[c]) if (tried[j] === null) tried[j] = DOT;
    let why = deadEnd(regions, size, tried);
    // Deeper (Hard): follow the simple steps the imagined star forces, until something runs out of room.
    let forced = 0;
    while (deep && !why) {
      const step = simpleStep(regions, size, tried);
      if (!step) break;
      tried[step.cell] = step.value;
      if (step.value === STAR) forced++;
      why = deadEnd(regions, size, tried);
    }
    if (why) return { cell: c, value: DOT, rule: forced ? "deep" : "ahead", forced, ...why };
  }
  for (let c = 0; c < marks.length; c++) {
    if (marks[c] !== null) continue;
    const tried = marks.slice();
    tried[c] = DOT;
    const why = deadEnd(regions, size, tried);
    if (why) return { cell: c, value: STAR, rule: "ahead", ...why };
  }
  return null;
}

/** The next forced step on `marks`, or null if there is none. */
export function nextStep(regions, size, marks, { group = true, ahead = true, deep = true } = {}) {
  return simpleStep(regions, size, marks)
    ?? (ahead ? lookAheadStep(regions, size, marks) : null)
    ?? (group ? groupStep(regions, size, marks) : null)
    ?? (deep ? lookAheadStep(regions, size, marks, true) : null);
}

/**
 * Solves by forced steps only. Returns { marks, solved, rules }, where `rules` is the set of
 * steps used. When `solved` is true the puzzle has exactly one answer.
 */
export function solveByLogic(regions, size, { group = true, ahead = true, deep = false } = {}) {
  const options = { group, ahead, deep };
  const marks = regions.map(() => null);
  const rules = new Set();
  for (;;) {
    const step = nextStep(regions, size, marks, options);
    if (!step) break;
    rules.add(step.rule);
    marks[step.cell] = step.value;
  }
  return { marks, solved: isSolved(regions, size, marks), rules };
}

// ---------- Making puzzles ----------

/** Every way to put two stars in a row of `size` squares without them touching. */
const ROW_PAIRS = new Map();
function rowPairs(size) {
  if (!ROW_PAIRS.has(size)) {
    const pairs = [];
    for (let a = 0; a < size; a++) for (let b = a + 2; b < size; b++) pairs.push([a, b]);
    ROW_PAIRS.set(size, pairs);
  }
  return ROW_PAIRS.get(size);
}

/**
 * Up to `limit` answers for the regions (each a list of star squares), found row by row.
 * `random` shuffles the order tried, to make a random answer from empty regions. `marks`, if
 * given, are known: only answers with a star on every STAR and none on a DOT are found.
 */
export function findSolutions(regions, size, limit = 2, random = null, marks = null) {
  const found = [];
  const colCount = new Array(size).fill(0);
  const regionCount = new Array(size).fill(0);
  const stars = [];
  const pairs = rowPairs(size);
  // The rows each region spans, so a region that can no longer get its stars is seen at once.
  const firstRow = new Array(size).fill(size);
  const lastRow = new Array(size).fill(-1);
  if (regions) regions.forEach((r, i) => {
    firstRow[r] = Math.min(firstRow[r], Math.floor(i / size));
    lastRow[r] = Math.max(lastRow[r], Math.floor(i / size));
  });
  const place = (row, prev) => {
    if (found.length >= limit) return;
    if (row === size) {
      found.push(stars.slice());
      return;
    }
    // Every column must still be able to reach two stars in the rows left, and every region too.
    const rowsLeft = size - row;
    for (let c = 0; c < size; c++) if (STARS - colCount[c] > Math.ceil(rowsLeft / 2)) return;
    if (regions) {
      for (let r = 0; r < size; r++) {
        const need = STARS - regionCount[r];
        if (need > 0 && lastRow[r] < row) return;
        if (need === 2 && lastRow[r] === row && firstRow[r] < row) {
          // Both stars still to come, all in this one row: the region needs two cells far enough apart here.
          const here = [];
          for (let c = 0; c < size; c++) if (regions[row * size + c] === r) here.push(c);
          if (!(here.length && here.at(-1) - here[0] >= 2)) return;
        }
      }
    }
    const order = random ? shuffle(pairs.slice(), random) : pairs;
    for (const [a, b] of order) {
      if (colCount[a] >= STARS || colCount[b] >= STARS) continue;
      if (marks && !fitsMarks(marks, size, row, a, b)) continue;
      if (prev && (Math.abs(prev[0] - a) <= 1 || Math.abs(prev[1] - a) <= 1 || Math.abs(prev[0] - b) <= 1 || Math.abs(prev[1] - b) <= 1)) continue;
      const ra = regions ? regions[row * size + a] : 0;
      const rb = regions ? regions[row * size + b] : 1;
      if (regions && (regionCount[ra] >= STARS || regionCount[rb] >= STARS || (ra === rb && regionCount[ra] > 0))) continue;
      colCount[a]++;
      colCount[b]++;
      if (regions) {
        regionCount[ra]++;
        regionCount[rb]++;
      }
      stars.push(row * size + a, row * size + b);
      place(row + 1, [a, b]);
      stars.length -= 2;
      colCount[a]--;
      colCount[b]--;
      if (regions) {
        regionCount[ra]--;
        regionCount[rb]--;
      }
      if (found.length >= limit) return;
    }
  };
  place(0, null);
  return found;
}

/** True if stars in columns `a` and `b` of `row` agree with the known marks. */
function fitsMarks(marks, size, row, a, b) {
  for (let c = 0; c < size; c++) {
    const m = marks[row * size + c];
    const star = c === a || c === b;
    if ((m === STAR && !star) || (m === DOT && star)) return false;
  }
  return true;
}

/** True if the region still joins up without square `skip`. */
function staysJoined(regions, size, skip) {
  const { side } = geometryOf(size);
  const region = regions[skip];
  const cells = regions.flatMap((r, i) => (r === region && i !== skip ? [i] : []));
  if (!cells.length) return false;
  const seen = new Set([cells[0]]);
  const queue = [cells[0]];
  while (queue.length) {
    for (const n of side[queue.pop()]) {
      if (n !== skip && regions[n] === region && !seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen.size === cells.length;
}

/**
 * Regions for an answer: a patch grows around each star, then neighboring patches are paired
 * up, two stars to a region. Returns null if the patches can't all be paired.
 */
function growRegions(size, answer, random) {
  const { side } = geometryOf(size);
  const patch = new Array(size * size).fill(-1);
  answer.forEach((cell, k) => { patch[cell] = k; });
  let left = size * size - answer.length;
  while (left > 0) {
    const edge = [];
    for (let i = 0; i < patch.length; i++) if (patch[i] === -1 && side[i].some((n) => patch[n] !== -1)) edge.push(i);
    const cell = edge[randomInt(random, edge.length)];
    const owners = side[cell].map((n) => patch[n]).filter((p) => p !== -1);
    patch[cell] = owners[randomInt(random, owners.length)];
    left--;
  }
  // Which patches touch, then a random pairing of touching patches (backtracking).
  const count = answer.length;
  const next = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < patch.length; i++) for (const n of side[i]) if (patch[n] !== patch[i]) next[patch[i]].add(patch[n]);
  const mate = new Array(count).fill(-1);
  const pair = () => {
    const k = mate.indexOf(-1);
    if (k === -1) return true;
    for (const o of shuffle([...next[k]], random)) {
      if (mate[o] !== -1) continue;
      mate[k] = o;
      mate[o] = k;
      if (pair()) return true;
      mate[k] = mate[o] = -1;
    }
    return false;
  };
  if (!pair()) return null;
  const regionOf = new Array(count).fill(-1);
  let n = 0;
  for (let k = 0; k < count; k++) {
    if (regionOf[k] !== -1) continue;
    regionOf[k] = regionOf[mate[k]] = n++;
  }
  return patch.map((p) => regionOf[p]);
}

/**
 * Random regions usually allow more than one answer. This moves squares between regions to
 * rule the others out one by one, keeping the planned answer. Returns null if it gets stuck.
 */
function makeUnique(regions, size, answer, random, steps = 60) {
  const { side } = geometryOf(size);
  const next = regions.slice();
  const keep = new Set(answer);
  for (let step = 0; step < steps; step++) {
    const other = findSolutions(next, size, 2).find((s) => s.some((cell) => !keep.has(cell)));
    if (!other) return next;
    // Move a star square of the other answer into a neighboring region, which breaks that answer.
    // A square inside its region is reached through a neighbor: the neighbor moves first.
    const moves = [];
    const stars = other.filter((cell) => !keep.has(cell));
    for (const cell of stars) {
      if (!staysJoined(next, size, cell)) continue;
      for (const n of side[cell]) if (next[n] !== next[cell]) moves.push([[cell, next[n]]]);
    }
    if (!moves.length) {
      for (const cell of stars) {
        for (const n of side[cell]) {
          if (next[n] !== next[cell] || keep.has(n) || !staysJoined(next, size, n)) continue;
          for (const m of side[n]) if (next[m] !== next[n]) moves.push([[n, next[m]], [cell, next[m]]]);
        }
      }
    }
    if (!moves.length) return null;
    const [first, second] = moves[randomInt(random, moves.length)];
    const before = next[first[0]];
    next[first[0]] = first[1];
    if (second && !staysJoined(next, size, second[0])) next[first[0]] = before;
    else if (second) next[second[0]] = second[1];
  }
  return null;
}

/**
 * A new puzzle for `level`, the same every time for the same seed: { size, regions, solution },
 * where `solution` has a true for each star. Every puzzle has exactly one answer, reachable by
 * forced steps alone.
 */
export function createStarBattle(level, seed) {
  const { size, group, ahead, deep = false, needs } = STARBATTLE_LEVELS[level];
  const random = seededRandom(`star-battle-${level}-${seed}`);
  let fallback = null;
  for (let attempt = 0; attempt < 300; attempt++) {
    const [answer] = findSolutions(null, size, 1, random);
    const grown = growRegions(size, answer, random);
    if (!grown) continue;
    const regions = makeUnique(grown, size, answer, random);
    if (!regions) continue;
    const logic = solveByLogic(regions, size, { group, ahead, deep });
    if (!logic.solved) continue;
    const solution = regions.map((_, i) => answer.includes(i));
    const puzzle = { size, regions, solution };
    const met = !needs || (needs === "both" ? logic.rules.has("group") && logic.rules.has("ahead") : logic.rules.has(needs));
    if (met) return puzzle;
    fallback ??= puzzle;
  }
  return fallback;
}

/**
 * The next hint for a game in progress: a wrong mark first ({ cell, wrong: true }), then the
 * next forced step on the player's board (see nextStep).
 */
export function nextStarBattleHint({ size, regions, marks, solution }) {
  const wrong = marks.findIndex((m, i) => (m === STAR && !solution[i]) || (m === DOT && solution[i]));
  if (wrong !== -1) return { cell: wrong, value: solution[wrong] ? STAR : DOT, wrong: true };
  return nextStep(regions, size, marks);
}

const TINTS = new WeakMap(); // by regions array
/**
 * A shade (0–3) for each region, so regions side by side never share one: a few soft tints
 * make the regions easy to tell apart without naming colors.
 */
export function regionTints(regions, size) {
  if (TINTS.has(regions)) return TINTS.get(regions);
  const { side } = geometryOf(size);
  const near = Array.from({ length: size }, () => new Set());
  regions.forEach((r, i) => { for (const n of side[i]) if (regions[n] !== r) near[r].add(regions[n]); });
  const tint = new Array(size).fill(-1);
  const color = (r) => {
    if (r === size) return true;
    for (let t = 0; t < 4; t++) {
      if ([...near[r]].some((o) => tint[o] === t)) continue;
      tint[r] = t;
      if (color(r + 1)) return true;
    }
    tint[r] = -1;
    return false;
  };
  if (!color(0)) for (let r = 0; r < size; r++) tint[r] = r % 4;
  TINTS.set(regions, tint);
  return tint;
}
