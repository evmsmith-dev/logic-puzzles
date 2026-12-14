// Loop: draw a single loop along the dotted lines. A number in a square says how many of its
// four sides the loop uses. The loop never crosses or touches itself, and there's only one.
//
// The board has `size` × `size` squares and (size + 1)² dots. Edges are numbered: first the
// across edges (`size + 1` rows of `size`), then the up-and-down ones (`size` rows of
// `size + 1`). `clues` is a list by square (null or 0–3); `marks` holds each edge's mark: null,
// LINE or CROSS (a ✕, "no line here"). Puzzles are made from a seed: a random shape grows from
// a square (without holes or corners that touch), its outline is the loop, every square is
// numbered, then numbers are taken away while a solver that makes forced moves alone can still
// finish it. So every puzzle has exactly one answer, and following the hints always solves it.
import { randomInt, seededRandom, shuffle } from "../lib/random.js";

export const LINE = 1;
export const CROSS = 2;

// `fill`: how much of the board the shape covers. `keep`: the share of squares that keep their
// number even when it isn't needed, so first games are gentle. `ahead`: the level may (Hard: must) use the look-ahead step.
export const LOOP_LEVELS = {
  easy: { size: 5, fill: 0.5, keep: 0.5, ahead: false },
  medium: { size: 6, fill: 0.5, keep: 0, ahead: false },
  hard: { size: 7, fill: 0.55, keep: 0, ahead: true },
  // The Twist: `visits` ringed dots the loop must pass through, so fewer numbers are needed.
  twist: { size: 6, fill: 0.5, keep: 0, ahead: true, mustAhead: false, visits: 6 },
};

const GEOMETRY = new Map(); // by size
/**
 * The board's shape: for each square its four edges (top, right, bottom, left); for each dot
 * the edges that meet there; for each edge its two dots and the squares beside it.
 */
export function geometryOf(size) {
  if (GEOMETRY.has(size)) return GEOMETRY.get(size);
  const across = (r, c) => r * size + c; // r 0..size, c 0..size-1
  const down = (r, c) => (size + 1) * size + r * (size + 1) + c; // r 0..size-1, c 0..size
  const edgeCount = 2 * size * (size + 1);
  const dotAt = (r, c) => r * (size + 1) + c;
  const squareEdges = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) squareEdges.push([across(r, c), down(r, c + 1), across(r + 1, c), down(r, c)]);
  }
  const ends = new Array(edgeCount);
  const sides = Array.from({ length: edgeCount }, () => []);
  for (let r = 0; r <= size; r++) {
    for (let c = 0; c < size; c++) {
      const e = across(r, c);
      ends[e] = [dotAt(r, c), dotAt(r, c + 1)];
      if (r > 0) sides[e].push((r - 1) * size + c);
      if (r < size) sides[e].push(r * size + c);
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size; c++) {
      const e = down(r, c);
      ends[e] = [dotAt(r, c), dotAt(r + 1, c)];
      if (c > 0) sides[e].push(r * size + c - 1);
      if (c < size) sides[e].push(r * size + c);
    }
  }
  const dotEdges = Array.from({ length: (size + 1) ** 2 }, () => []);
  ends.forEach(([a, b], e) => {
    dotEdges[a].push(e);
    dotEdges[b].push(e);
  });
  const geometry = { edgeCount, squareEdges, ends, sides, dotEdges, across, down };
  GEOMETRY.set(size, geometry);
  return geometry;
}

const linesOf = (edges, marks) => edges.filter((e) => marks[e] === LINE).length;
const openOf = (edges, marks) => edges.filter((e) => marks[e] === null);

/** Dots where three or four lines meet (their lines show red), and squares with too many lines. */
export function brokenParts(clues, size, marks) {
  const { squareEdges, dotEdges } = geometryOf(size);
  const edges = new Set();
  for (const at of dotEdges) if (linesOf(at, marks) > 2) for (const e of at) if (marks[e] === LINE) edges.add(e);
  const squares = new Set();
  clues.forEach((clue, s) => {
    if (clue === null) return;
    const lines = linesOf(squareEdges[s], marks);
    if (lines > clue || lines + openOf(squareEdges[s], marks).length < clue) squares.add(s);
  });
  return { edges, squares };
}

