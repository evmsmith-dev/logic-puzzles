// Kakuro: a crossword of numbers. Each white square takes a number from 1 to 9. A clue on a
// dark square gives the total of the run of white squares to its right (across) or below it
// (down), and no number repeats within a run.
//
// `clues` is a flat array, row by row: null for a white square, or { across, down } for a dark
// square (either total may be null). `values` holds the numbers on white squares (0 = empty).
// Puzzles are made from a seed: dark squares are scattered with a turn-around symmetry, the
// white squares are filled with random numbers, the totals are worked out, and the board is
// kept only if a solver that places only numbers that are forced can finish it. So every
// puzzle has exactly one answer, and following the hints always solves it.
import { seededRandom, shuffle } from "../lib/random.js";

// `size` counts the clue row and column. `rules` is how far the solver may go when a puzzle is
// made: "cross" (a square's across and down runs leave one number) and "only" (a run needs a
// number only one square can take). Hints can also use "deep" (a run's other squares are
// pinned down by their own runs), which sometimes gives a shorter reason. Hard is bigger, with
// longer runs, and leans on "only" more. `hide`: the Twist hides this many totals (shown as ?;
// a hidden total is 0 here) while its numbers are worked out, then up to `hideMore` more that
// the solver turns out not to need.
export const KAKURO_LEVELS = {
  easy: { size: 6, dark: 0.12, rules: ["cross"], needs: null },
  medium: { size: 7, dark: 0.14, rules: ["cross", "only"], needs: "only" },
  hard: { size: 8, dark: 0.16, rules: ["cross", "only"], needs: "only" },
  twist: { size: 7, dark: 0.14, rules: ["cross", "only"], needs: null, hide: 3, hideMore: 2 },
};

const bits = (mask) => {
  const out = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) out.push(d);
  return out;
};
const count = (mask) => bits(mask).length;
export const digitsOf = bits;

// Every set of different numbers 1–9 as a bit mask, by how many numbers it has and their total.
const COMBOS = new Map();
for (let mask = 2; mask < 1024; mask += 2) {
  const ds = bits(mask);
  const key = `${ds.length}:${ds.reduce((a, b) => a + b, 0)}`;
  if (!COMBOS.has(key)) COMBOS.set(key, []);
  COMBOS.get(key).push(mask);
}
// Every set of `length` different numbers, for a hidden total (any total will do).
const ANY = Array.from({ length: 10 }, (_, length) => [...COMBOS.entries()].filter(([key]) => key.startsWith(`${length}:`)).flatMap(([, masks]) => masks));
/** The ways to make `sum` from `length` different numbers, as bit masks (any sum for a hidden total, 0). */
export const combos = (length, sum) => (sum ? COMBOS.get(`${length}:${sum}`) ?? [] : ANY[length] ?? []);
// The same as tables, for the quick solver used while making puzzles.
const COUNT = Array.from({ length: 1024 }, (_, mask) => bits(mask).length);
const BITS = Array.from({ length: 1024 }, (_, mask) => bits(mask));
const WAYS = Array.from({ length: 10 }, (_, length) => Array.from({ length: 46 }, (_, sum) => combos(length, sum)));

const RUNS = new WeakMap(); // by clues array (never changed)
/**
 * The runs of white squares: [{ dir, sum, clue, cells }], and for each white square the two
 * runs it's in (`of[i] = [across, down]`, as indexes into the list).
 */
export function runsOf(clues, size) {
  if (RUNS.has(clues)) return RUNS.get(clues);
  const runs = [];
  const of = clues.map(() => [-1, -1]);
  clues.forEach((clue, i) => {
    if (!clue) return;
    for (const [dir, step, k] of [["across", 1, 0], ["down", size, 1]]) {
      const sum = clue[dir];
      if (sum == null) continue;
      const cells = [];
      for (let j = i + step; j < clues.length && !clues[j] && (dir === "down" || Math.floor(j / size) === Math.floor(i / size)); j += step) cells.push(j);
      for (const j of cells) of[j][k] = runs.length;
      runs.push({ dir, sum, clue: i, cells });
    }
  });
  const result = { runs, of };
  RUNS.set(clues, result);
  return result;
}

/** White squares whose number repeats in one of its runs (shown in red). */
export function clashingSquares(clues, size, values) {
  const { runs } = runsOf(clues, size);
  const bad = new Set();
  for (const run of runs) {
    for (const a of run.cells) for (const b of run.cells) if (a !== b && values[a] && values[a] === values[b]) bad.add(a);
  }
  return bad;
}

