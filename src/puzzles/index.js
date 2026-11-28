// The puzzles in the app. Each one describes itself for Home and How to Play, makes new
// puzzles from a seed, and applies taps. `grid` gives the board's columns and rows, and
// `look` how its squares sit (the gap between them, the biggest and smallest a square may be).
// `feel` picks the sound and vibration for a move. Everything here is plain data in, plain data
// out, so a game in progress can be saved as JSON and restored after the app closes.
import { LIGHTS_OUT_LEVELS, createLightsOut, isSolved as lightsOff, press, solve } from "./lights-out.js";
import { MINESWEEPER_LEVELS, provedSafe, around, createMinesweeper, isCleared, open } from "./minesweeper.js";
import { PEG_LEVELS, applyJump, createPegJump, fullBoard, goodJump, has, holeCount, legalJumps, pegsLeft, rating, rowCol } from "./peg-jump.js";
import { AUTO_CROSS, CROSS, QUEEN, QUEENS_LEVELS, clashingQueens, createQueens, isSolved as queensPlaced, nextMark, solveByLogic, withAutoCrosses } from "./queens.js";
import { SLIDING_LEVELS, createSlidingTiles, nextStep, isSolved as tilesInOrder, slide, solveSmall } from "./sliding-tiles.js";

export const LEVELS = ["easy", "medium", "hard"];
export const LEVEL_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard" };
export const DAILY_LEVEL = "medium";