/** The lines split into groups that join up: a list of edge lists. */
function pieces(size, marks) {
  const { ends, dotEdges } = geometryOf(size);
  const seen = new Set();
  const groups = [];
  marks.forEach((m, e) => {
    if (m !== LINE || seen.has(e)) return;
    const group = [];
    const stack = [e];
    seen.add(e);
    while (stack.length) {
      const f = stack.pop();
      group.push(f);
      for (const d of ends[f]) for (const g of dotEdges[d]) if (marks[g] === LINE && !seen.has(g)) { seen.add(g); stack.push(g); }
    }
    groups.push(group);
  });
  return groups;
}

/** One loop, with every number matched and every ringed dot (`visits`, the Twist's) on it. */
export function isSolved(clues, size, marks, visits = []) {
  const { squareEdges, dotEdges } = geometryOf(size);
  if (!clues.every((clue, s) => clue === null || linesOf(squareEdges[s], marks) === clue)) return false;
  if (!visits.every((d) => linesOf(dotEdges[d], marks) === 2)) return false;
  if (!dotEdges.every((at) => [0, 2].includes(linesOf(at, marks)))) return false;
  return pieces(size, marks).length === 1;
}

// ---------- Steps a player can take ----------

/** For each dot, the dot at the other end of its piece of line (when it's an end), else -1. */
function lineEnds(size, marks) {
  const { ends, dotEdges } = geometryOf(size);
  const other = new Array(dotEdges.length).fill(-1);
  for (let d = 0; d < dotEdges.length; d++) {
    if (other[d] !== -1 || linesOf(dotEdges[d], marks) !== 1) continue;
    // Walk along the line to its other end.
    let at = d;
    let came = -1;
    for (;;) {
      const next = dotEdges[at].find((e) => marks[e] === LINE && e !== came);
      if (next === undefined) break;
      came = next;
      at = ends[next][0] === at ? ends[next][1] : ends[next][0];
    }
    other[d] = at;
    other[at] = d;
  }
  return other;
}

/**
 * The simple steps, as { edge, value, rule, ... }:
 *   full:  a numbered square has all its lines, so its other sides are ✕ ({ square });
 *   need:  a numbered square needs a line on every side it has left ({ square, need });
 *   busy:  two lines already meet at a dot, so no other edge there is a line ({ dot });
 *   dead:  every other edge at a dot is ✕, so a line here would stop dead ({ dot });
 *   carry: a line stops at a dot with only one way on, so that's a line ({ dot });
 *   close: a line here would close a loop while other lines are left out ({ ends });
 *   visit: the loop must pass through a ringed dot with only two edges left open ({ dot }).
 */
function simpleStep(clues, size, marks, visits = []) {
  const { squareEdges, dotEdges, ends } = geometryOf(size);
  for (let s = 0; s < clues.length; s++) {
    const clue = clues[s];
    if (clue === null) continue;
    const open = openOf(squareEdges[s], marks);
    if (!open.length) continue;
    const lines = linesOf(squareEdges[s], marks);
    if (lines === clue) return { edge: open[0], value: CROSS, rule: "full", square: s };
    if (lines + open.length === clue) return { edge: open[0], value: LINE, rule: "need", square: s, need: clue - lines };
  }
  for (let d = 0; d < dotEdges.length; d++) {
    const open = openOf(dotEdges[d], marks);
    if (!open.length) continue;
    const lines = linesOf(dotEdges[d], marks);
    if (lines === 2) return { edge: open[0], value: CROSS, rule: "busy", dot: d };
    if (lines === 0 && open.length === 1) return { edge: open[0], value: CROSS, rule: "dead", dot: d };
    if (lines === 1 && open.length === 1) return { edge: open[0], value: LINE, rule: "carry", dot: d };
    if (lines === 0 && open.length === 2 && visits.includes(d)) return { edge: open[0], value: LINE, rule: "visit", dot: d };
  }
  const other = lineEnds(size, marks);
  const total = marks.filter((m) => m === LINE).length;
  for (let e = 0; e < marks.length; e++) {
    if (marks[e] !== null) continue;
    const [a, b] = ends[e];
    if (other[a] !== b) continue;
    // Closing here makes a loop. That's only right if it takes in every line and every number.
    const tried = marks.slice();
    tried[e] = LINE;
    if (pieces(size, tried).find((p) => p.includes(e)).length - 1 < total || !isSolved(clues, size, tried, visits)) {
      return { edge: e, value: CROSS, rule: "close", ends: [a, b] };
    }
  }
  return null;
}