/** A run whose squares are all filled but don't add up, or that already go over (for red clues). */
export function runIsWrong(run, values) {
  const filled = run.cells.filter((i) => values[i]);
  const total = filled.reduce((sum, i) => sum + values[i], 0);
  if (!run.sum) return false; // a hidden total
  return total > run.sum || (filled.length === run.cells.length && total !== run.sum);
}

/** Every white square filled, no repeats in a run, and every run adding up to its clue. */
export function isSolved(clues, size, values) {
  const { runs } = runsOf(clues, size);
  return runs.every((run) => {
    const seen = new Set();
    let total = 0;
    for (const i of run.cells) {
      if (!values[i] || seen.has(values[i])) return false;
      seen.add(values[i]);
      total += values[i];
    }
    return !run.sum || total === run.sum;
  });
}

// ---------- Steps a player can take ----------

const placedMask = (run, values) => run.cells.reduce((mask, i) => (values[i] ? mask | (1 << values[i]) : mask), 0);
const placedSum = (run, values) => run.cells.reduce((sum, i) => sum + values[i], 0);

/** The ways to finish a run: number sets that keep the numbers already in it. */
function waysFor(run, values) {
  const have = placedMask(run, values);
  return combos(run.cells.length, run.sum).filter((mask) => (mask & have) === have && count(have) === run.cells.filter((i) => values[i]).length);
}

/** The numbers a run's open squares could still be (from its total alone): a mask. */
function runOptions(run, values) {
  const have = placedMask(run, values);
  return waysFor(run, values).reduce((mask, way) => mask | (way & ~have), 0);
}

/** What each square could be, judging by its two runs' totals alone. */
function crossOptions(clues, size, values) {
  const { runs, of } = runsOf(clues, size);
  const options = runs.map((run) => runOptions(run, values));
  return clues.map((clue, i) => (clue || values[i] ? 0 : options[of[i][0]] & options[of[i][1]]));
}

/**
 * The numbers each open square of a run can take when the other open squares must also get
 * numbers they can be (`allowed`): a list of masks, by position in the run.
 */
function deepOptions(run, values, allowed) {
  const have = placedMask(run, values);
  const open = run.cells.filter((i) => !values[i]);
  const result = open.map(() => 0);
  const n = open.length;
  for (const way of waysFor(run, values)) {
    const need = way & ~have;
    // reach[k]: the sets of numbers the first k open squares can use up; back[k]: the sets from
    // which the squares from k on can still be finished. A square can take a number when
    // some reachable set without it, plus it, can still be finished.
    const reach = Array.from({ length: n + 1 }, () => new Set());
    reach[0].add(0);
    for (let k = 0; k < n; k++) {
      for (const used of reach[k]) for (const d of bits(need & allowed[open[k]] & ~used)) reach[k + 1].add(used | (1 << d));
    }
    if (!reach[n].has(need)) continue;
    const back = Array.from({ length: n + 1 }, () => new Set());
    back[n].add(need);
    for (let k = n - 1; k >= 0; k--) {
      for (const used of reach[k]) {
        for (const d of bits(need & allowed[open[k]] & ~used)) {
          if (back[k + 1].has(used | (1 << d))) {
            back[k].add(used);
            result[k] |= 1 << d;
          }
        }
      }
    }
  }
  return new Map(open.map((i, p) => [i, result[p]]));
}

/**
 * The next square whose number is forced, as { cell, digit, rule, ... }:
 *   cross: its across and down totals leave just one number ({ across, down } are the runs);
 *   only:  a run needs a number (every way to make its total uses it) and only this square can
 *          take it ({ run });
 *   deep:  the other open squares in a run can only be certain numbers (because of their own
 *          runs), which leaves one number here ({ run, others }).
 */
export function nextPlacement(clues, size, values, { rules = ["cross", "only", "deep"], cache = null } = {}) {
  const { runs, of } = runsOf(clues, size);
  const cross = crossOptions(clues, size, values);
  for (let i = 0; i < clues.length; i++) {
    if (!clues[i] && !values[i] && count(cross[i]) === 1) {
      return { cell: i, digit: bits(cross[i])[0], rule: "cross", across: runs[of[i][0]], down: runs[of[i][1]] };
    }
  }
  if (rules.includes("only")) {
    for (const run of runs) {
      const have = placedMask(run, values);
      const ways = waysFor(run, values);
      if (!ways.length) continue;
      const needed = ways.reduce((mask, way) => mask & way, 1022) & ~have;
      for (const d of bits(needed)) {
        const spots = run.cells.filter((i) => !values[i] && cross[i] & (1 << d));
        if (spots.length === 1) return { cell: spots[0], digit: d, rule: "only", run };
      }
    }
  }
  if (rules.includes("deep")) {
    for (const [k, run] of runs.entries()) {
      // A run's answer only changes when its own squares do, so a solve remembers them.
      const key = cache && `${k}:${run.cells.map((i) => `${values[i]}.${cross[i]}`).join()}`;
      let deep = cache?.get(key);
      if (!deep) {
        deep = deepOptions(run, values, cross);
        cache?.set(key, deep);
      }
      for (const [i, mask] of deep) {
        const left = mask & cross[i];
        if (count(left) === 1 && count(cross[i]) > 1) {
          const others = run.cells.filter((j) => j !== i && !values[j]);
          return { cell: i, digit: bits(left)[0], rule: "deep", run, others, allowed: others.reduce((m, j) => m | cross[j], 0) };
        }
      }
    }
  }
  return null;
}

