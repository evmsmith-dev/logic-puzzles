// Tents: every tree gets one tent of its own, in a square right beside it (above, below, left
// or right). Tents never touch each other, not even at a corner, and the numbers beside each
// row and above each column say how many tents are in that line.
//
// `trees` is a flat array, row by row: false, or how many tents the tree needs (true or 1; 2 for
// the Twist's big trees, whose two tents must then sit on opposite sides, since tents never touch); `rows` and `cols` are the tent counts.
// `marks` holds the player's marks on the other squares: null, TENT or GRASS (a ✕, "no tent
// here"). Puzzles are made from a seed: tents are scattered so none touch, each gets a tree
// beside it, and the board is kept only if a solver that makes forced moves alone can finish
// it. So every puzzle has exactly one answer, and following the hints always solves it.
import { seededRandom, shuffle } from "../lib/random.js";

export const TENT = 1;
export const GRASS = 2;

// `ahead`: the level may use the look-ahead step. `needs`: steps a puzzle must use at least
// one of, so Medium and Hard really are harder than Easy.
export const TENTS_LEVELS = {
  easy: { size: 6, tents: 7, ahead: false, needs: null },
  medium: { size: 8, tents: 12, ahead: false, needs: ["tree", "taken", "room"] },
  hard: { size: 10, tents: 18, ahead: true, needs: ["ahead"] },
  // The Twist: `twins` big trees that each need two tents.
  twist: { size: 8, tents: 12, twins: 3, ahead: true, needs: ["pair", "ahead"] },
};

/** How many tents a tree needs (0 for a square with no tree). */
export const treeNeed = (tree) => (tree === 2 ? 2 : tree ? 1 : 0);
/** How many tents the whole board needs. */
export const tentsNeeded = (trees) => trees.reduce((sum, t) => sum + treeNeed(t), 0);

const GEOMETRY = new Map(); // by size
/** Each square's neighbors beside it (`side`) and all around it, corners too (`around`). */
export function geometryOf(size) {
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
  const lines = [];
  for (let n = 0; n < size; n++) {
    lines.push({ kind: "row", n, cells: Array.from({ length: size }, (_, k) => n * size + k) });
    lines.push({ kind: "column", n, cells: Array.from({ length: size }, (_, k) => k * size + n) });
  }
  const geometry = { side, around, lines };
  GEOMETRY.set(size, geometry);
  return geometry;
}

const needOf = (line, rows, cols) => (line.kind === "row" ? rows[line.n] : cols[line.n]);

/**
 * The most tents each tree can be given at once: a matching of tents to trees beside them
 * (Kuhn's algorithm; a big tree has two places). Returns how many tents found a tree of their own.
 */
export function pairedTents(trees, size, tents) {
  const { side } = geometryOf(size);
  const owner = new Map(); // tree place ("tree:k") → tent
  const tryTent = (t, seen) => {
    for (const tree of side[t]) {
      for (let k = 0; k < treeNeed(trees[tree]); k++) {
        const place = `${tree}:${k}`;
        if (seen.has(place)) continue;
        seen.add(place);
        if (!owner.has(place) || tryTent(owner.get(place), seen)) {
          owner.set(place, t);
          return true;
        }
      }
    }
    return false;
  };
  let paired = 0;
  for (const t of tents) if (tryTent(t, new Set())) paired++;
  return paired;
}

/** Tents that touch another tent (shown in red). */
export function touchingTents(size, marks) {
  const { around } = geometryOf(size);
  const bad = new Set();
  marks.forEach((m, i) => {
    if (m === TENT && around[i].some((j) => marks[j] === TENT)) bad.add(i);
  });
  return bad;
}

/** Tents in a line. */
export const tentsIn = (cells, marks) => cells.filter((i) => marks[i] === TENT).length;

/** Every count right, no tents touching, and every tent paired with a tree of its own. */
export function isSolved(trees, size, rows, cols, marks) {
  const { lines } = geometryOf(size);
  if (!lines.every((line) => tentsIn(line.cells, marks) === needOf(line, rows, cols))) return false;
  if (touchingTents(size, marks).size) return false;
  const tents = marks.flatMap((m, i) => (m === TENT ? [i] : []));
  const needed = tentsNeeded(trees);
  return tents.length === needed && pairedTents(trees, size, tents) === needed;
}