/**
 * What goes wrong near edge `e` after it changed, if anything: a number beside it that can't be
 * matched ({ square }), a dot at its end with three lines or a dead end ({ dot }), or a loop
 * closed through it while other lines are left out ({ loop: true }).
 */
function deadEndAt(clues, size, marks, e, visits = []) {
  const { squareEdges, dotEdges, sides, ends } = geometryOf(size);
  for (const s of sides[e]) {
    if (clues[s] === null) continue;
    const lines = linesOf(squareEdges[s], marks);
    if (lines > clues[s] || lines + openOf(squareEdges[s], marks).length < clues[s]) return { square: s };
  }
  for (const d of ends[e]) {
    const lines = linesOf(dotEdges[d], marks);
    const open = openOf(dotEdges[d], marks).length;
    if (lines > 2 || (lines === 1 && !open)) return { dot: d };
    if (lines + open < 2 && visits.includes(d)) return { dot: d, visit: true };
  }
  if (marks[e] === LINE) {
    // Edge e is on a closed loop when every dot on its piece has two lines: fine only if the
    // loop holds every line.
    const piece = pieces(size, marks).find((p) => p.includes(e));
    const closed = piece.every((f) => ends[f].every((d) => linesOf(dotEdges[d], marks) === 2));
    if (closed && piece.length < marks.filter((m) => m === LINE).length) return { loop: true };
  }
  return null;
}

/**
 * The look-ahead step (Hard): imagine a line on an open edge (or a ✕), follow the simple steps
 * it forces, and if something breaks, the edge must be the other way.
 */
function lookAheadStep(clues, size, marks, visits = []) {
  for (const [value, opposite] of [[LINE, CROSS], [CROSS, LINE]]) {
    for (let e = 0; e < marks.length; e++) {
      if (marks[e] !== null) continue;
      const tried = marks.slice();
      tried[e] = value;
      let why = deadEndAt(clues, size, tried, e, visits);
      for (let k = 0; !why && k < 12; k++) {
        const step = simpleStep(clues, size, tried, visits);
        if (!step) break;
        tried[step.edge] = step.value;
        why = deadEndAt(clues, size, tried, step.edge, visits);
      }
      if (why) return { edge: e, value: opposite, rule: "ahead", tried: value, ...why };
    }
  }
  return null;
}

/** The next forced step on `marks`, or null if there is none. */
export function nextStep(clues, size, marks, { lookAhead = true, visits = [] } = {}) {
  return simpleStep(clues, size, marks, visits) ?? (lookAhead ? lookAheadStep(clues, size, marks, visits) : null);
}

/**
 * Solves by forced steps only. Returns { marks, solved, usedLookAhead }. When `solved` is true
 * the puzzle has exactly one answer.
 */
export function solveByLogic(clues, size, { lookAhead = true, visits = [] } = {}) {
  const marks = new Array(geometryOf(size).edgeCount).fill(null);
  let usedLookAhead = false;
  const rules = new Set();
  for (;;) {
    if (isSolved(clues, size, marks, visits)) break;
    const step = nextStep(clues, size, marks, { lookAhead, visits });
    if (!step) break;
    if (step.rule === "ahead") usedLookAhead = true;
    rules.add(step.rule);
    marks[step.edge] = step.value;
  }
  return { marks, solved: isSolved(clues, size, marks, visits), usedLookAhead, rules };
}

// ---------- Making puzzles ----------

/**
 * A random shape of squares: it grows from one square, never makes a hole, and never has two
 * squares touching only at a corner (which would make the loop touch itself). Its outline is
 * the loop. Returns a true for each square inside.
 */