/**
 * Solves by forced placements only. Returns { values, solved, rules } (`rules`: the steps
 * used). When `solved` is true the puzzle has exactly one answer.
 */
export function solveByLogic(clues, size, options) {
  options = { ...options, cache: new Map() };
  const values = clues.map(() => 0);
  const used = new Set();
  for (;;) {
    // Every square the across-and-down step settles at once (quicker than one at a time).
    const cross = crossOptions(clues, size, values);
    let placed = false;
    cross.forEach((mask, i) => {
      if (mask && count(mask) === 1) {
        values[i] = bits(mask)[0];
        placed = true;
      }
    });
    if (placed) {
      used.add("cross");
      continue;
    }
    const step = nextPlacement(clues, size, values, options);
    if (!step) break;
    used.add(step.rule);
    values[step.cell] = step.digit;
  }
  return { values, solved: isSolved(clues, size, values), rules: used };
}

// ---------- Making puzzles ----------

/** Dark squares for a board: the clue row and column, plus some scattered with symmetry. */
function randomLayout(size, density, random) {
  const dark = new Array(size * size).fill(false);
  for (let i = 0; i < size; i++) {
    dark[i] = true;
    dark[i * size] = true;
  }
  const twin = (r, c) => (size - r) * size + (size - c); // turned round the middle of the white area
  for (let r = 1; r < size; r++) {
    for (let c = 1; c < size; c++) {
      const i = r * size + c;
      if (i > twin(r, c)) continue;
      if (random() < density) dark[i] = dark[twin(r, c)] = true;
    }
  }
  // No run of a single square: darken any white square alone in its row or column (and its twin).
  for (let changed = true; changed;) {
    changed = false;
    for (let r = 1; r < size; r++) {
      for (let c = 1; c < size; c++) {
        const i = r * size + c;
        if (dark[i]) continue;
        const across = (c > 1 && !dark[i - 1]) || (c < size - 1 && !dark[i + 1]);
        const down = (r > 1 && !dark[i - size]) || (r < size - 1 && !dark[i + size]);
        if (!across || !down) {
          dark[i] = dark[twin(r, c)] = true;
          changed = true;
        }
      }
    }
  }
  const whites = dark.flatMap((d, i) => (d ? [] : [i]));
  if (whites.length < (size - 1) * (size - 1) * 0.5) return null;
  // All white squares must join up.
  const seen = new Set([whites[0]]);
  const queue = [whites[0]];
  while (queue.length) {
    const i = queue.pop();
    for (const j of [i - 1, i + 1, i - size, i + size]) {
      if (j < 0 || j >= dark.length || dark[j] || seen.has(j) || (Math.abs(j - i) === 1 && Math.floor(j / size) !== Math.floor(i / size))) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  return seen.size === whites.length ? dark : null;
}

/** Random numbers for the white squares, none repeated in a row or column run, or null. */
function randomFill(dark, size, random) {
  const values = dark.map(() => 0);
  const whites = dark.flatMap((d, i) => (d ? [] : [i]));
  const runOf = (i, step) => {
    const cells = [];
    for (let j = i - step; j >= 0 && !dark[j] && (step === size || Math.floor(j / size) === Math.floor(i / size)); j -= step) cells.push(j);
    for (let j = i + step; j < dark.length && !dark[j] && (step === size || Math.floor(j / size) === Math.floor(i / size)); j += step) cells.push(j);
    return cells;
  };
  const peers = whites.map((i) => [...runOf(i, 1), ...runOf(i, size)]);
  let budget = 20000;
  const fill = (k) => {
    if (k === whites.length) return true;
    if (--budget < 0) return false;
    const i = whites[k];
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], random)) {
      if (peers[k].some((j) => values[j] === d)) continue;
      values[i] = d;
      if (fill(k + 1)) return true;
    }
    values[i] = 0;
    return false;
  };
  return fill(0) ? values : null;
}