// ---------- Steps a player can take ----------

const isOpen = (trees, marks, i) => !trees[i] && marks[i] === null;

/** Stretches of open squares side by side in a line (tents in one can't be next to each other). */
function runsOf(trees, marks, cells) {
  const runs = [];
  let run = [];
  for (const i of cells) {
    if (isOpen(trees, marks, i)) run.push(i);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}
const roomIn = (runs) => runs.reduce((sum, run) => sum + Math.ceil(run.length / 2), 0);

/**
 * A tree "owns" a tent when that tent has no other tree beside it. Returns the trees that own
 * all the tents they need.
 */
function owners(trees, size, marks) {
  const { side } = geometryOf(size);
  const count = new Map();
  marks.forEach((m, i) => {
    if (m !== TENT) return;
    const near = side[i].filter((j) => trees[j]);
    if (near.length === 1) count.set(near[0], (count.get(near[0]) ?? 0) + 1);
  });
  return new Set([...count].filter(([t, n]) => n >= treeNeed(trees[t])).map(([t]) => t));
}
/** For a big tree: its pairs of squares on opposite sides (above and below, left and right). */
function oppositePairs(size, t) {
  const r = Math.floor(t / size);
  const c = t % size;
  const pairs = [];
  if (r > 0 && r < size - 1) pairs.push([t - size, t + size]);
  if (c > 0 && c < size - 1) pairs.push([t - 1, t + 1]);
  return pairs;
}

/**
 * The simple steps, as { cell, value, rule, ... }:
 *   touch:  an open square touches a tent, so it's grass;
 *   full:   a row or column has all its tents, so its other open squares are grass;
 *   fill:   a row or column needs as many more tents as it has open squares, so they're all tents;
 *   notree: an open square has no tree beside it, so it's grass;
 *   taken:  every tree beside an open square already has a tent of its own, so it's grass;
 *   tree:   a tree with no tent yet has just one open square beside it, so that's its tent (or
 *           a big tree has just two, or has one tent of its own and one open square left);
 *   pair:   a big tree's two tents must be on opposite sides, and only one such pair is open
 *           (or one tent is in place and the square opposite it is open);
 *   room:   a line needs as many tents as its open stretches can hold without touching, so a
 *           stretch of 1, 3 or 5 squares gets tents on every other square, starting at its end.
 */
function simpleStep(trees, size, rows, cols, marks) {
  const { side, around, lines } = geometryOf(size);
  const open = (i) => isOpen(trees, marks, i);
  for (let i = 0; i < marks.length; i++) {
    if (!open(i)) continue;
    const tent = around[i].find((j) => marks[j] === TENT);
    if (tent !== undefined) return { cell: i, value: GRASS, rule: "touch", tent };
  }
  for (const line of lines) {
    const need = needOf(line, rows, cols) - tentsIn(line.cells, marks);
    const free = line.cells.filter(open);
    if (!free.length) continue;
    if (need === 0) return { cell: free[0], value: GRASS, rule: "full", line, cells: free };
    if (need === free.length) return { cell: free[0], value: TENT, rule: "fill", line, need, cells: free };
  }
  for (let i = 0; i < marks.length; i++) {
    if (open(i) && !side[i].some((j) => trees[j])) return { cell: i, value: GRASS, rule: "notree" };
  }
  const owned = owners(trees, size, marks);
  for (let i = 0; i < marks.length; i++) {
    if (!open(i)) continue;
    const near = side[i].filter((j) => trees[j]);
    if (near.every((t) => owned.has(t))) return { cell: i, value: GRASS, rule: "taken", trees: near };
  }
  // A tent beside a tree counts as its own when no other tree is beside that tent.
  const ownTents = (t) => side[t].filter((j) => marks[j] === TENT && side[j].every((k) => k === t || !trees[k]));
  for (let t = 0; t < trees.length; t++) {
    if (!trees[t]) continue;
    const beside = side[t].filter((j) => marks[j] === TENT);
    const mine = ownTents(t);
    if (beside.length !== mine.length) continue; // a tent beside it might be another tree's
    const left = treeNeed(trees[t]) - mine.length;
    const spots = side[t].filter(open);
    if (left > 0 && spots.length === left) return { cell: spots[0], value: TENT, rule: "tree", tree: t };
  }
  for (let t = 0; t < trees.length; t++) {
    if (treeNeed(trees[t]) !== 2) continue;
    const beside = side[t].filter((j) => marks[j] === TENT);
    const mine = ownTents(t);
    if (beside.length !== mine.length || mine.length === 2) continue;
    const pairs = oppositePairs(size, t);
    if (mine.length === 1) {
      const across = pairs.find((pair) => pair.includes(mine[0]))?.find((j) => j !== mine[0]);
      if (across !== undefined && open(across)) return { cell: across, value: TENT, rule: "pair", tree: t };
      continue;
    }
    const fits = pairs.filter((pair) => pair.every(open));
    if (fits.length === 1) return { cell: fits[0][0], value: TENT, rule: "pair", tree: t };
  }
  for (const line of lines) {
    const need = needOf(line, rows, cols) - tentsIn(line.cells, marks);
    if (need <= 0) continue;
    const runs = runsOf(trees, marks, line.cells);
    if (roomIn(runs) !== need) continue;
    const odd = runs.find((run) => run.length % 2 === 1);
    if (odd) return { cell: odd[0], value: TENT, rule: "room", line, need, run: odd };
  }
  return null;
}

/**
 * What goes wrong with these marks, if anything: a line with too many tents or no room for
 * them ({ line }), or a tree with no tent and no open square beside it ({ tree }).
 */
function deadEnd(trees, size, rows, cols, marks) {
  const { side, around, lines } = geometryOf(size);
  for (const line of lines) {
    const have = tentsIn(line.cells, marks);
    const need = needOf(line, rows, cols);
    if (have > need || have + roomIn(runsOf(trees, marks, line.cells)) < need) return { line };
  }
  for (let t = 0; t < trees.length; t++) {
    if (!trees[t]) continue;
    const room = (j) => marks[j] === TENT || isOpen(trees, marks, j);
    if (side[t].filter(room).length < treeNeed(trees[t])) return { tree: t };
    if (treeNeed(trees[t]) === 2 && !oppositePairs(size, t).some((pair) => pair.every(room))) return { tree: t };
  }
  for (let i = 0; i < marks.length; i++) {
    if (marks[i] === TENT && around[i].some((j) => marks[j] === TENT)) return { touch: i };
  }
  return null;
}

/**
 * The look-ahead step (Hard): a tent on an open square, with the squares around it turned to
 * grass, would leave a line or a tree without room, so the square is grass; or grass there
 * would, so it's a tent.
 */
function lookAheadStep(trees, size, rows, cols, marks) {
  const { around } = geometryOf(size);
  for (let c = 0; c < marks.length; c++) {
    if (!isOpen(trees, marks, c)) continue;
    const tried = marks.slice();
    tried[c] = TENT;
    for (const j of around[c]) if (isOpen(trees, tried, j)) tried[j] = GRASS;
    const why = deadEnd(trees, size, rows, cols, tried);
    if (why) return { cell: c, value: GRASS, rule: "ahead", ...why };
  }
  for (let c = 0; c < marks.length; c++) {
    if (!isOpen(trees, marks, c)) continue;
    const tried = marks.slice();
    tried[c] = GRASS;
    const why = deadEnd(trees, size, rows, cols, tried);
    if (why) return { cell: c, value: TENT, rule: "ahead", ...why };
  }
  return null;
}

/** The next forced step on `marks`, or null if there is none. */
export function nextStep(trees, size, rows, cols, marks, { lookAhead = true } = {}) {
  return simpleStep(trees, size, rows, cols, marks) ?? (lookAhead ? lookAheadStep(trees, size, rows, cols, marks) : null);
}

/**
 * Solves by forced steps only. Returns { marks, solved, rules, usedLookAhead }, where `rules`
 * is the set of steps used. When `solved` is true the puzzle has exactly one answer.
 */
export function solveByLogic(trees, size, rows, cols, { lookAhead = true } = {}) {
  const marks = trees.map(() => null);
  const rules = new Set();
  for (;;) {
    const step = nextStep(trees, size, rows, cols, marks, { lookAhead });
    if (!step) break;
    rules.add(step.rule);
    marks[step.cell] = step.value;
  }
  return { marks, solved: isSolved(trees, size, rows, cols, marks), rules, usedLookAhead: rules.has("ahead") };
}

// ---------- Making puzzles ----------

/**
 * Tents scattered so none touch, each with a tree of its own beside it, or null. The Twist first
 * puts `twins` big trees down, each with a tent on two opposite sides.
 */
function randomLayout(size, count, random, twins = 0) {
  const { side, around } = geometryOf(size);
  const tent = new Array(size * size).fill(false);
  const trees = new Array(size * size).fill(false);
  let placed = 0;
  const taken = new Set(); // tents that already have their tree
  for (const t of twins ? shuffle(Array.from({ length: size * size }, (_, k) => k), random) : []) {
    if (placed === twins * 2) break;
    if (tent[t] || trees[t] || around[t].some((j) => trees[j] === 2)) continue;
    const pairs = shuffle(oppositePairs(size, t), random);
    const pair = pairs.find((ends) => ends.every((j) => !trees[j] && !tent[j] && !around[j].some((k) => tent[k])));
    if (!pair) continue;
    trees[t] = 2;
    for (const j of pair) { tent[j] = true; taken.add(j); }
    placed += 2;
  }
  if (placed < twins * 2) return null;
  for (const i of shuffle(Array.from({ length: size * size }, (_, k) => k), random)) {
    if (placed === count) break;
    if (tent[i] || trees[i] || around[i].some((j) => tent[j])) continue;
    tent[i] = true;
    placed++;
  }
  if (placed < count) return null;
  for (const t of shuffle(tent.flatMap((v, i) => (v && !taken.has(i) ? [i] : [])), random)) {
    const spots = side[t].filter((j) => !tent[j] && !trees[j]);
    if (!spots.length) return null;
    trees[spots[Math.floor(random() * spots.length)]] = true;
  }
  return { tent, trees };
}

/**
 * A new puzzle, the same every time for the same level and seed:
 * { size, trees, rows, cols, solution }, where `solution` has a true for each tent.
 * Easy and Medium need only the simple steps (Medium at least one of the harder ones); Hard
 * needs the look-ahead step too.
 */
export function createTents(level, seed) {
  const { size, tents, ahead, needs, twins = 0 } = TENTS_LEVELS[level];
  const random = seededRandom(`tents-${level}-${seed}`);
  const { lines } = geometryOf(size);
  let fallback = null;
  for (let attempt = 0; attempt < 400; attempt++) {
    const layout = randomLayout(size, tents, random, twins);
    if (!layout) continue;
    const { tent, trees } = layout;
    const count = (kind) => lines.filter((l) => l.kind === kind).map((l) => l.cells.filter((i) => tent[i]).length);
    const rows = count("row");
    const cols = count("column");
    const logic = solveByLogic(trees, size, rows, cols, { lookAhead: ahead });
    if (!logic.solved) continue;
    const puzzle = { size, trees, rows, cols, solution: tent };
    if (!needs || needs.some((rule) => logic.rules.has(rule))) return puzzle;
    fallback ??= puzzle;
  }
  return fallback;
}

/**
 * The next hint for a game in progress: a wrong mark first ({ cell, wrong: true }), then the
 * next forced step on the player's board (see nextStep).
 */
export function nextTentsHint({ size, trees, rows, cols, marks, solution }) {
  const wrong = marks.findIndex((m, i) => (m === TENT && !solution[i]) || (m === GRASS && solution[i]));
  if (wrong !== -1) return { cell: wrong, value: solution[wrong] ? TENT : GRASS, wrong: true };
  return nextStep(trees, size, rows, cols, marks);
}