function randomShape(size, fill, random) {
  const inside = new Array(size * size).fill(false);
  const at = (r, c) => r >= 0 && r < size && c >= 0 && c < size && inside[r * size + c];
  const start = randomInt(random, size * size);
  inside[start] = true;
  let count = 1;
  const target = Math.round(size * size * fill);
  // No 2×2 block with only a diagonal pair inside (or outside).
  const cornersOk = (r, c) => {
    for (const [dr, dc] of [[-1, -1], [-1, 0], [0, -1], [0, 0]]) {
      const a = at(r + dr, c + dc);
      const b = at(r + dr, c + dc + 1);
      const x = at(r + dr + 1, c + dc);
      const y = at(r + dr + 1, c + dc + 1);
      if (a === y && b === x && a !== b) return false;
    }
    return true;
  };
  // Every outside square must still reach the board's edge (no holes).
  const noHoles = () => {
    const seen = new Array(size * size).fill(false);
    const stack = [];
    for (let i = 0; i < size * size; i++) {
      const r = Math.floor(i / size);
      const c = i % size;
      if (!inside[i] && (r === 0 || c === 0 || r === size - 1 || c === size - 1)) { seen[i] = true; stack.push(i); }
    }
    while (stack.length) {
      const i = stack.pop();
      const r = Math.floor(i / size);
      const c = i % size;
      for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        const j = nr * size + nc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !inside[j] && !seen[j]) { seen[j] = true; stack.push(j); }
      }
    }
    return inside.every((v, i) => v || seen[i]);
  };
  for (let tries = 0; count < target && tries < size * size * 20; tries++) {
    const edge = [];
    for (let i = 0; i < size * size; i++) {
      if (inside[i]) continue;
      const r = Math.floor(i / size);
      const c = i % size;
      if (at(r - 1, c) || at(r + 1, c) || at(r, c - 1) || at(r, c + 1)) edge.push(i);
    }
    const i = edge[randomInt(random, edge.length)];
    inside[i] = true;
    if (cornersOk(Math.floor(i / size), i % size) && noHoles()) count++;
    else inside[i] = false;
  }
  return inside;
}

/** The loop around a shape: a mark for every edge (LINE where inside meets outside). */
function outline(size, inside) {
  const { edgeCount, sides } = geometryOf(size);
  const marks = new Array(edgeCount).fill(null);
  for (let e = 0; e < edgeCount; e++) {
    const ins = sides[e].filter((s) => inside[s]).length;
    if (ins === 1) marks[e] = LINE;
  }
  return marks;
}

/**
 * A new puzzle, the same every time for the same level and seed: { size, clues, solution },
 * where `solution` has a true for each edge of the loop. Easy and Medium need only the simple
 * steps; Hard needs the look-ahead step too.
 */
export function createLoop(level, seed) {
  const { size, fill, keep, ahead, mustAhead = ahead, visits: visitCount = 0 } = LOOP_LEVELS[level];
  const random = seededRandom(`loop-${level}-${seed}`);
  const { squareEdges, dotEdges } = geometryOf(size);
  let fallback = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const loop = outline(size, randomShape(size, fill, random));
    let clues = squareEdges.map((edges) => linesOf(edges, loop));
    if (clues.some((n) => n === 4)) continue;
    // The Twist's ringed dots: dots on the loop, picked at random, never two side by side.
    const visits = [];
    if (visitCount) {
      for (const d of shuffle(dotEdges.map((_, k) => k).filter((k) => linesOf(dotEdges[k], loop) === 2), random)) {
        if (visits.length === visitCount) break;
        if (dotEdges[d].some((e) => visits.some((v) => dotEdges[v].includes(e)))) continue;
        visits.push(d);
      }
      visits.sort((a, b) => a - b);
    }
    if (!solveByLogic(clues, size, { lookAhead: ahead, visits }).solved) continue;
    // Take numbers away in a random order while the solver can still finish.
    let left = clues.length;
    for (const s of shuffle(clues.map((_, k) => k), random)) {
      if (left <= keep * clues.length) break;
      const tried = clues.slice();
      tried[s] = null;
      if (solveByLogic(tried, size, { lookAhead: false, visits }).solved || (ahead && solveByLogic(tried, size, { visits }).solved)) {
        clues = tried;
        left--;
      }
    }
    const puzzle = { size, clues, solution: loop.map((m) => m === LINE), ...(visitCount ? { visits } : {}) };
    // The Twist's rings must matter: without them, the numbers alone don't settle the loop.
    const needsVisits = !visitCount || !solveByLogic(clues, size).solved;
    if (needsVisits && (!mustAhead || solveByLogic(clues, size, { visits }).usedLookAhead)) return puzzle;
    fallback ??= puzzle;
  }
  return fallback;
}

/**
 * The next hint for a game in progress: a wrong mark first ({ edge, wrong: true }), then the
 * next forced step on the player's board (see nextStep).
 */
export function nextLoopHint({ size, clues, marks, solution, visits = [] }) {
  const wrong = marks.findIndex((m, e) => (m === LINE && !solution[e]) || (m === CROSS && solution[e]));
  if (wrong !== -1) return { edge: wrong, value: solution[wrong] ? LINE : CROSS, wrong: true };
  return nextStep(clues, size, marks, { visits });
}