/** The clue squares for a filled board. */
function cluesFor(dark, size, values) {
  return dark.map((d, i) => {
    if (!d) return null;
    const total = (step) => {
      let sum = 0;
      for (let j = i + step; j < dark.length && !dark[j] && (step === size || Math.floor(j / size) === Math.floor(i / size)); j += step) sum += values[j];
      return sum || null;
    };
    return { across: i % size < size - 1 ? total(1) : null, down: total(size) };
  });
}

/**
 * The solver again (the across-and-down and only-square steps), made quick for trying many
 * totals on one layout: `shape` is the layout's runs, `sums` their totals. Returns how many
 * squares it fills, whether it finishes, and the numbers it found.
 */
function quickSolve(shape, sums, useOnly) {
  const { runs, of, whites } = shape;
  const values = new Int8Array(of.length);
  const opt = new Int32Array(runs.length);
  const need = new Int32Array(runs.length);
  let filled = 0;
  for (;;) {
    for (let r = 0; r < runs.length; r++) {
      const cells = runs[r];
      let have = 0;
      let placed = 0;
      for (const i of cells) if (values[i]) { have |= 1 << values[i]; placed++; }
      let any = 0;
      let all = 1022;
      for (const way of WAYS[cells.length][sums[r]]) {
        if ((way & have) !== have || COUNT[have] !== placed) continue;
        any |= way;
        all &= way;
      }
      opt[r] = any & ~have;
      need[r] = any ? all & ~have : 0;
    }
    let placed = false;
    for (const i of whites) {
      if (values[i]) continue;
      const mask = opt[of[i][0]] & opt[of[i][1]];
      if (COUNT[mask] === 1) {
        values[i] = BITS[mask][0];
        filled++;
        placed = true;
      }
    }
    if (placed) continue;
    if (useOnly) {
      for (let r = 0; r < runs.length && !placed; r++) {
        for (const d of BITS[need[r]]) {
          let spot = -1;
          let spots = 0;
          for (const i of runs[r]) {
            if (!values[i] && opt[of[i][0]] & opt[of[i][1]] & (1 << d)) { spot = i; spots++; }
          }
          if (spots === 1) {
            values[spot] = d;
            filled++;
            placed = true;
            break;
          }
        }
      }
    }
    if (!placed) break;
  }
  return { filled, solved: filled === whites.length, values };
}

/** A layout's runs, for quickSolve: cells of each run, each square's two runs, white squares. */
function shapeOf(dark, size) {
  const runs = [];
  const clueOf = []; // each run's dark square and direction
  const dirOf = [];
  const of = dark.map(() => [0, 0]);
  dark.forEach((d, i) => {
    if (!d) return;
    for (const [step, k] of [[1, 0], [size, 1]]) {
      const cells = [];
      for (let j = i + step; j < dark.length && !dark[j] && (step === size || Math.floor(j / size) === Math.floor(i / size)); j += step) cells.push(j);
      if (!cells.length) continue;
      for (const j of cells) of[j][k] = runs.length;
      runs.push(cells);
      clueOf.push(i);
      dirOf.push(k ? "down" : "across");
    }
  });
  return { runs, of, clueOf, dirOf, whites: dark.flatMap((d, i) => (d ? [] : [i])) };
}

/**
 * The Twist's hidden totals: `count` runs picked at random (by their index in the layout's
 * runs), never both totals of one dark square.
 */
function hiddenRuns(dark, size, count, random) {
  const { runs, of, clueOf } = shapeOf(dark, size);
  const hidden = new Set();
  // Runs whose squares cross only short runs come first: those pin their numbers down well.
  const crossing = (k) => Math.max(...runs[k].flatMap((i) => of[i].filter((r) => r !== k).map((r) => runs[r].length)));
  const order = shuffle(runs.map((_, n) => n), random).map((k) => [k, crossing(k)]).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  for (const k of order) {
    if (hidden.size === count) break;
    if ([...hidden].some((h) => clueOf[h] === clueOf[k])) continue;
    hidden.add(k);
  }
  return hidden;
}

/**
 * The Twist again: once the numbers are settled, hides up to `count` more totals the solver can
 * do without, one at a time in a random order. Returns the clues.
 */
