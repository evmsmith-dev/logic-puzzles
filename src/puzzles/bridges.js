// Bridges: connect the islands with bridges so each island has as many bridges as its number.
// Bridges run straight across or up and down, never cross, at most two join the same pair, and
// in the end every island is linked into one group.
//
// A board is a size×size grid. `islands` lists { cell, need }; `links` lists every pair of
// islands that face each other with nothing in between, as { a, b, path } (island numbers and
// the squares between them). A game keeps one count per link: 0, 1 or 2 bridges.
//
// Puzzles are made from a seed by growing a random connected set of islands and bridges, then
// keeping only puzzles the hint solver can finish alone, which proves there's one answer.
import { randomInt, seededRandom } from "../lib/random.js";

export const BRIDGES_LEVELS = {
  easy: { size: 7, islands: 9, ahead: false },
  medium: { size: 9, islands: 14, ahead: false },
  hard: { size: 11, islands: 22, ahead: true }, // may need the "only way out" step
};

/** Every pair of islands that face each other with only water between: { a, b, path }. */
export function linksOf(size, islands) {
  const at = new Map(islands.map((island, k) => [island.cell, k]));
  const links = [];
  islands.forEach(({ cell }, a) => {
    const row = Math.floor(cell / size);
    for (const [step, ok] of [[1, (c) => Math.floor(c / size) === row], [size, (c) => c < size * size]]) {
      const path = [];
      for (let c = cell + step; ok(c); c += step) {
        if (at.has(c)) {
          if (path.length) links.push({ a, b: at.get(c), path });
          break;
        }
        path.push(c);
      }
    }
  });
  return links;
}

/** For each link, the links that would cross it. */
export function crossingsOf(links) {
  const owner = new Map();
  links.forEach((link, k) => link.path.forEach((c) => owner.set(c, [...(owner.get(c) ?? []), k])));
  return links.map((link, k) => [...new Set(link.path.flatMap((c) => owner.get(c)).filter((j) => j !== k))]);
}

/** The bridges touching each island. */
export function bridgeTotals(islands, links, counts) {
  const totals = islands.map(() => 0);
  links.forEach(({ a, b }, k) => {
    totals[a] += counts[k];
    totals[b] += counts[k];
  });
  return totals;
}

/** Island groups joined by bridges: a group number for each island. */
export function groupsOf(islands, links, counts) {
  const group = islands.map((_, k) => k);
  const find = (k) => (group[k] === k ? k : (group[k] = find(group[k])));
  links.forEach(({ a, b }, k) => {
    if (counts[k]) group[find(a)] = find(b);
  });
  return islands.map((_, k) => find(k));
}

export function isSolved(islands, links, counts) {
  const totals = bridgeTotals(islands, links, counts);
  if (!islands.every((island, k) => totals[k] === island.need)) return false;
  return new Set(groupsOf(islands, links, counts)).size === 1;
}

// ---------- Solving ----------

/**
 * How many more bridges each link could still take, given `counts` (taken as certain) and the
 * crossings: 0 when it would cross a bridge, or when either island is already full.
 */
function roomOf(islands, links, crossings, counts) {
  const totals = bridgeTotals(islands, links, counts);
  return links.map(({ a, b }, k) => {
    if (crossings[k].some((j) => counts[j] > 0)) return 0;
    return Math.max(0, Math.min(2 - counts[k], islands[a].need - totals[a], islands[b].need - totals[b]));
  });
}

/**
 * The next forced bridge, as { link, island, rule, ... } (one more bridge on `link`), or null:
 *   room:   an island needs all the bridges its free neighbors can still take, or so many that a
 *           neighbor must get at least one more;
 *   ahead:  (Hard) a group of islands has only one way left to reach the rest.
 * Before the room step, links that would cut a pair of islands off are ruled out: two 1s can't
 * join, and two 2s can't take a double bridge (unless they're the only islands).
 */
export function nextBridge(state, { ahead = true } = {}) {
  const { islands, links, crossings, counts } = state;
  const room = roomOf(islands, links, crossings, counts);
  if (islands.length > 2) {
    links.forEach(({ a, b }, k) => {
      const [x, y] = [islands[a].need, islands[b].need];
      if (x === 1 && y === 1) room[k] = 0;
      if (x === 2 && y === 2) room[k] = Math.min(room[k], 1 - counts[k]);
    });
  }
  const totals = bridgeTotals(islands, links, counts);
  for (let i = 0; i < islands.length; i++) {
    const left = islands[i].need - totals[i];
    if (left <= 0) continue;
    const mine = links.map((link, k) => k).filter((k) => links[k].a === i || links[k].b === i);
    const free = mine.reduce((sum, k) => sum + room[k], 0);
    for (const k of mine) {
      // Even with every other neighbor full, this link must still take one more.
      if (room[k] > 0 && left > free - room[k]) return { link: k, island: i, rule: "room", left, rest: free - room[k] };
    }
  }
  if (!ahead) return null;
  const group = groupsOf(islands, links, counts);
  if (new Set(group).size === 1) return null;
  const members = new Map();
  group.forEach((g, k) => members.set(g, [...(members.get(g) ?? []), k]));
  for (const [g, list] of members) {
    const ways = links.map((link, k) => k).filter((k) => room[k] > 0 && (group[links[k].a] === g) !== (group[links[k].b] === g));
    if (ways.length === 1 && !counts[ways[0]]) return { link: ways[0], island: list[0], rule: "ahead", group: list };
  }
  return null;
}