const lightsOut = {
  id: "lights-out",
  name: "Lights Out",
  emoji: "💡",
  tagline: "Turn every light off",
  sizes: Object.fromEntries(Object.entries(LIGHTS_OUT_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "Tap a light to flip it and the lights above, below, left and right of it.",
    "Lit squares turn off, and dark squares turn on.",
    "Turn every light off to win. Try to do it in the fewest taps!",
  ],
  create(level, seed) {
    const { size, board, par } = createLightsOut(level, seed);
    return { size, start: board, board, par };
  },
  restart: (state) => ({ ...state, board: state.start }),
  tap(state, index) {
    return { state: { ...state, board: press(state.board, state.size, index) }, moved: 1 };
  },
  isWon: (state) => lightsOff(state.board),
  hint: (state) => solve(state.board, state.size)?.[0] ?? null,
  feel: (before, after, index) => ({ sound: "light", haptic: "tap", detail: { row: Math.floor(index / after.size) } }),
  grid: (state) => [state.size, state.size],
  look: { gap: 8, cap: 110 },
};

const slidingTiles = {
  id: "sliding-tiles",
  name: "Sliding Tiles",
  emoji: "🔢",
  tagline: "Put the numbers in order",
  sizes: Object.fromEntries(Object.entries(SLIDING_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "Tap a tile next to the empty space to slide it in.",
    "Tap a tile further along the same row or column to slide the whole line at once.",
    "Put the tiles in order — 1, 2, 3… — with the space in the bottom-right corner.",
  ],
  create(level, seed) {
    const { size, board, par } = createSlidingTiles(level, seed);
    return { size, start: board, board, par };
  },
  restart: (state) => ({ ...state, board: state.start }),
  tap(state, index) {
    const { board, moved } = slide(state.board, state.size, index);
    return { state: { ...state, board }, moved };
  },
  isWon: (state) => tilesInOrder(state.board),
  // On 3×3 the hint follows the shortest solution; on bigger boards it works row by row (see
  // nextStep in sliding-tiles.js).
  hint: (state) => (state.size === 3 ? solveSmall(state.board)?.[0] : nextStep(state.board, state.size)?.tap) ?? null,
  hintText(state) {
    if (state.size === 3) return "Slide the glowing tile.";
    const step = nextStep(state.board, state.size);
    if (!step) return "Slide the glowing tile.";
    const { tiles } = step;
    if (tiles.length > 2) return "Last corner: slide the glowing tile.";
    const what = tiles.length === 1 ? `tile ${tiles[0]}` : `tiles ${tiles[0]} and ${tiles[1]} together`;
    return `Getting ${what} into place — slide the glowing tile.`;
  },
  feel: () => ({ sound: "slide", haptic: "tap" }),
  grid: (state) => [state.size, state.size],
  look: { gap: 8, cap: 110 },
};

const minesweeper = {
  id: "minesweeper",
  name: "Minesweeper",
  emoji: "💣",
  tagline: "Clear the field — no guessing needed",
  sizes: Object.fromEntries(Object.entries(MINESWEEPER_LEVELS).map(([level, { cols, rows, mines }]) => [level, `${cols}×${rows} · ${mines} mines`])),
  rules: [
    "Each number tells you how many mines touch that square (including corners).",
    "Tap a square to dig it. Switch to 🚩 Flag (or press and hold) to mark a mine.",
    "Tap a number whose mines are all flagged to dig the squares around it.",
    "Every board can be solved by logic alone — you never need to guess.",
  ],
  create(level, seed) {
    const { cols, rows, mines, counts, revealed } = createMinesweeper(level, seed);
    return { cols, rows, mines, counts, start: revealed, revealed, flags: mines.map(() => false), exploded: null, par: null };
  },
  restart: (state) => ({ ...state, revealed: state.start, flags: state.mines.map(() => false), exploded: null }),
  tap(state, index, { flagMode = false } = {}) {
    const { cols, rows, mines, counts } = state;
    if (state.revealed[index]) {
      // Tapping an open number whose mines are all flagged digs everything else around it.
      const neighbors = around(cols, rows, index);
      const flagged = neighbors.filter((cell) => state.flags[cell]).length;
      const toDig = neighbors.filter((cell) => !state.flags[cell] && !state.revealed[cell]);
      if (counts[index] === 0 || flagged !== counts[index] || !toDig.length) return { state, moved: 0 };
      const hit = toDig.find((cell) => mines[cell]);
      if (hit !== undefined) return { state: { ...state, exploded: hit }, moved: 1 };
      let revealed = state.revealed;
      for (const cell of toDig) revealed = open(revealed, counts, mines, cols, rows, cell);
      return { state: { ...state, revealed }, moved: 1 };
    }
    if (flagMode) {
      const flags = state.flags.slice();
      flags[index] = !flags[index];
      return { state: { ...state, flags }, moved: 0 };
    }
    if (state.flags[index]) return { state, moved: 0 }; // flagged squares are protected
    if (mines[index]) return { state: { ...state, exploded: index }, moved: 1 };
    return { state: { ...state, revealed: open(state.revealed, counts, mines, cols, rows, index) }, moved: 1 };
  },
  flag(state, index) {
    if (state.revealed[index]) return state;
    const flags = state.flags.slice();
    flags[index] = !flags[index];
    return { ...state, flags };
  },
  isWon: (state) => state.exploded === null && isCleared(state.revealed, state.mines),
  isLost: (state) => state.exploded !== null,
  // First a flag on a square with no mine; then a square the numbers prove safe, glowing
  // together with the numbers that prove it.
  hint(state) {
    const wrongFlag = state.flags.findIndex((flag, i) => flag && !state.mines[i]);
    if (wrongFlag !== -1) return wrongFlag;
    const proved = provedSafe(state);
    if (proved) return [proved.cell, ...proved.proof];
    // Shouldn't happen on a no-guessing board; fall back to any safe square next to the open area.
    const { cols, rows, mines, revealed } = state;
    const safe = mines.findIndex((mine, i) => !mine && !revealed[i] && around(cols, rows, i).some((cell) => revealed[cell]));
    return safe === -1 ? null : safe;
  },
  hintText(state, hint) {
    const cell = [hint].flat()[0];
    if (state.flags[cell] && !state.mines[cell]) return "That flag isn't on a mine — long-press it (or use 🚩) to take it off.";
    const proved = provedSafe(state);
    if (!proved || proved.cell !== cell) return "That square is safe to dig.";
    if (proved.how === "full") {
      const n = state.counts[proved.proof[0]];
      return `${n === 1 ? "The glowing 1's mine is" : `All of the glowing ${n}'s mines are`} already accounted for, so the glowing hidden square next to it is safe to dig.`;
    }
    if (proved.how === "compare") {
      return "Compare the two glowing numbers: the squares they share already hold all the mines the bigger one needs, so the glowing hidden square is safe.";
    }
    return "Every mine is accounted for, so the glowing square is safe to dig.";
  },
  feel: (before, after) => (after.flags !== before.flags ? { sound: "flag", haptic: "flag" } : { sound: "dig", haptic: "tap" }),
  lostResult: () => ({
    emoji: "💥",
    title: "Boom!",
    text: "That square had a mine. Every board can be solved without guessing — try this one again?",
    sound: "mine",
    haptic: "mine",
  }),
  showMoves: false,
  minesLeft: (state) => state.mines.filter(Boolean).length - state.flags.filter(Boolean).length,
  counter: (state) => ["Mines left", minesweeper.minesLeft(state)],
  grid: (state) => [state.cols, state.rows],
  look: { gap: 3, cap: 56, min: 34 }, // big boards scroll rather than shrink squares below 34px
};

// Region colors, in the order of the --q0 … --q7 colors in styles.css (for hints and labels).
export const REGION_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "gray"];
export const regionName = (region, letters) => (letters ? `region ${String.fromCharCode(65 + region)}` : `${REGION_COLORS[region]} region`);

/** "row 3", "column 2", "the blue region" (or "region C" with letters on). */
function unitName({ kind, which }, letters, { bare = false } = {}) {
  if (kind !== "region") return `${kind} ${which + 1}`;
  return letters || bare ? regionName(which, letters) : `the ${regionName(which, letters)}`;
}

/** "A and B", "A, B and C" */
const andList = (words) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0]);