function hideUnneeded(dark, size, { clues, values }, hidden, count, rules, random) {
  const shape = shapeOf(dark, size);
  const useOnly = rules.includes("only");
  const sums = shape.runs.map((cells, k) => (hidden.has(k) ? 0 : cells.reduce((sum, i) => sum + values[i], 0)));
  let added = 0;
  for (const k of shuffle(shape.runs.map((_, n) => n), random)) {
    if (added === count) break;
    if (hidden.has(k) || [...hidden].some((h) => shape.clueOf[h] === shape.clueOf[k])) continue;
    const tried = sums.slice();
    tried[k] = 0;
    if (!quickSolve(shape, tried, useOnly).solved) continue;
    sums[k] = 0;
    hidden.add(k);
    added++;
  }
  if (!added) return clues;
  const result = clues.map((clue) => clue && { ...clue });
  for (const k of hidden) result[shape.clueOf[k]][shape.dirOf[k]] = 0;
  return solveByLogic(result, size, { rules }).solved ? result : clues;
}

/**
 * Random numbers rarely make a puzzle logic alone can finish, so this changes them a square at
 * a time: it picks a square the solver couldn't fill and tries every number there (that doesn't
 * repeat in its runs), keeping the one that lets the solver fill the most. Runs in `hidden` (the
 * Twist's) have no total. Returns the clues, numbers and steps used once a solve finishes, or null.
 */
function improve(dark, size, values, rules, random, hidden = new Set(), rounds = 300) {
  const shape = shapeOf(dark, size);
  const useOnly = rules.includes("only");
  const sumsOf = (vals) => shape.runs.map((cells, k) => (hidden.has(k) ? 0 : cells.reduce((sum, i) => sum + vals[i], 0)));
  let sums = sumsOf(values);
  let best = quickSolve(shape, sums, useOnly);
  for (let round = 0; round < rounds && !best.solved; round++) {
    const stuck = shape.whites.filter((i) => !best.values[i]);
    const i = stuck[Math.floor(random() * stuck.length)];
    const [a, b] = shape.of[i];
    const peers = [...shape.runs[a], ...shape.runs[b]];
    let choice = null;
    for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], random)) {
      if (peers.some((j) => values[j] === d)) continue;
      const triedSums = sums.slice();
      if (!hidden.has(a)) triedSums[a] += d - values[i];
      if (!hidden.has(b)) triedSums[b] += d - values[i];
      const result = quickSolve(shape, triedSums, useOnly);
      if (result.filled > (choice?.result.filled ?? best.filled - 1)) choice = { d, triedSums, result };
    }
    if (!choice) continue;
    values = values.slice();
    values[i] = choice.d;
    sums = choice.triedSums;
    best = choice.result;
  }
  if (!best.solved) return null;
  const clues = cluesFor(dark, size, values);
  for (const k of hidden) clues[shape.clueOf[k]][shape.dirOf[k]] = 0;
  const logic = solveByLogic(clues, size, { rules });
  return logic.solved ? { clues, values, rules: logic.rules } : null;
}

/**
 * A new puzzle, the same every time for the same level and seed: { size, clues, solution }.
 * Easy needs only the across-and-down step; Medium and Hard also a number only one square can
 * take.
 */
export function createKakuro(level, seed) {
  const { size, dark: density, rules, needs, hide = 0, hideMore = 0 } = KAKURO_LEVELS[level];
  const random = seededRandom(`kakuro-${level}-${seed}`);
  let fallback = null;
  for (let attempt = 0; attempt < 1000; attempt++) {
    const dark = randomLayout(size, density, random);
    if (!dark) continue;
    const start = randomFill(dark, size, random);
    if (!start) continue;
    const hidden = hide ? hiddenRuns(dark, size, hide, random) : new Set();
    const made = improve(dark, size, start, rules, random, hidden);
    if (!made) continue;
    if (hideMore) made.clues = hideUnneeded(dark, size, made, hidden, hideMore, rules, random);
    const puzzle = { size, clues: made.clues, solution: made.values };
    if (!needs || made.rules.has(needs)) return puzzle;
    fallback ??= puzzle;
  }
  return fallback;
}

/**
 * The next hint for a game in progress: a wrong number first ({ cell, digit, wrong: true }),
 * then the next forced placement on the player's board (see nextPlacement).
 */
export function nextKakuroHint({ size, clues, values, solution }) {
  const wrong = values.findIndex((v, i) => v && v !== solution[i]);
  if (wrong !== -1) return { cell: wrong, digit: solution[wrong], wrong: true };
  return nextPlacement(clues, size, values);
}

/** For hint words: what's left of a run's total and how many squares are open. */
export function runLeft(run, values) {
  return { sum: run.sum - placedSum(run, values), open: run.cells.filter((i) => !values[i]).length, options: bits(runOptions(run, values)) };
}