/** Solves by forced steps only: { counts, solved, usedAhead }. Solved means one answer. */
export function solveByLogic(state, { ahead = true } = {}) {
  let counts = state.counts.slice();
  let usedAhead = false;
  for (let n = 0; n < 400; n++) {
    const step = nextBridge({ ...state, counts }, { ahead });
    if (!step) break;
    if (step.rule === "ahead") usedAhead = true;
    counts = counts.map((c, k) => (k === step.link ? c + 1 : c));
  }
  return { counts, solved: isSolved(state.islands, state.links, counts), usedAhead };
}

// ---------- Making puzzles ----------

/** Grows a random connected set of islands and bridges on the grid. */
function grow(size, target, random, loops) {
  const used = new Set(); // squares with an island or a bridge
  const islandAt = new Map(); // cell → island number
  const islands = [];
  const bridges = []; // { a, b, count }
  const addIsland = (cell) => {
    islandAt.set(cell, islands.length);
    islands.push({ cell });
    used.add(cell);
  };
  const near = (cell) => [-1, 1, -size, size].some((d) => {
    const c = cell + d;
    if (c < 0 || c >= size * size) return false;
    if (Math.abs(d) === 1 && Math.floor(c / size) !== Math.floor(cell / size)) return false;
    return islandAt.has(c);
  });
  addIsland(randomInt(random, size) * size + randomInt(random, size));
  for (let tries = 0; islands.length < target && tries < target * 60; tries++) {
    const from = islands[randomInt(random, islands.length)].cell;
    const [dr, dc] = [[0, 1], [0, -1], [1, 0], [-1, 0]][randomInt(random, 4)];
    const length = 2 + randomInt(random, Math.max(1, Math.floor(size / 2)));
    const r0 = Math.floor(from / size);
    const c0 = from % size;
    const r = r0 + dr * length;
    const c = c0 + dc * length;
    if (r < 0 || c < 0 || r >= size || c >= size) continue;
    const to = r * size + c;
    const path = Array.from({ length: length - 1 }, (_, k) => (r0 + dr * (k + 1)) * size + c0 + dc * (k + 1));
    if (path.some((p) => used.has(p))) continue;
    // Now and then, join two islands already there, making a loop: loops make harder puzzles.
    if (islandAt.has(to)) {
      const [a, b] = [islandAt.get(from), islandAt.get(to)];
      if (loops && random() < 0.5 && !bridges.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))) {
        path.forEach((p) => used.add(p));
        bridges.push({ a, b, count: random() < 0.4 ? 2 : 1 });
      }
      continue;
    }
    if (used.has(to) || near(to)) continue;
    addIsland(to);
    path.forEach((p) => used.add(p));
    bridges.push({ a: islandAt.get(from), b: islandAt.get(to), count: random() < 0.4 ? 2 : 1 });
  }
  return { islands, bridges };
}

/**
 * A new puzzle, the same every time for the same level and seed:
 * { size, islands: [{ cell, need }], links, crossings, solution } (solution: a count per link).
 */
export function createBridges(level, seed) {
  const { size, islands: target, ahead } = BRIDGES_LEVELS[level];
  const random = seededRandom(`bridges-${level}-${seed}`);
  let fallback = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const grown = grow(size, target, random, ahead);
    if (grown.islands.length < target) continue;
    // Island numbers go in reading order, so the board reads the same for everyone.
    const order = grown.islands.map((island, k) => k).sort((x, y) => grown.islands[x].cell - grown.islands[y].cell);
    const renumber = new Map(order.map((k, n) => [k, n]));
    const islands = order.map((k) => ({ cell: grown.islands[k].cell, need: 0 }));
    for (const { a, b, count } of grown.bridges) {
      islands[renumber.get(a)].need += count;
      islands[renumber.get(b)].need += count;
    }
    const links = linksOf(size, islands);
    const crossings = crossingsOf(links);
    const solution = links.map(() => 0);
    for (const { a, b, count } of grown.bridges) {
      const k = links.findIndex((link) => (link.a === renumber.get(a) && link.b === renumber.get(b)) || (link.b === renumber.get(a) && link.a === renumber.get(b)));
      solution[k] = count;
    }
    const puzzle = { size, islands, links, crossings, solution };
    const logic = solveByLogic({ ...puzzle, counts: links.map(() => 0) }, { ahead });
    if (!logic.solved || logic.counts.join() !== solution.join()) continue;
    if (!ahead || logic.usedAhead) return puzzle;
    fallback ??= puzzle;
  }
  return fallback;
}

/**
 * The next hint for a game in progress: a link with too many bridges first
 * ({ link, wrong: true }), then the next forced bridge (see nextBridge).
 */
export function nextBridgesHint(state) {
  const wrong = state.counts.findIndex((c, k) => c > state.solution[k]);
  if (wrong !== -1) return { link: wrong, wrong: true };
  return nextBridge(state);
}