const regionWords = (list, letters) => andList(list.map((r) => (letters ? String.fromCharCode(65 + r) : REGION_COLORS[r])));

/** Explains one harder step: regions boxed into rows or columns, or a "what if". */
function explainStep(step, size, letters) {
  if (step.rule === 2) {
    const many = step.group.length > 1;
    const name = (kind, list) => (kind === "region"
      ? `the ${regionWords(list, letters)} region${many ? "s" : ""}`
      : `${kind}${many ? "s" : ""} ${andList(list.map((n) => String(n + 1)))}`);
    const group = name(step.groupKind, step.group);
    return `${group[0].toUpperCase()}${group.slice(1)} only ${many ? "fit" : "fits"} in ${name(step.spanKind, step.spans)}, `
      + `so ${many ? "they fill them" : "it fills it"}. ✕ the glowing squares.`;
  }
  const row = Math.floor(step.cell / size) + 1;
  const col = (step.cell % size) + 1;
  const forces = step.forced > 0 ? ` force ${step.forced === 1 ? "another queen" : "other queens"} and` : "";
  return `Imagine a queen on the glowing square (row ${row}, column ${col}): it would${forces} leave `
    + `${unitName(step.emptied, letters)} with nowhere to go. So ✕ it.`;
}

/**
 * The next Queens hint: { cells, text }. Usually the next queen and why it goes there. When a
 * queen takes harder steps first, each hint shows the next step the player hasn't marked yet,
 * glowing the squares to ✕, and then the queen.
 */
export function nextQueenHint(state, letters = false) {
  const { size, regions, marks } = state;
  const { order, reasons } = solveByLogic(regions, size);
  const cell = order.find((c) => marks[c] !== QUEEN);
  if (cell === undefined) return null;
  const reason = reasons[cell];
  const crossed = (c) => marks[c] === CROSS || marks[c] === AUTO_CROSS;
  const steps = reason?.steps ?? [];
  const next = steps.findIndex((step) => !step.cells.every(crossed));
  if (next !== -1) {
    const step = steps[next];
    const prefix = steps.length > 1 ? `Step ${next + 1} of ${steps.length}: ` : "";
    return { cells: step.cells.filter((c) => !crossed(c)), text: prefix + explainStep(step, size, letters) };
  }
  if (!reason) return { cells: [cell], text: "A queen goes in the glowing square." };
  const where = unitName(reason, letters);
  const text = steps.length
    ? `Now ${where} has only one place left for its queen.`
    : `Once you ✕ the squares that clash, ${where} has only one place left for its queen.`;
  return { cells: [cell], text };
}

const queens = {
  id: "queens",
  name: "Queens",
  emoji: "👑",
  tagline: "One queen in every row, column and color",
  // New since the first version: older daily streaks don't need it (see dailyIds in main.js).
  addedLater: true,
  sizes: Object.fromEntries(Object.entries(QUEENS_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "Place one 👑 in every row, every column and every colored region.",
    "Queens can't touch each other — not even at a corner.",
    "Tap a square once for a 👑, again for a ✕ (no queen here), and a third time to clear it. Drag across squares to mark several ✕ at once.",
    "Queens that break a rule turn red. Every puzzle can be solved by logic alone — tap 💡 Hint to see why a queen goes where it does.",
  ],
  create(level, seed) {
    const { size, regions, answer } = createQueens(level, seed);
    const start = new Array(size * size).fill(0);
    return { size, regions, answer, start, marks: start, history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.start, history: [] }),
  tap(state, index, { autoCross = false } = {}) {
    let marks = state.marks.slice();
    marks[index] = nextMark(marks[index]);
    // Automatic ✕s follow the queens; with the setting off, any left over are cleared.
    marks = autoCross ? withAutoCrosses(state.regions, state.size, marks) : marks.map((m) => (m === AUTO_CROSS ? 0 : m));
    return { state: { ...state, marks, history: [...(state.history ?? []), state.marks] }, moved: 1 };
  },
  /** Drag-to-mark: the first square of a drag saves an undo step, the rest join it. */
  paintCross(state, index, { first = false } = {}) {
    if (![0, AUTO_CROSS].includes(state.marks[index])) return state;
    const marks = state.marks.slice();
    marks[index] = CROSS;
    return { ...state, marks, history: first ? [...(state.history ?? []), state.marks] : state.history };
  },
  undo: (state) => (state.history?.length
    ? { ...state, marks: state.history.at(-1), history: state.history.slice(0, -1) }
    : state),
  canUndo: (state) => Boolean(state.history?.length),
  isWon: (state) => queensPlaced(state.regions, state.size, state.marks),
  // First a queen in the wrong place, then a ✕ over a queen's square, then the next step
  // towards the next queen (see nextQueenHint).
  hint(state) {
    const { answer, marks } = state;
    const wrong = marks.findIndex((mark, i) => mark === QUEEN && !answer.includes(i));
    if (wrong !== -1) return wrong;
    const covered = answer.find((cell) => marks[cell] === CROSS || marks[cell] === AUTO_CROSS);
    if (covered !== undefined) return covered;
    const next = nextQueenHint(state);
    if (!next) return null;
    return next.cells.length === 1 ? next.cells[0] : next.cells;
  },
  hintText(state, hint, { regionLetters = false } = {}) {
    const index = [hint].flat()[0];
    if (state.marks[index] === QUEEN && !state.answer.includes(index)) return "That queen doesn't belong there.";
    if (state.answer.includes(index) && [CROSS, AUTO_CROSS].includes(state.marks[index])) return "A queen goes under that ✕.";
    return nextQueenHint(state, regionLetters)?.text ?? "A queen goes in the glowing square.";
  },
  feel(before, after, index) {
    const mark = after.marks[index];
    if (mark === QUEEN) {
      const clashes = clashingQueens(after.regions, after.size, after.marks);
      return clashes.has(index) ? { sound: "clash", haptic: "clash" } : { sound: "queen", haptic: "tap" };
    }
    return mark === CROSS ? { sound: "cross", haptic: "tap" } : { sound: "clear", haptic: null };
  },
  counter: (state) => ["Queens", `${state.marks.filter((mark) => mark === QUEEN).length}/${state.size}`],
  clashes: (state) => clashingQueens(state.regions, state.size, state.marks),
  grid: (state) => [state.size, state.size],
  look: { gap: 0, cap: 72 },
};

const pegJump = {
  id: "peg-jump",
  name: "Peg Jump",
  emoji: "🔺",
  tagline: "Jump pegs until only one is left",
  daily: false, // not part of the daily set
  scored: true, // ending with pegs left is a ranked finish (see lostResult)
  sizes: Object.fromEntries(Object.entries(PEG_LEVELS).map(([level, { rows }]) => [level, `${holeCount(rows)} holes`])),
  rules: [
    "Tap a peg, then the empty hole it should land in. A peg jumps over one neighbor in a straight line, and the jumped peg comes off.",
    "Keep jumping until no jumps are left. Finish with just one peg to win.",
    "The fewer pegs left the better: 1 is Genius, 2 is Pretty smart, 3 is Not bad. Your best finish on each level is kept.",
    "↶ Undo takes back a jump. 💡 Hint shows a jump that can still finish with one peg.",
  ],
  create(level, seed) {
    const { rows, start, pegs } = createPegJump(level, seed);
    return { rows, start, pegs, selected: null, history: [], par: null };
  },
  restart: (state) => ({ ...state, pegs: fullBoard(state.rows) & ~(1 << state.start), selected: null, history: [] }),
  // Tap a peg to pick it up, then an empty hole to jump there. Tapping an empty hole that only
  // one peg can reach makes that jump straight away.
  tap(state, index) {
    const { rows, pegs, selected } = state;
    const select = (peg) => ({ state: { ...state, selected: peg }, moved: 0 });
    const jump = (move) => ({
      state: { ...state, pegs: applyJump(pegs, move), selected: null, history: [...state.history, pegs] },
      moved: 1,
    });
    if (has(pegs, index)) return select(selected === index ? null : index);
    const jumps = legalJumps(rows, pegs);
    if (selected !== null) {
      const move = jumps.find(([from, , to]) => from === selected && to === index);
      return move ? jump(move) : select(null);
    }
    const into = jumps.filter(([, , to]) => to === index);
    return into.length === 1 ? jump(into[0]) : { state, moved: 0 };
  },
  undo: (state) => (state.history.length
    ? { ...state, pegs: state.history.at(-1), history: state.history.slice(0, -1), selected: null }
    : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => pegsLeft(state.pegs) === 1,
  isLost: (state) => pegsLeft(state.pegs) > 1 && legalJumps(state.rows, state.pegs).length === 0,
  winText: () => "Genius! Just one peg left.",
  // Ending with pegs left isn't a loss: it's a finish with a rating, and the best one is kept.
  lostResult(state) {
    const left = pegsLeft(state.pegs);
    const { emoji, words } = rating(left);
    return {
      emoji,
      title: `${words} — ${left} pegs left`,
      text: "No more jumps. Can you get down to one peg? Undo a few jumps or start over.",
      undo: true,
      score: left, // fewer is better
      scoreName: (n) => `${n} peg${n === 1 ? "" : "s"}`,
      sound: "finish",
      haptic: "finish",
    };
  },
  feel(before, after) {
    if (after.pegs !== before.pegs) return { sound: "land", haptic: "land" };
    return after.selected !== null ? { sound: "pick", haptic: "tap" } : { sound: null, haptic: null };
  },
  /** The peg to move and the hole it lands in. */
  hint(state) {
    const move = goodJump(state.rows, state.pegs);
    return move ? [move[0], move[2]] : null;
  },
  hintText: () => "Jump the glowing peg into the glowing hole.",
  noHintText: () => "One peg isn't possible from here any more. Undo a few jumps and try another way.",
  counter: (state) => ["Pegs left", pegsLeft(state.pegs)],
  showMoves: false,
  // The triangle sits on a grid of half-width columns, so each row is shifted by half a hole.
  grid: (state) => [state.rows, state.rows],
  cellCount: (state) => holeCount(state.rows),
  place(state, index) {
    const [row, col] = rowCol(index);
    return { row: row + 1, col: state.rows - row + 2 * col };
  },
  look: { gap: 6, cap: 84, pad: 24 },
};

export const PUZZLES = [lightsOut, slidingTiles, minesweeper, queens, pegJump];

/** The puzzles in the daily set. */
export const DAILY_PUZZLES = PUZZLES.filter((puzzle) => puzzle.daily !== false);
export const puzzleById = (id) => PUZZLES.find((puzzle) => puzzle.id === id);
