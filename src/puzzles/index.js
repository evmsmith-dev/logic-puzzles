// The puzzles in the app. Each one describes itself for Home and How to Play, makes new
// puzzles from a seed, and applies taps. `grid` gives the board's columns and rows, and
// `look` how its squares sit (the gap between them, the biggest and smallest a square may be).
// `feel` picks the sound and vibration for a move. Everything here is plain data in, plain data
// out, so a game in progress can be saved as JSON and restored after the app closes.
import { LIGHTS_OUT_LEVELS, createLightsOut, isSolved as lightsOff, press, solve } from "./lights-out.js";
import { MINESWEEPER_LEVELS, provedSafe, around, createMinesweeper, isCleared, open } from "./minesweeper.js";
import { doorPicture } from "../lib/challenges.js";
import { CROSS as NONO_CROSS, EMPTY as NONO_EMPTY, FILLED as NONO_FILLED, NONOGRAM_LEVELS, clueOf, createNonogram, nextNonogramHint } from "./nonogram.js";
import { CODE_LEVELS, PEG_COLORS, answerFor, createCode, nextCodeHint } from "./codebreaker.js";
import { ZIP_LEVELS, createZip, nextZipHint, wallKey } from "./zip.js";
import { SUDOKU_LEVELS, clashingSquares, createSudoku, isSolved as sudokuSolved, nextSudokuHint, shapeOf } from "./sudoku.js";
import { BRIDGES_LEVELS, bridgeTotals, createBridges, isSolved as bridgesSolved, nextBridgesHint } from "./bridges.js";
import { BULB as LU_BULB, DOT as LU_DOT, LIGHTUP_LEVELS, brokenSquares as luBroken, createLightUp, isSolved as lightUpSolved, litSquares, nextLightUpHint } from "./light-up.js";
import { GRASS as TN_GRASS, TENT as TN_TENT, TENTS_LEVELS, createTents, isSolved as tentsSolved, nextTentsHint, tentsIn, touchingTents } from "./tents.js";
import { DOT as SB_DOT, STAR as SB_STAR, STARBATTLE_LEVELS, clashingStars, createStarBattle, isSolved as starsPlaced, nextStarBattleHint } from "./star-battle.js";
import { KAKURO_LEVELS, digitsOf as digitsOfMask, clashingSquares as kkClashes, createKakuro, isSolved as kakuroSolved, nextKakuroHint, runLeft, runIsWrong, runsOf as kkRuns } from "./kakuro.js";
import { CAGES_LEVELS, cageLabel, cageOf, clashingSquares as cgClashes, createCages, isSolved as cagesSolved, nextCagesHint, wrongCages } from "./cages.js";
import { CROSS as LP_CROSS, LINE as LP_LINE, LOOP_LEVELS, brokenParts, createLoop, geometryOf as loopGeometry, isSolved as loopSolved, nextLoopHint } from "./loop.js";
import { BINARY_LEVELS, brokenSquares, createBinary, isSolved as binarySolved, nextBinaryHint } from "./binary.js";
import { PEG_LEVELS, applyJump, createPegJump, fullBoard, goodJump, has, holeCount, legalJumps, pegsLeft, rating, rowCol } from "./peg-jump.js";
import { AUTO_CROSS, CROSS, QUEEN, QUEENS_LEVELS, clashingQueens, createQueens, isSolved as queensPlaced, nextMark, solveByLogic, withAutoCrosses } from "./queens.js";
import { SLIDING_LEVELS, createSlidingTiles, nextStep, isSolved as tilesInOrder, slide, solveSmall } from "./sliding-tiles.js";

export const LEVELS = ["easy", "medium", "hard"];
export const LEVEL_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard", twist: "Twist" };
/**
 * The levels a puzzle offers: the three, plus "twist" for a puzzle with a `twist` (the usual
 * rules and one more, described by twist.name and twist.rule). Twists aren't in the daily set,
 * and don't count towards the stars on Home.
 */
export const levelsOf = (puzzle) => (puzzle.twist ? [...LEVELS, "twist"] : LEVELS);
/** The level's name as shown: "Twist: Diagonals" for a twist. */
export const levelName = (puzzle, level) => (level === "twist" && puzzle.twist ? `Twist: ${puzzle.twist.name}` : LEVEL_NAMES[level]);
export const DAILY_LEVEL = "medium";

const lightsOut = {
  id: "lights-out",
  name: "Lights Out",
  emoji: "💡",
  tagline: "Turn every light off",
  sizes: Object.fromEntries(Object.entries(LIGHTS_OUT_LEVELS).map(([level, { size }]) => [level, `${size}×${size}${level === "twist" ? " · edges join up" : ""}`])),
  twist: {
    name: "Wraparound",
    rule: "The edges <strong>join up</strong>: tapping a light on an edge also flips the light straight across on the <strong>far side</strong> (top and bottom, left and right). The dashed edges show where the board wraps.",
  },
  rules: [
    "Tap a light to flip it and the lights above, below, left and right of it.",
    "Lit squares turn off, and dark squares turn on.",
    "Turn every light off to win. Try to do it in the fewest taps!",
  ],
  create(level, seed) {
    const { size, board, par, wrap } = createLightsOut(level, seed);
    return { size, start: board, board, par, ...(wrap ? { wrap } : {}) };
  },
  restart: (state) => ({ ...state, board: state.start }),
  tap(state, index) {
    return { state: { ...state, board: press(state.board, state.size, index, Boolean(state.wrap)) }, moved: 1 };
  },
  isWon: (state) => lightsOff(state.board),
  hint: (state) => solve(state.board, state.size, Boolean(state.wrap))?.[0] ?? null,
  // On the Twist, a hint on an edge reminds you the tap reaches round to the far side.
  hintText(state, index) {
    if (!state.wrap || index == null) return undefined;
    const [row, col, last] = [Math.floor(index / state.size), index % state.size, state.size - 1];
    const sides = [row === 0 && "bottom", row === last && "top", col === 0 && "right", col === last && "left"].filter(Boolean);
    if (!sides.length) return undefined;
    return `Tap the glowing light. It's on an edge, so it also flips the light across on the ${sides.join(" and ")} edge${sides.length > 1 ? "s" : ""}.`;
  },
  feel: (before, after, index) => ({ sound: "light", haptic: "tap", detail: { row: Math.floor(index / after.size) } }),
  grid: (state) => [state.size, state.size],
  look: { gap: 8 },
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
  look: { gap: 8 },
};

const minesweeper = {
  id: "minesweeper",
  name: "Minesweeper",
  emoji: "💣",
  tagline: "Clear the field — no guessing needed",
  sizes: Object.fromEntries(Object.entries(MINESWEEPER_LEVELS).map(([level, { cols, rows, mines }]) => [level, `${cols}×${rows} · ${mines} mines${level === "twist" ? " · edges join up" : ""}`])),
  twist: {
    name: "Wraparound",
    rule: "The edges <strong>join up</strong>, so every square has 8 neighbours. A number on an edge also counts the squares straight across on the <strong>far side</strong>, and a corner's neighbours include the other three corners. The dashed edges show where the board wraps.",
  },
  rules: [
    "Each number tells you how many mines touch that square (including corners).",
    "Tap a square to dig it. Switch to 🚩 Flag (or press and hold) to mark a mine.",
    "Tap a number whose mines are all flagged to dig the squares around it.",
    "Every board can be solved by logic alone — you never need to guess.",
  ],
  create(level, seed) {
    const { cols, rows, mines, counts, revealed, wrap } = createMinesweeper(level, seed);
    return { cols, rows, ...(wrap ? { wrap } : {}), mines, counts, start: revealed, revealed, flags: mines.map(() => false), exploded: null, par: null };
  },
  restart: (state) => ({ ...state, revealed: state.start, flags: state.mines.map(() => false), exploded: null }),
  tap(state, index, { flagMode = false } = {}) {
    const { cols, rows, mines, counts } = state;
    const wrap = Boolean(state.wrap);
    if (state.revealed[index]) {
      // Tapping an open number whose mines are all flagged digs everything else around it.
      const neighbors = around(cols, rows, index, wrap);
      const flagged = neighbors.filter((cell) => state.flags[cell]).length;
      const toDig = neighbors.filter((cell) => !state.flags[cell] && !state.revealed[cell]);
      if (counts[index] === 0 || flagged !== counts[index] || !toDig.length) return { state, moved: 0 };
      const hit = toDig.find((cell) => mines[cell]);
      if (hit !== undefined) return { state: { ...state, exploded: hit }, moved: 1 };
      let revealed = state.revealed;
      for (const cell of toDig) revealed = open(revealed, counts, mines, cols, rows, cell, wrap);
      return { state: { ...state, revealed }, moved: 1 };
    }
    if (flagMode) {
      const flags = state.flags.slice();
      flags[index] = !flags[index];
      return { state: { ...state, flags }, moved: 0 };
    }
    if (state.flags[index]) return { state, moved: 0 }; // flagged squares are protected
    if (mines[index]) return { state: { ...state, exploded: index }, moved: 1 };
    return { state: { ...state, revealed: open(state.revealed, counts, mines, cols, rows, index, wrap) }, moved: 1 };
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
    const safe = mines.findIndex((mine, i) => !mine && !revealed[i] && around(cols, rows, i, Boolean(state.wrap)).some((cell) => revealed[cell]));
    return safe === -1 ? null : safe;
  },
  hintText(state, hint) {
    const cell = [hint].flat()[0];
    if (state.flags[cell] && !state.mines[cell]) return "That flag isn't on a mine — long-press it (or use 🚩) to take it off.";
    const proved = provedSafe(state);
    if (!proved || proved.cell !== cell) return "That square is safe to dig.";
    // On the Twist, say so when the proof reaches across an edge to the far side.
    const across = state.wrap && proved.proof.some((p) => Math.abs((p % state.cols) - (cell % state.cols)) > 1 || Math.abs(Math.floor(p / state.cols) - Math.floor(cell / state.cols)) > 1)
      ? " (the edges join up, so it touches across the far side)" : "";
    if (proved.how === "full") {
      const n = state.counts[proved.proof[0]];
      return `${n === 1 ? "The glowing 1's mine is" : `All of the glowing ${n}'s mines are`} already accounted for, so the glowing hidden square next to it${across} is safe to dig.`;
    }
    if (proved.how === "compare") {
      return `Compare the two glowing numbers: the squares they share already hold all the mines the bigger one needs, so the glowing hidden square${across} is safe.`;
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
  look: { gap: 3, min: 34, turnable: true }, // big boards scroll rather than shrink squares below 34px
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
  // Drag to mark: dragging across squares marks the empty ones ✕. The first square of a drag
  // saves an undo step; the rest join it.
  paintValue: () => CROSS,
  paint(state, index, { first = false } = {}) {
    if (![0, AUTO_CROSS].includes(state.marks[index])) return state;
    const marks = state.marks.slice();
    marks[index] = CROSS;
    return { ...state, marks, history: first ? [...(state.history ?? []), state.marks] : state.history };
  },
  paintFeel: () => ({ sound: "cross", haptic: "tap" }),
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
  look: { gap: 0 },
};

const pegJump = {
  id: "peg-jump",
  name: "Peg Jump",
  emoji: "🔺",
  tagline: "Jump pegs until only one is left",
  daily: false, // not part of the daily set
  scored: true, // ending with pegs left is a ranked finish (see lostResult)
  sizes: Object.fromEntries(Object.entries(PEG_LEVELS).map(([level, { rows }]) => [level, `${holeCount(rows)} holes${{ easy: " · easier start", medium: " · harder start" }[level] ?? ""}`])),
  rules: [
    "Tap a peg, then the empty hole it should land in. A peg jumps over one neighbor in a straight line, and the jumped peg comes off.",
    "Keep jumping until no jumps are left. Finish with just one peg to win.",
    "Easy and Medium use the same 15-hole board. Easy starts with a corner or the middle of a side empty, which leaves more ways to win. Medium starts with a trickier hole empty.",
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
    return { row: row + 1, col: state.rows - row + 2 * col, span: 2 };
  },
  look: { gap: 6, pad: 24 },
};

const NONO_MARK_NEXT = { [NONO_EMPTY]: NONO_FILLED, [NONO_FILLED]: NONO_CROSS, [NONO_CROSS]: NONO_EMPTY };

/** True when the player's filled squares in a line match its clue (the clue then fades). */
function nonoLineDone(state, kind, n) {
  const { size, marks, clues } = state;
  const line = Array.from({ length: size }, (_, x) => marks[kind === "row" ? n * size + x : x * size + n] === NONO_FILLED ? 1 : 0);
  return clueOf(line).join() === (kind === "row" ? clues.rows[n] : clues.cols[n]).join();
}

/** A clue as it looks beside the board, with space between its numbers, for the rules. */
const clueChip = (text) => `<span class="rule-clue">${text.split(" ").map((n) => `<b>${n}</b>`).join("")}</span>`;

/** A little picture of a line for the rules: "#" filled, "." empty. */
const strip = (pattern) => `<span class="rule-strip" aria-label="${pattern.replace(/#/g, "filled ").replace(/\./g, "empty ").trim()}">${
  [...pattern].map((ch) => `<i${ch === "#" ? ' class="on"' : ""}></i>`).join("")}</span>`;

const nonogram = {
  id: "nonogram",
  name: "Nonogram",
  emoji: "🖼️",
  tagline: "Fill squares from the clues to reveal a picture",
  addedLater: true,
  sizes: Object.fromEntries(Object.entries(NONOGRAM_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "The numbers beside each row and above each column tell you which squares in that line are filled.",
    `Each number is one <strong>block</strong>: that many filled squares side by side, with no gap. A row with the clue ${clueChip("3")} has one block of 3 ${strip("..###")}.`,
    `More than one number means more than one block, in the same order: left to right for a row, top to bottom for a column. There's always at least one empty square between blocks. ${clueChip("1 1")} means two single squares (not eleven!) ${strip("#.#..")} or ${strip(".#..#")}, and ${clueChip("2 1")} means a block of 2, a gap, then 1 ${strip("##.#.")}.`,
    `${clueChip("0")} means the whole line is empty. A clue never tells you where the blocks start: working that out is the puzzle.`,
    "Tap a square to fill it, again to mark it ✕ (empty), and a third time to clear it.",
    "Drag from an empty square to fill a line, from a ✕ to mark more ✕, or from a filled square to clear.",
    "A clue fades when its line matches. Fill every right square and a picture appears.",
    "Every puzzle can be solved by logic, one row or column at a time — tap 💡 Hint to see how.",
  ],
  create(level, seed) {
    // A daily shows the pictures in turn, counting Nonogram's own days (see dailyTurn).
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(seed)) ? String(seed) : null;
    const { size, solution, clues, name, emoji } = createNonogram(level, seed, day ? { turn: dailyTurn("nonogram", day) } : { picture: doorPicture(seed) });
    return { size, solution, clues, name, emoji, marks: new Array(size * size).fill(NONO_EMPTY), history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: new Array(state.size * state.size).fill(NONO_EMPTY), history: [] }),
  tap(state, index) {
    const marks = state.marks.slice();
    marks[index] = NONO_MARK_NEXT[marks[index]];
    return { state: { ...state, marks, history: [...state.history, state.marks] }, moved: 1 };
  },
  // Dragging works from the first square: from an empty square it fills empty squares, from a ✕
  // it marks empty squares ✕, and from a filled square it clears filled squares. It never
  // changes a different kind of mark, so a fill drag doesn't wipe out ✕s.
  paintValue: (state, start) => ({ [NONO_EMPTY]: NONO_FILLED, [NONO_CROSS]: NONO_CROSS, [NONO_FILLED]: NONO_EMPTY })[state.marks[start]],
  paint(state, index, { first = false, value, from }) {
    const target = from === NONO_FILLED ? NONO_FILLED : NONO_EMPTY; // which squares a drag changes
    if (state.marks[index] !== target || state.marks[index] === value) return state;
    const marks = state.marks.slice();
    marks[index] = value;
    return { ...state, marks, history: first ? [...state.history, state.marks] : state.history };
  },
  paintFeel: (value) => ({ sound: value === NONO_FILLED ? "fill" : value === NONO_CROSS ? "cross" : "clear", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, marks: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => state.marks.every((mark, i) => (mark === NONO_FILLED) === (state.solution[i] === 1)),
  winText: (state) => (state.name ? `You drew ${state.name}! ${state.emoji}` : "Pattern complete!"),
  /** The finished picture, small, for the result card (so the pop-up doesn't hide the reveal). */
  resultArt: (state) => `<span class="nono-art" style="--n:${state.size}">${
    state.solution.map((v) => `<i${v ? ' class="on"' : ""}></i>`).join("")}</span>`,
  // A wrong square first, then the row or column where logic shows the most new squares.
  hint(state) {
    const next = nextNonogramHint(state);
    if (!next) return null;
    return next.cells.length === 1 ? next.cells[0] : next.cells;
  },
  hintText(state) {
    const next = nextNonogramHint(state);
    if (!next) return "Nothing left to work out.";
    if (next.wrong === "filled") return "The glowing square shouldn't be filled — tap it to change it.";
    if (next.wrong === "cross") return "The glowing square should be filled, not ✕.";
    const { kind, n } = next.line;
    const clue = (kind === "row" ? state.clues.rows[n] : state.clues.cols[n]).join("\u00a0") || "0"; // kept on one line
    const one = next.cells.length === 1;
    const what = next.fill ? "filled"
      : `empty — tap ${one ? "it" : "each"} twice to mark ✕${one ? "" : ", or drag from a ✕"}`;
    return `Look at ${kind} ${n + 1} (${clue}): however its blocks fit with what's there, `
      + `the glowing square${one ? " is" : "s are"} always ${what}.`;
  },
  feel(before, after, index) {
    const mark = after.marks[index];
    return { sound: mark === NONO_FILLED ? "fill" : mark === NONO_CROSS ? "cross" : "clear", haptic: mark === NONO_EMPTY ? null : "tap" };
  },
  counter: (state) => ["Filled", `${state.marks.filter((m) => m === NONO_FILLED).length}/${state.solution.filter(Boolean).length}`],
  showMoves: false,
  // Squares sit below and right of the clues. In grid units, the clues take room for their numbers.
  grid(state) {
    const longest = (list) => Math.max(1, ...list.map((clue) => clue.length));
    // Fractions of a square: a single-number clue doesn't need a whole square's room.
    // Row clues sit side by side, so their room is measured from the digits and gaps they need
    // (a wide digit like 3 is about 0.26 of a square, a gap 0.22, plus a little padding) — no more.
    const rowWidth = (clue) => {
      const numbers = clue.length ? clue : [0];
      return numbers.join("").length * 0.26 + (numbers.length - 1) * 0.22 + 0.12;
    };
    const clueW = Math.round(Math.max(0.4, ...state.clues.rows.map(rowWidth)) * 10) / 10;
    const clueH = Math.round((longest(state.clues.cols) * 0.6 + 0.25) * 10) / 10;
    return [state.size + clueW, state.size + clueH];
  },
  cellCount: (state) => state.size * state.size,
  boardVars(state) {
    const [cols, rows] = nonogram.grid(state);
    return { "--n": state.size, "--clue-w": cols - state.size, "--clue-h": rows - state.size };
  },
  place: (state, index) => ({ row: Math.floor(index / state.size) + 2, col: (index % state.size) + 2 }),
  /** The clue numbers, drawn beside and above the squares. */
  extras(state, { hint }) {
    const next = hint === null ? null : nextNonogramHint(state);
    const hinted = next?.line;
    const items = [];
    for (const kind of ["row", "column"]) {
      for (let n = 0; n < state.size; n++) {
        const clue = kind === "row" ? state.clues.rows[n] : state.clues.cols[n];
        const done = nonoLineDone(state, kind, n);
        const isHint = hinted && hinted.kind === kind && hinted.n === n;
        items.push({
          row: kind === "row" ? n + 2 : 1,
          col: kind === "row" ? 1 : n + 2,
          className: `clue clue-${kind}${done ? " is-done" : ""}${isHint ? " is-hint" : ""}`,
          html: (clue.length ? clue : [0]).map((v) => `<span>${v}</span>`).join(""),
          label: `${kind} ${n + 1} clue: ${clue.join(" ") || "0"}${done ? ", done" : ""}`,
        });
      }
    }
    return items;
  },
  look: { gap: 0, min: 22 },
};

// ---------- Code Breaker ----------

const codeHints = new WeakMap(); // hints are worked out once per state
const codeHint = (state) => {
  if (!codeHints.has(state)) codeHints.set(state, nextCodeHint(state, state.guesses, state.current));
  return codeHints.get(state);
};
const codeWon = (state) => state.guesses.at(-1)?.exact === state.pegs;
const colorWord = (c) => `${PEG_COLORS[c].symbol} ${PEG_COLORS[c].name}`;

const codeBreaker = {
  id: "codebreaker",
  name: "Code Breaker",
  emoji: "🔐",
  tagline: "Crack the secret color code",
  addedLater: true,
  sizes: { easy: "4 pegs · 6 colors", medium: "4 pegs · repeats", hard: "5 pegs · 8 colors", twist: "4 pegs · ● only" },
  twist: {
    name: "Right spots only",
    rule: "Each answer shows only <strong>●</strong>, a peg that's the right color in the right spot. There's <strong>no ○</strong>, so a right color in the wrong spot gives no sign at all. Codes use each color once, and you get 10 guesses.",
  },
  rules: [
    "There's a secret code of colored pegs. Work it out in as few guesses as you can.",
    "Tap colors to fill your guess, left to right (tap a peg in your guess to take it out), then tap <strong>Check</strong>.",
    "Beside each guess, a <strong>●</strong> means one peg is the right color in the right spot. A <strong>○</strong> means one peg is a right color but in the wrong spot. They don't say which pegs — that's for you to work out.",
    "Easy codes use each color once. On Medium and Hard a color can appear more than once. Every color has its own symbol too.",
    "Tap 💡 Hint to see what your clues prove so far, or a good next guess.",
  ],
  create(level, seed) {
    const { pegs, colors, repeats, guesses, exactOnly } = CODE_LEVELS[level];
    return { pegs, colors, repeats, ...(exactOnly ? { exactOnly } : {}), maxGuesses: guesses, code: createCode(level, seed), guesses: [], current: new Array(pegs).fill(null), history: [], par: null };
  },
  restart: (state) => ({ ...state, guesses: [], current: new Array(state.pegs).fill(null), history: [] }),
  // Squares: the guess rows (row by row), then the color buttons, then Check.
  tap(state, index) {
    const { pegs, colors, maxGuesses, current } = state;
    const slots = maxGuesses * pegs;
    const none = { state, moved: 0 };
    if (codeWon(state) || state.guesses.length >= maxGuesses) return none;
    const edit = (next) => ({ state: { ...state, current: next, history: [...state.history, current] }, moved: 1 });
    if (index < slots) {
      // A peg in the guess being made: take it out.
      const spot = index % pegs;
      if (Math.floor(index / pegs) !== state.guesses.length || current[spot] === null) return none;
      const next = current.slice();
      next[spot] = null;
      return edit(next);
    }
    if (index < slots + colors) {
      const color = index - slots;
      const spot = current.indexOf(null);
      if (spot === -1 || (!state.repeats && current.includes(color))) return none;
      const next = current.slice();
      next[spot] = color;
      return edit(next);
    }
    if (current.includes(null)) return none;
    const result = answerFor(state, current, state.code);
    return {
      state: { ...state, guesses: [...state.guesses, { guess: current, ...result }], current: new Array(pegs).fill(null), history: [] },
      moved: 1,
    };
  },
  undo: (state) => (state.history.length ? { ...state, current: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: codeWon,
  isLost: (state) => !codeWon(state) && state.guesses.length >= state.maxGuesses,
  winText: (state) => `Cracked in ${state.guesses.length} guess${state.guesses.length === 1 ? "" : "es"}!`,
  lostResult: (state) => ({
    emoji: "🔒",
    title: "Out of guesses",
    text: `The code stays secret. Start over to try the same code again with ${state.maxGuesses} fresh guesses — 💡 Hint can show what your clues prove.`,
    undo: false,
    sound: "finish",
    haptic: "finish",
  }),
  /** The squares a hint lights up: guess pegs (with a preview of the color) and color buttons. */
  hint(state) {
    if (codeWon(state)) return null;
    const hint = codeHint(state);
    const row = state.guesses.length * state.pegs;
    const palette = state.maxGuesses * state.pegs;
    if (hint.code) return hint.code.map((_, spot) => row + spot);
    return hint.kind === "known" ? [row + hint.spot, palette + hint.color] : [row + hint.spot];
  },
  hintText: (state) => codeHint(state).text,
  /** The color a hinted guess peg should show as a preview, if any. */
  hintPreview(state, spot) {
    const hint = codeHint(state);
    if (hint.code) return hint.code[spot];
    return hint.kind === "known" && hint.spot === spot ? hint.color : null;
  },
  feel(before, after, index) {
    if (after.guesses.length > before.guesses.length) return { sound: "queen", haptic: "tap" };
    return index >= before.maxGuesses * before.pegs ? { sound: "pick", haptic: "tap" } : { sound: "clear", haptic: null };
  },
  counter: (state) => ["Guess", `${Math.min(state.guesses.length + (codeWon(state) ? 0 : 1), state.maxGuesses)}/${state.maxGuesses}`],
  showMoves: false,
  // Held sideways ("wide"), the colors and Check sit in two columns beside the guesses.
  grid(state, { wide = false } = {}) {
    const cols = state.pegs + 1;
    if (wide) return [cols + 2.4, state.maxGuesses];
    return [cols, state.maxGuesses + 0.4 + Math.ceil(state.colors / cols) + 1];
  },
  cellCount: (state) => state.maxGuesses * state.pegs + state.colors + 1,
  boardVars: (state) => ({ "--g": state.pegs + 1, "--guess-rows": state.maxGuesses, "--palette-rows": Math.ceil(state.colors / (state.pegs + 1)) }),
  place(state, index, { wide = false } = {}) {
    const { pegs, colors, maxGuesses } = state;
    const cols = pegs + 1;
    const slots = maxGuesses * pegs;
    if (index < slots) return { row: Math.floor(index / pegs) + 1, col: (index % pegs) + 1 };
    if (wide) {
      // Column cols + 1 is a thin spacer; the colors fill the two columns after it, then Check.
      if (index < slots + colors) return { row: Math.floor((index - slots) / 2) + 1, col: cols + 2 + ((index - slots) % 2) };
      return { row: Math.ceil(colors / 2) + 1, col: cols + 2, span: 2 };
    }
    if (index < slots + colors) {
      const c = index - slots;
      return { row: maxGuesses + 2 + Math.floor(c / cols), col: (c % cols) + 1 };
    }
    return { row: maxGuesses + 2 + Math.ceil(colors / cols), col: 1, span: cols };
  },
  /** The hint's words go in the empty rows under the current guess, where they cover nothing. */
  // Only when at least three empty rows are free, so the words fit without spilling onto the colors.
  hintInBoard: (state) => state.maxGuesses - state.guesses.length - 1 >= 3,
  /** The answer pegs beside each guess, and the place for a hint's words. */
  extras(state, { hint = null } = {}) {
    const below = state.guesses.length + 2;
    const showHint = hint !== null && codeBreaker.hintInBoard(state) && !codeWon(state);
    const hintBox = {
      row: `${Math.min(below, state.maxGuesses)} / ${state.maxGuesses + 1}`,
      col: `1 / span ${state.pegs + 1}`,
      className: `code-hint-text${showHint ? " is-visible" : ""}`,
      html: showHint ? `<p>💡 ${codeHint(state).text}</p>` : "",
      label: showHint ? codeHint(state).text : "",
    };
    return [...Array.from({ length: state.maxGuesses }, (_, row) => {
      const result = state.guesses[row];
      const dots = result
        ? [...Array(result.exact).fill('<i class="exact"></i>'), ...Array(result.near).fill('<i class="near"></i>')].join("")
        : "";
      return {
        row: row + 1,
        col: state.pegs + 1,
        className: `code-answer${result ? "" : " is-empty"}`,
        html: dots || (result ? '<span class="nothing">–</span>' : ""),
        label: result ? `Guess ${row + 1}: ${result.exact} right spot${state.exactOnly ? "" : `, ${result.near} wrong spot`}` : `Guess ${row + 1}`,
      };
    }), hintBox];
  },
  look: { gap: 6, wide: true },
};

// ---------- Zip ----------

const zipLast = (state) => Math.max(...Object.values(state.numbers));
const zipWallSets = new WeakMap(); // the Twist's walls as a set, worked out once per puzzle
const zipWalls = (state) => {
  if (!state.walls) return null;
  if (!zipWallSets.has(state.walls)) zipWallSets.set(state.walls, new Set(state.walls.map(([a, b]) => wallKey(a, b))));
  return zipWallSets.get(state.walls);
};

/** The path after a tap or drag onto `index`: back up to it, or extend to it (in a straight line). */
function zipMove(state, index) {
  const { size, numbers, path } = state;
  const at = path.indexOf(index);
  if (at !== -1) return path.slice(0, at + 1);
  const head = path[path.length - 1];
  const [hr, hc] = [Math.floor(head / size), head % size];
  const [r, c] = [Math.floor(index / size), index % size];
  if (hr !== r && hc !== c) return path;
  // Squares from the end of the line to `index`, so a quick drag that skips squares still works.
  const steps = [];
  const dr = Math.sign(r - hr);
  const dc = Math.sign(c - hc);
  for (let rr = hr + dr, cc = hc + dc; ; rr += dr, cc += dc) {
    steps.push(rr * size + cc);
    if (rr === r && cc === c) break;
  }
  const next = path.slice();
  let expect = 1 + path.filter((cell) => numbers[cell] !== undefined).length;
  const walls = zipWalls(state);
  for (const cell of steps) {
    const number = numbers[cell];
    if (next.includes(cell) || numbers[next[next.length - 1]] === zipLast(state)) break;
    if (walls?.has(wallKey(next[next.length - 1], cell))) break; // the line can't cross a wall
    if (number !== undefined && number !== expect) break; // numbers must come in order
    next.push(cell);
    if (number !== undefined) expect++;
  }
  return next.length === path.length ? path : next;
}

const zip = {
  id: "zip",
  name: "Zip",
  emoji: "〰️",
  tagline: "One line through every square, in number order",
  addedLater: true,
  sizes: Object.fromEntries(Object.entries(ZIP_LEVELS).map(([level, { size }]) => [level, `${size}×${size}${level === "twist" ? " · with walls" : ""}`])),
  twist: {
    name: "Walls",
    rule: "Thick <strong>walls</strong> sit between some squares, and the line <strong>can't cross</strong> them. Only a few numbers are given, often just the start and the end, so the walls show the way. The usual rules still apply.",
  },
  rules: [
    "Draw one line that goes through <strong>every square</strong> exactly once, moving up, down, left or right (not diagonally).",
    "The line starts at <strong>1</strong> and must pass the numbers in order — 1, 2, 3 and so on — ending on the highest number.",
    "Drag from the end of your line to draw, or tap a square next to it. Drag or tap back onto your line to undo part of it.",
    "Every puzzle has just one answer. Tap 💡 Hint to see the next square and why it has to come next.",
  ],
  create(level, seed) {
    const { size, numbers, solution, walls } = createZip(level, seed);
    return { size, numbers, solution, ...(walls ? { walls } : {}), path: [solution[0]], history: [], par: null };
  },
  restart: (state) => ({ ...state, path: [state.solution[0]], history: [] }),
  tap(state, index) {
    const path = zipMove(state, index);
    if (path === state.path || path.length === state.path.length) return { state, moved: 0 };
    return { state: { ...state, path, history: [...state.history, state.path] }, moved: 1 };
  },
  // Dragging draws the line square by square (and back over it to undo).
  traces: true,
  paintValue: () => null,
  paint(state, index, { first = false } = {}) {
    const path = zipMove(state, index);
    if (path === state.path || path.length === state.path.length) return state;
    return { ...state, path, history: first ? [...state.history, state.path] : state.history };
  },
  paintFeel: () => ({ sound: "pick", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, path: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => state.path.length === state.size * state.size && state.numbers[state.path[state.path.length - 1]] === zipLast(state),
  winText: () => "Every square, in order!",
  /** A message after a move: reaching the last number with squares left over isn't a win. */
  notice(before, after) {
    const missed = after.size * after.size - after.path.length;
    const end = after.path[after.path.length - 1];
    if (missed && after.numbers[end] === zipLast(after) && end !== before.path[before.path.length - 1]) {
      return `Almost! The line must go through every square — ${missed} ${missed === 1 ? "is" : "are"} still empty (marked).`;
    }
    return null;
  },
  hint: (state) => {
    const next = nextZipHint(state);
    return next ? next.cells[0] : null;
  },
  hintText: (state) => nextZipHint(state)?.text ?? "Nothing left to work out.",
  feel: (before, after) => (after.path.length > before.path.length ? { sound: "pick", haptic: "tap" } : { sound: "clear", haptic: null }),
  counter: (state) => ["Line", `${state.path.length}/${state.size * state.size}`],
  showMoves: false,
  grid: (state) => [state.size, state.size],
  // Fixed spots for the squares, so they share the grid with the line drawn under them.
  place: (state, index) => ({ row: Math.floor(index / state.size) + 1, col: (index % state.size) + 1 }),
  boardVars: (state) => ({ "--cols": state.size }),
  /** The line, drawn under the squares. */
  extras(state) {
    const point = (cell) => `${(cell % state.size) + 0.5},${Math.floor(cell / state.size) + 0.5}`;
    const points = state.path.map(point).join(" ");
    return [{
      row: "1 / -1",
      col: "1 / -1",
      className: "zip-line",
      html: `<svg viewBox="0 0 ${state.size} ${state.size}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points}"/><circle cx="${point(state.path[state.path.length - 1]).split(",")[0]}" cy="${point(state.path[state.path.length - 1]).split(",")[1]}" r="0.26"/></svg>`,
      label: `Line through ${state.path.length} of ${state.size * state.size} squares`,
    }, ...(state.walls ? [{
      // The Twist's walls, over the squares (taps go through them).
      row: `1 / ${state.size + 1}`,
      col: `1 / ${state.size + 1}`,
      className: "zip-walls",
      html: `<svg viewBox="0 0 ${state.size} ${state.size}" aria-hidden="true">${state.walls.map(([a, b]) => {
        const [r, c] = [Math.floor(a / state.size), a % state.size];
        return b === a + 1 ? `<line x1="${c + 1}" y1="${r}" x2="${c + 1}" y2="${r + 1}"/>` : `<line x1="${c}" y1="${r + 1}" x2="${c + 1}" y2="${r + 1}"/>`;
      }).join("")}</svg>`,
      label: `${state.walls.length} walls the line can't cross`,
    }] : [])];
  },
  look: { gap: 0 },
};

// ---------- Binary Grid ----------

const BIN_NEXT = new Map([[null, 0], [0, 1], [1, null]]); // a tap goes empty → 0 → 1 → empty
const binHints = new WeakMap(); // worked out once per state
const binHint = (state) => {
  if (!binHints.has(state)) binHints.set(state, nextBinaryHint(state));
  return binHints.get(state);
};
const BIN_NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five"];
const binLine = ({ kind, n }) => `${kind === "row" ? "Row" : "Column"} ${n + 1}`;
/** How to get `value` into an empty square by tapping. */
const binTaps = (value) => (value === 0 ? "tap it once for 0" : "tap it twice for 1");

const binary = {
  id: "binary",
  name: "Binary Grid",
  emoji: "0️⃣",
  tagline: "Balance the 0s and 1s",
  addedLater: true,
  sizes: Object.fromEntries(Object.entries(BINARY_LEVELS).map(([level, { size }]) => [level, `${size}×${size}${level === "twist" ? " · = and × signs" : ""}`])),
  twist: {
    name: "Signs",
    rule: "Some neighbours have a sign between them: <strong>=</strong> means the two squares are the <strong>same</strong> number, and <strong>×</strong> means they're <strong>different</strong>. Only a few numbers are given, so the signs do most of the work. The usual rules still apply.",
  },
  rules: [
    "Fill every square with a <strong>0</strong> or a <strong>1</strong>.",
    "Never put <strong>three of the same number</strong> side by side in a row or column. Two together is fine.",
    "Every row and column has <strong>as many 0s as 1s</strong>: three of each on Easy (6×6), four on Medium (8×8), five on Hard (10×10).",
    "Tap an empty square for 0, again for 1, and a third time to clear it. Drag to fill several squares the same way. Bold numbers are given and can't be changed.",
    "Numbers that break a rule turn red. Every puzzle has one answer you can reach by logic, with no guessing — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, givens, solution, signs } = createBinary(level, seed);
    return { size, givens, solution, ...(signs ? { signs } : {}), marks: givens, history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.givens, history: [] }),
  tap(state, index) {
    if (state.givens[index] !== null) return { state, moved: 0 };
    const marks = state.marks.slice();
    marks[index] = BIN_NEXT.get(marks[index]);
    return { state: { ...state, marks, history: [...state.history, state.marks] }, moved: 1 };
  },
  // Dragging does what a tap on the first square would, to every square that matches it: from
  // an empty square it fills empty squares with 0, from a 0 it turns 0s into 1s, and from a 1
  // it clears 1s. Given numbers never change.
  paintValue: (state, start) => (state.givens[start] !== null ? undefined : BIN_NEXT.get(state.marks[start])),
  paint(state, index, { first = false, value, from }) {
    if (value === undefined || state.givens[index] !== null || state.marks[index] !== from) return state;
    const marks = state.marks.slice();
    marks[index] = value;
    return { ...state, marks, history: first ? [...state.history, state.marks] : state.history };
  },
  paintFeel: (value) => ({ sound: value === null ? "clear" : value === 1 ? "fill" : "cross", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, marks: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => binarySolved(state.marks, state.size, state.signs),
  winText: () => "Perfectly balanced!",
  // The square to fill first, then the squares that show why (outlined too).
  hint(state) {
    const next = binHint(state);
    return next ? [next.cell, ...next.proof] : null;
  },
  // The Twist's signs sit on the lines between squares, drawn over the board (taps go through).
  extras(state) {
    if (!state.signs) return [];
    const { size } = state;
    const marks = state.signs.map(({ a, b, same }) => {
      const x = (a % size) + (b === a + 1 ? 1 : 0.5);
      const y = Math.floor(a / size) + (b === a + 1 ? 0.5 : 1);
      return `<g transform="translate(${x} ${y})"><circle r="0.25"/><text>${same ? "=" : "×"}</text></g>`;
    }).join("");
    return [{
      row: `1 / ${size + 1}`,
      col: `1 / ${size + 1}`,
      className: "bin-signs",
      html: `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${marks}</svg>`,
      label: `${state.signs.filter((s) => s.same).length} = signs and ${state.signs.filter((s) => !s.same).length} × signs between squares`,
    }];
  },
  // Fixed spots for the squares, so the signs can share the grid with them.
  place: (state, index) => ({ row: Math.floor(index / state.size) + 1, col: (index % state.size) + 1 }),
  boardVars: (state) => ({ "--cols": state.size }),
  hintText(state) {
    const next = binHint(state);
    if (!next) return "Nothing left to work out.";
    const { value, rule, line } = next;
    if (next.wrong) {
      return value === 1
        ? "The glowing square should be 1, not 0 — tap it once."
        : "The glowing square should be 0, not 1 — tap it twice (1 → empty → 0).";
    }
    const v = value;
    const w = 1 - v;
    if (rule === "sign") {
      const known = next.proof[0];
      return next.sign.same
        ? `The = sign says the glowing square matches its outlined neighbour, so it's ${state.marks[known]}. (${binTaps(v)})`
        : `The × sign says the glowing square is different from its outlined neighbour (${state.marks[known]}), so it's ${v}. (${binTaps(v)})`;
    }
    const where = binLine(line);
    const half = state.size / 2;
    if (rule === "pair") return `Two ${w}s side by side in ${where.toLowerCase()}, so the glowing square must be ${v} — never three in a row. (${binTaps(v)})`;
    if (rule === "gap") return `The glowing square is between two ${w}s in ${where.toLowerCase()}, so it must be ${v}. (${binTaps(v)})`;
    if (rule === "count") return `${where} already has all ${BIN_NUMBER_WORDS[half]} of its ${w}s (outlined), so the glowing square is ${v}. (${binTaps(v)})`;
    const cells = line.cells.map((i) => state.marks[i]);
    const need = [0, 1].map((x) => half - cells.filter((c) => c === x).length);
    const plural = (n, x) => `${n} more ${x}${n === 1 ? "" : "s"}`;
    const without = next.why === "signs" ? "that keeps its signs" : "without three in a row";
    return `${where} needs ${plural(need[0], 0)} and ${plural(need[1], 1)}. A ${w} here would leave no way to finish it ${without}, so it's ${v}. (${binTaps(v)})`;
  },
  /** The number a hint suggests for its square, shown faintly inside it. */
  hintPreview: (state) => binHint(state)?.value ?? null,
  hintTarget: (state) => binHint(state)?.cell ?? null,
  feel(before, after, index) {
    const v = after.marks[index];
    if (v !== null && brokenSquares(after.marks, after.size, after.signs).has(index)) return { sound: "clash", haptic: "clash" };
    return { sound: v === null ? "clear" : v === 1 ? "fill" : "cross", haptic: v === null ? null : "tap" };
  },
  counter: (state) => ["Filled", `${state.marks.filter((v) => v !== null).length}/${state.size * state.size}`],
  showMoves: false,
  clashes: (state) => brokenSquares(state.marks, state.size, state.signs),
  grid: (state) => [state.size, state.size],
  look: { gap: 0 },
};

// ---------- Sudoku ----------

// The board's buttons: the squares, then the number keys, then Notes and Erase.
export const sudokuKeys = (state) => {
  const squares = state.size * state.size;
  return { squares, digit: (d) => squares + d - 1, notes: squares + state.size, erase: squares + state.size + 1 };
};
const sdShape = (state) => shapeOf(state.size, state.boxRows, state.boxCols, Boolean(state.diagonal));
const sdHints = new WeakMap(); // worked out once per state
const sdHint = (state) => {
  if (!sdHints.has(state)) sdHints.set(state, nextSudokuHint(state));
  return sdHints.get(state);
};
const sdUnitName = (unit) => (unit.kind === "box" ? "its box"
  : unit.kind === "diagonal" ? `the ${unit.n === 0 ? "↘" : "↙"} diagonal` : `${unit.kind} ${unit.n + 1}`);
/** How many times each number is on the board (a number used `size` times is done). */
const sdCounts = (state) => {
  const counts = new Array(state.size + 1).fill(0);
  for (const v of state.marks) if (v) counts[v]++;
  return counts;
};
/** The words for a step that rules numbers out (Hard). */
function sdRuleOut(step) {
  const [a, b] = step.digits;
  if (step.rule === "pointing") {
    return `In the box with the outlined squares, ${a} can only go there, and they're all in ${sdUnitName(step.line)}. So the rest of ${sdUnitName(step.line)} can't be ${a}.`;
  }
  if (step.rule === "claiming") {
    return `In ${sdUnitName(step.unit)}, ${a} can only go in the outlined squares, all in one box. So the rest of that box can't be ${a}.`;
  }
  const where = step.unit.kind === "box" ? "their box" : sdUnitName(step.unit);
  return `The two outlined squares in ${where} can only be ${a} or ${b}, so nothing else in ${where} can be ${a} or ${b}.`;
}
/** The other kinds of unit, for "it would repeat in a row or column". */
const SD_OTHERS = { box: "a row or column", row: "a column or box", column: "a row or box" };
const SD_OTHERS_DIAGONAL = { box: "a row, column or diagonal", row: "a column, box or diagonal", column: "a row, box or diagonal", diagonal: "a row, column or box" };
/** A number written as a small grid of notes: rows of three, a blank space for a number not noted. */
export const sdNotesText = (bits, size) => Array.from({ length: size / 3 }, (_, r) =>
  [1, 2, 3].map((k) => { const d = r * 3 + k; return bits & (1 << d) ? String(d) : " "; }).join("")).join("\n");

const sudoku = {
  id: "sudoku",
  name: "Sudoku",
  emoji: "✏️",
  tagline: "Every number once in each row, column and box",
  addedLater: true,
  sizes: { easy: "6×6", medium: "9×9", hard: "9×9 · tricky", twist: "9×9 · both diagonals too" },
  twist: {
    name: "Diagonals",
    rule: "The two long <strong>diagonals</strong> (shaded) must also have each number from 1 to 9 exactly once, just like every row, column and box.",
  },
  rules: [
    "Fill the grid so every <strong>row</strong>, every <strong>column</strong> and every <strong>box</strong> (the areas with thick borders) has each number exactly once.",
    "Easy uses the numbers 1 to 6 in boxes of 2 rows by 3 columns. Medium and Hard use 1 to 9 in 3×3 boxes.",
    "Tap a square, then a number key (under the grid, or beside it when your phone is sideways). Tap the same number again to take it out. Bold numbers are given and can't change.",
    "Turn on <strong>Notes</strong> to jot small possible numbers in a square. Placing a number clears it from the notes it can see.",
    "A number repeated in a row, column or box turns red. Every puzzle has one answer you can reach by logic, with no guessing — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, boxRows, boxCols, diagonal, givens, solution } = createSudoku(level, seed);
    return { size, boxRows, boxCols, ...(diagonal ? { diagonal } : {}), givens, solution, marks: givens, notes: givens.map(() => 0), selected: null, notesMode: false, history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.givens, notes: state.givens.map(() => 0), selected: null, notesMode: false, history: [] }),
  tap(state, index) {
    const keys = sudokuKeys(state);
    if (index < keys.squares) {
      if (state.selected === index) return { state, moved: 0 };
      return { state: { ...state, selected: index }, moved: 0 };
    }
    if (index === keys.notes) return { state: { ...state, notesMode: !state.notesMode }, moved: 0 };
    const cell = state.selected;
    if (cell === null || state.givens[cell]) return { state, moved: 0 };
    const saved = [...state.history, { marks: state.marks, notes: state.notes }];
    const marks = state.marks.slice();
    const notes = state.notes.slice();
    if (index === keys.erase) {
      if (!marks[cell] && !notes[cell]) return { state, moved: 0 };
      marks[cell] = 0;
      notes[cell] = 0;
      return { state: { ...state, marks, notes, history: saved }, moved: 1 };
    }
    const digit = index - keys.squares + 1;
    if (state.notesMode && !marks[cell]) {
      notes[cell] ^= 1 << digit;
      return { state: { ...state, notes, history: saved }, moved: 1 };
    }
    if (marks[cell] === digit) {
      marks[cell] = 0;
    } else {
      marks[cell] = digit;
      notes[cell] = 0;
      for (const p of sdShape(state).peers[cell]) notes[p] &= ~(1 << digit); // it can't be in the squares that see it
    }
    return { state: { ...state, marks, notes, history: saved }, moved: 1 };
  },
  undo: (state) => (state.history.length
    ? { ...state, ...state.history.at(-1), history: state.history.slice(0, -1) }
    : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => sudokuSolved(state.marks, sdShape(state)),
  winText: () => "Every number in its place!",
  // The square first, then the squares that explain it.
  hint(state) {
    const next = sdHint(state);
    if (!next) return null;
    const proof = new Set(next.before.flatMap((step) => step.proof));
    if (next.rule === "hidden") for (const c of next.unit.cells) proof.add(c);
    proof.delete(next.cell);
    return [next.cell, ...proof];
  },
  hintText(state) {
    const next = sdHint(state);
    if (!next) return "Nothing left to work out.";
    const { cell, digit } = next;
    const taps = state.selected === cell ? `Tap the ${digit} key.` : `Tap it, then the ${digit} key.`;
    if (next.wrong) return `The glowing ${state.marks[cell]} isn't right: that square is ${digit}. ${taps}`;
    const lead = next.before.map(sdRuleOut).join(" ");
    let why;
    if (next.rule === "hidden") {
      why = next.before.length
        ? `That leaves the glowing square as the only place for ${digit} in ${sdUnitName(next.unit)}.`
        : `In ${sdUnitName(next.unit)}, ${digit} can only go in the glowing square: anywhere else, it would repeat in ${(state.diagonal ? SD_OTHERS_DIAGONAL : SD_OTHERS)[next.unit.kind]}.`;
    } else {
      const onDiagonal = sdShape(state).unitsOf[cell].some((u) => u.kind === "diagonal");
      why = next.before.length
        ? `That leaves ${digit} as the only number the glowing square can be.`
        : `The glowing square can only be ${digit}: its row, column${onDiagonal ? ", box and diagonal" : " and box"} already have every other number.`;
    }
    return `${lead ? `${lead} ` : ""}${why} ${taps}`;
  },
  hintPreview: (state) => sdHint(state)?.digit ?? null,
  hintTarget: (state) => sdHint(state)?.cell ?? null,
  feel(before, after, index) {
    const keys = sudokuKeys(after);
    if (index < keys.squares || index === keys.notes) return { sound: "pick", haptic: "tap" };
    const cell = after.selected;
    const v = after.marks[cell];
    if (v && clashingSquares(after.marks, sdShape(after)).has(cell)) return { sound: "clash", haptic: "clash" };
    if (v && v !== before.marks[cell]) return { sound: "fill", haptic: "tap" };
    return after.notes[cell] !== before.notes[cell] && after.notes[cell] ? { sound: "cross", haptic: "tap" } : { sound: "clear", haptic: null };
  },
  counter: (state) => ["Filled", `${state.marks.filter(Boolean).length}/${state.size * state.size}`],
  showMoves: false,
  clashes: (state) => clashingSquares(state.marks, sdShape(state)),
  // Upright, the keys sit in two rows under the grid; held sideways ("wide"), in three columns beside it.
  grid(state, { wide = false } = {}) {
    if (wide) return [state.size + 0.3 + 3, state.size];
    return [state.size, state.size + 0.3 + 2];
  },
  cellCount: (state) => state.size * state.size + state.size + 2,
  boardVars: (state) => ({ "--n": state.size }),
  place(state, index, { wide = false } = {}) {
    const { size } = state;
    const keys = sudokuKeys(state);
    if (index < keys.squares) return { row: Math.floor(index / size) + 1, col: (index % size) + 1 };
    const half = Math.ceil(size / 2);
    if (wide) {
      // Column size + 1 is a thin spacer; the number keys fill the three columns after it.
      const keyRows = size / 3;
      if (index === keys.notes) return { row: keyRows + 1, col: size + 2, span: 3 };
      if (index === keys.erase) return { row: keyRows + 2, col: size + 2, span: 3 };
      const d = index - keys.squares;
      return { row: Math.floor(d / 3) + 1, col: size + 2 + (d % 3) };
    }
    // Row size + 1 is a thin spacer.
    if (index === keys.notes) return { row: size + 3, col: 1, span: half };
    if (index === keys.erase) return { row: size + 3, col: half + 1, span: size - half };
    return { row: size + 2, col: index - keys.squares + 1 };
  },
  // `keys`: the board has buttons under it, so hint messages go above the board, never over them.
  look: { gap: 0, wide: true, keys: true },
};

// ---------- Bridges ----------

const brHints = new WeakMap(); // worked out once per state
const brHint = (state) => {
  if (!brHints.has(state)) brHints.set(state, nextBridgesHint(state));
  return brHints.get(state);
};
const brIslandAt = (state, cell) => state.islands.findIndex((island) => island.cell === cell);
const brLinkBetween = (state, a, b) => state.links.findIndex((link) => (link.a === a && link.b === b) || (link.a === b && link.b === a));
/** One more bridge on link `k` (2 goes back to 0). Blocked when a new bridge would cross another. */
function brCycle(state, k) {
  const counts = state.counts.slice();
  if (counts[k] === 0 && state.crossings[k].some((j) => counts[j] > 0)) return { ...state, selected: null, blocked: (state.blocked ?? 0) + 1 };
  counts[k] = (counts[k] + 1) % 3;
  return { ...state, counts, selected: null, history: [...state.history, state.counts] };
}
/** Squares a link's bridge passes over, and its two islands. */
const brLinkCells = (state, k) => [state.islands[state.links[k].a].cell, state.islands[state.links[k].b].cell, ...state.links[k].path];

const bridges = {
  id: "bridges",
  name: "Bridges",
  emoji: "🌉",
  tagline: "Link every island with the right number of bridges",
  addedLater: true,
  sizes: Object.fromEntries(Object.entries(BRIDGES_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "Each circle is an island. Its number is how many bridges must touch it.",
    "Bridges go straight across or straight up and down between two islands, never diagonally, and <strong>never cross</strong> another bridge.",
    "Two islands can share <strong>one or two</strong> bridges, no more.",
    "When you're done, every island must be linked into <strong>one group</strong>, so you can walk from any island to any other.",
    "Drag from one island to another to add a bridge (or tap one, then the other). Do it again for a double bridge, and a third time to take them away. You can also tap a bridge to change it.",
    "An island turns green when it has all its bridges, and red if it has too many. Every puzzle has one answer you can reach by logic — tap 💡 Hint to see the next bridge and why.",
  ],
  create(level, seed) {
    const { size, islands, links, crossings, solution } = createBridges(level, seed);
    return { size, islands, links, crossings, solution, counts: links.map(() => 0), selected: null, blocked: 0, history: [], par: null };
  },
  restart: (state) => ({ ...state, counts: state.links.map(() => 0), selected: null, history: [] }),
  tap(state, index) {
    const island = brIslandAt(state, index);
    if (island !== -1) {
      if (state.selected === null || state.selected === island) return { state: { ...state, selected: state.selected === island ? null : island }, moved: 0 };
      const k = brLinkBetween(state, state.selected, island);
      if (k === -1) return { state: { ...state, selected: island }, moved: 0 };
      const next = brCycle(state, k);
      return { state: next, moved: next.counts === state.counts ? 0 : 1 };
    }
    // Tapping a bridge changes it: one becomes two, two become none.
    const k = state.links.findIndex((link, j) => state.counts[j] > 0 && link.path.includes(index));
    if (k === -1) return { state: state.selected === null ? state : { ...state, selected: null }, moved: 0 };
    return { state: brCycle(state, k), moved: 1 };
  },
  // Dragging from an island to another adds a bridge between them.
  traces: true,
  paintValue: () => null,
  paint(state, index, { first = false } = {}) {
    const island = brIslandAt(state, index);
    if (island === -1) return state;
    if (first) return { ...state, selected: island };
    if (state.selected === null || state.selected === island) return state;
    const k = brLinkBetween(state, state.selected, island);
    if (k === -1) return state;
    return { ...brCycle(state, k), selected: island };
  },
  paintFeel: () => ({ sound: "pick", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, counts: state.history.at(-1), selected: null, history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => bridgesSolved(state.islands, state.links, state.counts),
  winText: () => "Every island is linked!",
  notice: (before, after) => ((after.blocked ?? 0) > (before.blocked ?? 0) ? "Bridges can't cross another bridge." : null),
  // The two islands and the squares the bridge passes over.
  hint(state) {
    const next = brHint(state);
    if (!next) return null;
    const cells = brLinkCells(state, next.link);
    if (next.rule === "ahead") for (const k of next.group) if (!cells.includes(state.islands[k].cell)) cells.push(state.islands[k].cell);
    return cells;
  },
  hintText(state) {
    const next = brHint(state);
    if (!next) return "Nothing left to work out.";
    const { a, b } = state.links[next.link];
    const pair = `the ${state.islands[a].need} and the ${state.islands[b].need}`;
    if (next.wrong) {
      const taps = state.counts[next.link] === 2 ? "Tap it once to take both away." : "Tap it twice to take it away.";
      return `There shouldn't be ${state.counts[next.link] === 2 ? "two bridges" : "a bridge"} between ${pair} (outlined). ${taps}`;
    }
    if (next.rule === "ahead") {
      return `The outlined islands are cut off from the rest; their only way out is between ${pair}. Add a bridge there.`;
    }
    const island = state.islands[next.island];
    const other = state.islands[next.island === a ? b : a];
    const { rest } = next; // how many more bridges the island's other neighbors could take
    const reach = rest === 0 ? `it can only still reach the ${other.need}` : `its other neighbors can take only ${rest}`;
    // Say so when a link to a neighbor was ruled out because it would cut a pair off.
    const cutOff = (want) => state.links.some(({ a: x, b: y }, k) => (x === next.island || y === next.island) && k !== next.link
      && state.islands[x].need === want && state.islands[y].need === want);
    const note = island.need === 1 && cutOff(1) ? " (Joined to the other 1, the pair would be cut off.)"
      : island.need === 2 && cutOff(2) ? " (Two 2s with a double bridge would be cut off.)" : "";
    // When both islands have the same number, say which one: the left or right, upper or lower.
    let which = `This ${island.need}`;
    if (island.need === other.need) {
      const across = Math.floor(island.cell / state.size) === Math.floor(other.cell / state.size);
      const first = island.cell < other.cell;
      which = `The ${across ? (first ? "left" : "right") : (first ? "upper" : "lower")} ${island.need}`;
    }
    return `${which} needs ${next.left} more; ${reach}.${note} Add a bridge between ${pair}.`;
  },
  feel(before, after) {
    if ((after.blocked ?? 0) > (before.blocked ?? 0)) return { sound: "clash", haptic: "clash" };
    if (after.counts === before.counts) return { sound: "pick", haptic: "tap" };
    const more = after.counts.reduce((x, y) => x + y, 0) > before.counts.reduce((x, y) => x + y, 0);
    return more ? { sound: "fill", haptic: "tap" } : { sound: "clear", haptic: null };
  },
  counter(state) {
    const totals = bridgeTotals(state.islands, state.links, state.counts);
    return ["Done", `${state.islands.filter((island, k) => totals[k] === island.need).length}/${state.islands.length}`];
  },
  showMoves: false,
  grid: (state) => [state.size, state.size],
  place: (state, index) => ({ row: Math.floor(index / state.size) + 1, col: (index % state.size) + 1 }),
  boardVars: (state) => ({ "--cols": state.size }),
  /** The bridges, drawn under the islands, and a hinted bridge as a dashed orange line. */
  extras(state, { hint = null } = {}) {
    const point = (cell) => [(cell % state.size) + 0.5, Math.floor(cell / state.size) + 0.5];
    const lines = [];
    const draw = (k, count, className) => {
      const [x1, y1] = point(state.islands[state.links[k].a].cell);
      const [x2, y2] = point(state.islands[state.links[k].b].cell);
      const across = y1 === y2;
      const offsets = count === 2 ? [-0.12, 0.12] : [0];
      for (const o of offsets) {
        const [dx, dy] = across ? [0, o] : [o, 0];
        lines.push(`<line class="${className}" x1="${x1 + dx}" y1="${y1 + dy}" x2="${x2 + dx}" y2="${y2 + dy}"/>`);
      }
    };
    state.counts.forEach((count, k) => { if (count) draw(k, count, "br-bridge"); });
    const next = hint === null ? null : brHint(state);
    if (next && !next.wrong) draw(next.link, 1, "br-preview");
    return [{
      row: "1 / -1",
      col: "1 / -1",
      className: "br-lines",
      html: `<svg viewBox="0 0 ${state.size} ${state.size}" preserveAspectRatio="none" aria-hidden="true">${lines.join("")}</svg>`,
      label: `${state.counts.reduce((x, y) => x + y, 0)} bridges`,
    }];
  },
  look: { gap: 0 },
};

// ---------- Light Up ----------

const LU_NEXT = new Map([[null, LU_BULB], [LU_BULB, LU_DOT], [LU_DOT, null]]); // a tap goes empty → bulb → ✕ → empty
const luHints = new WeakMap(); // worked out once per state
const luHint = (state) => {
  if (!luHints.has(state)) luHints.set(state, nextLightUpHint(state));
  return luHints.get(state);
};
const luS = (n) => (n === 1 ? "" : "s");

const lightUp = {
  id: "light-up",
  name: "Light Up",
  emoji: "🔦",
  tagline: "Light every square",
  addedLater: true,
  added: "2026-12-11", // Home marks it NEW for a few weeks after this day, until it's played
  sizes: Object.fromEntries(Object.entries(LIGHTUP_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "Put <strong>bulbs</strong> in the open squares until <strong>every open square is lit</strong> (turns yellow).",
    "A bulb lights its own square and shines along its row and column until a black wall stops it.",
    "<strong>No bulb may shine on another bulb.</strong>",
    "A number on a wall says exactly how many bulbs touch it, above, below, left and right. Walls without a number can have any.",
    "Tap a square for a bulb, again for ✕ (no bulb here), and a third time to clear it. Drag to do the same to several squares.",
    "Mistakes turn red. Every puzzle has one answer you can reach by logic, with no guessing — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, walls, solution } = createLightUp(level, seed);
    return { size, walls, solution, marks: walls.map(() => null), history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.walls.map(() => null), history: [] }),
  tap(state, index) {
    if (state.walls[index] !== null) return { state, moved: 0 };
    const marks = state.marks.slice();
    marks[index] = LU_NEXT.get(marks[index]);
    return { state: { ...state, marks, history: [...state.history, state.marks] }, moved: 1 };
  },
  // Dragging does what a tap on the first square would, to every square that matches it.
  paintValue: (state, start) => (state.walls[start] !== null ? undefined : LU_NEXT.get(state.marks[start])),
  paint(state, index, { first = false, value, from }) {
    if (value === undefined || state.walls[index] !== null || state.marks[index] !== from) return state;
    const marks = state.marks.slice();
    marks[index] = value;
    return { ...state, marks, history: first ? [...state.history, state.marks] : state.history };
  },
  paintFeel: (value) => ({ sound: value === null ? "clear" : value === LU_BULB ? "light" : "cross", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, marks: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => lightUpSolved(state.walls, state.size, state.marks),
  winText: () => "Every square is lit!",
  // The square to mark first, then the squares that show why (outlined too).
  hint(state) {
    const next = luHint(state);
    if (!next) return null;
    const why = [next.wall, next.dark].filter((i) => i !== undefined && i !== next.cell);
    const others = next.rule === "number" ? next.open.filter((i) => i !== next.cell) : [];
    return [next.cell, ...why, ...others];
  },
  hintText(state) {
    const next = luHint(state);
    if (!next) return "Nothing left to work out.";
    if (next.wrong) {
      return next.value === LU_DOT
        ? "The glowing bulb doesn't belong there. Tap it once to change it to ✕."
        : "The glowing square needs a bulb, not ✕. Tap it twice (✕ → empty → bulb).";
    }
    const n = next.wall === undefined ? null : state.walls[next.wall];
    if (next.rule === "number") {
      const { need } = next;
      return need === next.open.length && need > 1
        ? `The outlined ${n} needs ${need} more bulbs and has just ${need} open squares beside it, so all of them get bulbs. Tap the glowing one.`
        : `The outlined ${n} needs ${need} more bulb${luS(need)}, and the glowing square is its only open square left. Tap it once for a bulb.`;
    }
    if (next.rule === "only") {
      return next.dark === next.cell
        ? "Nothing else can light the glowing square: every square in its row and column is lit or ✕. So it needs a bulb itself. Tap it once."
        : "The outlined square can only be lit from the glowing square; every other square in its line is lit or ✕. Tap it once for a bulb.";
    }
    if (next.rule === "full") {
      return n === 0
        ? "The outlined 0 can't touch any bulb, so the glowing square can't have one. Mark it ✕ (tap twice)."
        : `The outlined ${n} already has its ${n} bulb${luS(n)}, so the glowing square can't have one. Mark it ✕ (tap twice).`;
    }
    return next.dark !== undefined
      ? "A bulb on the glowing square would leave the outlined square with no way to be lit. Mark it ✕ (tap twice)."
      : `A bulb on the glowing square would leave the outlined ${n} without room for its bulbs. Mark it ✕ (tap twice).`;
  },
  /** What a hint suggests for its square: a bulb or a ✕, shown faintly inside it. */
  hintPreview: (state) => luHint(state)?.value ?? null,
  hintTarget: (state) => luHint(state)?.cell ?? null,
  feel(before, after, index) {
    const m = after.marks[index];
    if (m === LU_BULB && luBroken(after.walls, after.size, after.marks).has(index)) return { sound: "clash", haptic: "clash" };
    return { sound: m === null ? "clear" : m === LU_BULB ? "light" : "cross", haptic: m === null ? null : "tap" };
  },
  counter(state) {
    const lit = litSquares(state.walls, state.size, state.marks);
    const whites = state.walls.filter((v) => v === null).length;
    return ["Lit", `${state.walls.filter((v, i) => v === null && lit[i]).length}/${whites}`];
  },
  showMoves: false,
  clashes: (state) => luBroken(state.walls, state.size, state.marks),
  grid: (state) => [state.size, state.size],
  look: { gap: 0 },
};

// ---------- Tents ----------

const TN_NEXT = new Map([[null, TN_TENT], [TN_TENT, TN_GRASS], [TN_GRASS, null]]); // a tap goes empty → tent → ✕ → empty
const tnHints = new WeakMap(); // worked out once per state
const tnHint = (state) => {
  if (!tnHints.has(state)) tnHints.set(state, nextTentsHint(state));
  return tnHints.get(state);
};
const tnS = (n) => (n === 1 ? "" : "s");
const tnLineName = (line) => `${line.kind} ${line.n + 1}`;
const tnLineCells = (size, line) => Array.from({ length: size }, (_, k) => (line.kind === "row" ? line.n * size + k : k * size + line.n));
const tnNeed = (state, line) => (line.kind === "row" ? state.rows[line.n] : state.cols[line.n]);

const tents = {
  id: "tents",
  name: "Tents",
  emoji: "⛺",
  tagline: "Pitch a tent beside every tree",
  addedLater: true,
  added: "2026-12-14", // Home marks it NEW for a few weeks after this day, until it's played
  sizes: Object.fromEntries(Object.entries(TENTS_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "Every 🌳 tree gets <strong>one tent of its own</strong>, in a square right beside it: above, below, left or right (not at a corner).",
    "<strong>Tents never touch</strong> each other, not even at a corner.",
    "The numbers above each column and beside each row say how many tents that line has.",
    "Tap a square for a tent, again for ✕ (grass, no tent), and a third time to clear it. Drag across empty squares to mark them all ✕.",
    "Tents that touch turn red, and a number turns red when its line has too many. Every puzzle has one answer you can reach by logic — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, trees, rows, cols, solution } = createTents(level, seed);
    return { size, trees, rows, cols, solution, marks: trees.map(() => null), history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.trees.map(() => null), history: [] }),
  tap(state, index) {
    if (state.trees[index]) return { state, moved: 0 };
    const marks = state.marks.slice();
    marks[index] = TN_NEXT.get(marks[index]);
    return { state: { ...state, marks, history: [...state.history, state.marks] }, moved: 1 };
  },
  // Tents never sit side by side, so a drag marks grass: from an empty square it marks empty
  // squares ✕, and from a ✕ it clears ✕s. Starting on a tent does nothing.
  paintValue: (state, start) => (state.trees[start] || state.marks[start] === TN_TENT ? undefined : state.marks[start] === TN_GRASS ? null : TN_GRASS),
  paint(state, index, { first = false, value }) {
    if (value === undefined || state.trees[index]) return state;
    if (state.marks[index] !== (value === null ? TN_GRASS : null)) return state;
    const marks = state.marks.slice();
    marks[index] = value;
    return { ...state, marks, history: first ? [...state.history, state.marks] : state.history };
  },
  paintFeel: (value) => ({ sound: value === null ? "clear" : "cross", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, marks: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => tentsSolved(state.trees, state.size, state.rows, state.cols, state.marks),
  winText: () => "Every tree has its tent!",
  // The square to mark first, then the squares that show why (outlined too).
  hint(state) {
    const next = tnHint(state);
    if (!next) return null;
    const why = [];
    if (next.tent !== undefined) why.push(next.tent);
    if (next.tree !== undefined) why.push(next.tree);
    if (next.trees) why.push(...next.trees);
    if (next.run) why.push(...next.run);
    else if (next.line) why.push(...tnLineCells(state.size, next.line).filter((i) => !state.trees[i]));
    return [next.cell, ...new Set(why.filter((i) => i !== next.cell))];
  },
  hintText(state) {
    const next = tnHint(state);
    if (!next) return "Nothing left to work out.";
    if (next.wrong) {
      return next.value === TN_GRASS
        ? "The glowing tent doesn't belong there. Tap it once to change it to ✕."
        : "The glowing square needs a tent, not ✕. Tap it twice (✕ → empty → tent).";
    }
    const mark = "Mark it ✕ (tap twice).";
    const line = next.line ? tnLineName(next.line) : "";
    const Line = line && line[0].toUpperCase() + line.slice(1);
    switch (next.rule) {
      case "touch": return `The glowing square touches the outlined tent, and tents never touch, even at a corner. ${mark}`;
      case "full": return tnNeed(state, next.line) === 0
        ? `${Line} has no tents (its number is 0), so the glowing square can't have one. ${mark}`
        : `${Line} already has its ${tnNeed(state, next.line)} tent${tnS(tnNeed(state, next.line))}, so the glowing square can't have one. ${mark}`;
      case "fill": return next.need === 1
        ? `${Line} needs 1 more tent, and the glowing square is its only open square. Tap it once for a tent.`
        : `${Line} needs ${next.need} more tents and has just ${next.need} open squares, so they're all tents. Tap the glowing one.`;
      case "notree": return `The glowing square has no tree beside it (above, below, left or right), so it can't have a tent. ${mark}`;
      case "taken": return `Every tree beside the glowing square already has a tent of its own, so it can't have one. ${mark}`;
      case "tree": return "The outlined tree still needs its tent, and the glowing square is the only open square beside it. Tap it once.";
      case "room": return `${Line} needs ${next.need} more tent${tnS(next.need)}, all its open squares can fit. So the outlined stretch has one on every other square. Tap the glowing one.`;
      default: break;
    }
    // The look-ahead step.
    if (next.value === TN_GRASS) {
      return next.tree !== undefined
        ? `A tent on the glowing square would leave the outlined tree no square for its tent. ${mark}`
        : `A tent on the glowing square would leave ${line} without room for its tents. ${mark}`;
    }
    return next.tree !== undefined
      ? "Without a tent on the glowing square, the outlined tree would have no square left for its tent. Tap it once."
      : `Without a tent on the glowing square, ${line} wouldn't have room for its tents. Tap it once.`;
  },
  /** What a hint suggests for its square: a tent or a ✕, shown faintly inside it. */
  hintPreview: (state) => tnHint(state)?.value ?? null,
  hintTarget: (state) => tnHint(state)?.cell ?? null,
  feel(before, after, index) {
    const m = after.marks[index];
    if (m === TN_TENT && touchingTents(after.size, after.marks).has(index)) return { sound: "clash", haptic: "clash" };
    return { sound: m === null ? "clear" : m === TN_TENT ? "fill" : "cross", haptic: m === null ? null : "tap" };
  },
  counter: (state) => ["Tents", `${state.marks.filter((m) => m === TN_TENT).length}/${state.trees.filter(Boolean).length}`],
  showMoves: false,
  clashes: (state) => touchingTents(state.size, state.marks),
  // The counts sit above and to the left of the squares, in a band a little narrower than a square.
  grid: (state) => [state.size + 0.7, state.size + 0.7],
  cellCount: (state) => state.size * state.size,
  boardVars: (state) => ({ "--n": state.size }),
  place: (state, index) => ({ row: Math.floor(index / state.size) + 2, col: (index % state.size) + 2 }),
  /** The tent counts: done ones fade, too many turn red, and a hinted line's count lights up. */
  extras(state, { hint = null } = {}) {
    const next = hint === null ? null : tnHint(state);
    const items = [];
    for (const kind of ["row", "column"]) {
      for (let n = 0; n < state.size; n++) {
        const line = { kind, n };
        const need = tnNeed(state, line);
        const have = tentsIn(tnLineCells(state.size, line), state.marks);
        const isHint = next?.line && next.line.kind === kind && next.line.n === n;
        items.push({
          row: kind === "row" ? n + 2 : 1,
          col: kind === "row" ? 1 : n + 2,
          className: `clue tn-count${have === need ? " is-done" : have > need ? " is-over" : ""}${isHint ? " is-hint" : ""}`,
          html: String(need),
          label: `${kind} ${n + 1}: ${need} tent${tnS(need)}${have > need ? ", too many" : have === need ? ", done" : ""}`,
        });
      }
    }
    return items;
  },
  look: { gap: 0, min: 26 },
};

// ---------- Star Battle ----------

const SB_NEXT = new Map([[null, SB_STAR], [SB_STAR, SB_DOT], [SB_DOT, null]]); // a tap goes empty → star → ✕ → empty
const sbHints = new WeakMap(); // worked out once per state
const sbHint = (state) => {
  if (!sbHints.has(state)) sbHints.set(state, nextStarBattleHint(state));
  return sbHints.get(state);
};
/** "row 3", "column 2" or "the outlined region". */
const sbName = (unit) => (unit.kind === "region" ? "the outlined region" : `${unit.kind} ${unit.n + 1}`);
const sbCap = (text) => text[0].toUpperCase() + text.slice(1);
const sbList = (items) => (items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

const starBattle = {
  id: "star-battle",
  name: "Star Battle",
  emoji: "⭐",
  tagline: "Two stars in every row, column and region",
  addedLater: true,
  added: "2026-12-14",
  sizes: Object.fromEntries(Object.entries(STARBATTLE_LEVELS).map(([level, { size }]) => [level, `${size}×${size} · 2 stars`])),
  rules: [
    "Place <strong>two stars</strong> in every row, every column and every region (the areas with thick borders).",
    "<strong>Stars never touch</strong> each other, not even at a corner.",
    "Tap a square for a star, again for ✕ (no star here), and a third time to clear it. Drag across empty squares to mark them all ✕.",
    "Stars that touch, or a third star in a line or region, turn red. Every puzzle has one answer you can reach by logic — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, regions, solution } = createStarBattle(level, seed);
    return { size, regions, solution, marks: regions.map(() => null), history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.regions.map(() => null), history: [] }),
  tap(state, index) {
    const marks = state.marks.slice();
    marks[index] = SB_NEXT.get(marks[index]);
    return { state: { ...state, marks, history: [...state.history, state.marks] }, moved: 1 };
  },
  // A drag marks ✕: from an empty square it marks empty squares ✕, and from a ✕ it clears ✕s.
  paintValue: (state, start) => (state.marks[start] === SB_STAR ? undefined : state.marks[start] === SB_DOT ? null : SB_DOT),
  paint(state, index, { first = false, value }) {
    if (value === undefined || state.marks[index] !== (value === null ? SB_DOT : null)) return state;
    const marks = state.marks.slice();
    marks[index] = value;
    return { ...state, marks, history: first ? [...state.history, state.marks] : state.history };
  },
  paintFeel: (value) => ({ sound: value === null ? "clear" : "cross", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, marks: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => starsPlaced(state.regions, state.size, state.marks),
  winText: () => "Every star in its place!",
  // The square to mark first, then the squares that show why (outlined too).
  hint(state) {
    const next = sbHint(state);
    if (!next) return null;
    const why = [];
    if (next.star !== undefined) why.push(next.star);
    if (next.unit) why.push(...next.unit.cells);
    if (next.rule === "group") for (const u of [...next.group, ...next.spans]) if (u.kind === "region") why.push(...u.cells);
    return [next.cell, ...new Set(why.filter((i) => i !== next.cell))];
  },
  hintText(state) {
    const next = sbHint(state);
    if (!next) return "Nothing left to work out.";
    if (next.wrong) {
      return next.value === SB_DOT
        ? "The glowing star doesn't belong there. Tap it once to change it to ✕."
        : "The glowing square needs a star, not ✕. Tap it twice (✕ → empty → star).";
    }
    const mark = "Mark it ✕ (tap twice).";
    const unit = next.unit ? sbName(next.unit) : "";
    switch (next.rule) {
      case "touch": return `The glowing square touches the outlined star, and stars never touch, even at a corner. ${mark}`;
      case "full": return `${sbCap(unit)} already has its 2 stars, so the glowing square can't have one. ${mark}`;
      case "fill": return next.need === 1
        ? `${sbCap(unit)} needs 1 more star, and the glowing square is its only open square. Tap it once for a star.`
        : `${sbCap(unit)} needs 2 more stars and has just 2 open squares, so both get stars. Tap the glowing one.`;
      case "group": {
        const regionsFirst = next.group[0].kind === "region";
        const lines = regionsFirst ? next.spans : next.group;
        const lineWords = `${lines[0].kind}${lines.length > 1 ? "s" : ""} ${sbList(lines.map((u) => String(u.n + 1)))}`;
        const count = regionsFirst ? next.group.length : next.spans.length;
        const regionWords = count === 1 ? "the outlined region" : `the ${count} outlined regions`;
        return regionsFirst
          ? `The stars of ${regionWords} must go in ${lineWords}, filling ${lines.length > 1 ? "them" : "it"}. So the glowing square can't have one. ${mark}`
          : `The stars of ${lineWords} must go in ${regionWords}, filling ${count > 1 ? "them" : "it"}. So the glowing square can't have one. ${mark}`;
      }
      case "deep": return `A star on the glowing square would force ${next.forced} more star${next.forced === 1 ? "" : "s"} and leave ${unit} without room for its stars. ${mark}`;
      default: break;
    }
    return next.value === SB_DOT
      ? `A star on the glowing square would leave ${unit} without room for its stars. ${mark}`
      : `Without a star on the glowing square, ${unit} couldn't fit its stars. Tap it once for a star.`;
  },
  /** What a hint suggests for its square: a star or a ✕, shown faintly inside it. */
  hintPreview: (state) => sbHint(state)?.value ?? null,
  hintTarget: (state) => sbHint(state)?.cell ?? null,
  feel(before, after, index) {
    const m = after.marks[index];
    if (m === SB_STAR && clashingStars(after.regions, after.size, after.marks).has(index)) return { sound: "clash", haptic: "clash" };
    return { sound: m === null ? "clear" : m === SB_STAR ? "queen" : "cross", haptic: m === null ? null : "tap" };
  },
  counter: (state) => ["Stars", `${state.marks.filter((m) => m === SB_STAR).length}/${state.size * 2}`],
  showMoves: false,
  clashes: (state) => clashingStars(state.regions, state.size, state.marks),
  grid: (state) => [state.size, state.size],
  look: { gap: 0 },
};

// ---------- Kakuro ----------

// The board's buttons: the squares, then the number keys 1–9, then Notes and Erase.
export const kakuroKeys = (state) => {
  const squares = state.size * state.size;
  return { squares, digit: (d) => squares + d - 1, notes: squares + 9, erase: squares + 10 };
};
const kkHints = new WeakMap(); // worked out once per state
const kkHint = (state) => {
  if (!kkHints.has(state)) kkHints.set(state, nextKakuroHint(state));
  return kkHints.get(state);
};
/** Numbers as short text: "1–3, 5 or 7". */
function kkNumbers(digits) {
  const parts = [];
  for (let k = 0; k < digits.length; k++) {
    let end = k;
    while (end + 1 < digits.length && digits[end + 1] === digits[end] + 1) end++;
    parts.push(end - k >= 2 ? `${digits[k]}–${digits[end]}` : end > k ? `${digits[k]}, ${digits[end]}` : String(digits[k]));
    k = end;
  }
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} or ${parts.at(-1)}` : parts[0];
}
/** "needs 13 from 2 (4–9)", or "needs 6" for the last open square. */
function kkNeeds(run, values) {
  const { sum, open, options } = runLeft(run, values);
  return open === 1 ? `needs ${sum}` : `needs ${sum} from ${open} (${kkNumbers(options)})`;
}

const kakuro = {
  id: "kakuro",
  name: "Kakuro",
  emoji: "➕",
  tagline: "A crossword with numbers that add up",
  addedLater: true,
  added: "2026-12-14",
  sizes: Object.fromEntries(Object.entries(KAKURO_LEVELS).map(([level, { size }]) => [level, `${size - 1}×${size - 1}`])),
  rules: [
    "Fill every white square with a number from <strong>1 to 9</strong>.",
    "A number on a dark square is a <strong>total</strong>: the one above the line is for the white squares to its right, the one below the line for the squares under it.",
    "<strong>No number repeats</strong> within one total's run of squares. So a total of 4 in two squares can only be 1 + 3.",
    "Tap a square, then a number key. Turn on <strong>Notes</strong> to jot small possible numbers.",
    "Repeats turn red, and so does a total that's gone wrong. Every puzzle has one answer you can reach by logic — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, clues, solution } = createKakuro(level, seed);
    return { size, clues, solution, values: clues.map(() => 0), notes: clues.map(() => 0), selected: null, notesMode: false, history: [], par: null };
  },
  restart: (state) => ({ ...state, values: state.clues.map(() => 0), notes: state.clues.map(() => 0), selected: null, notesMode: false, history: [] }),
  tap(state, index) {
    const keys = kakuroKeys(state);
    if (index < keys.squares) {
      if (state.clues[index] || state.selected === index) return { state, moved: 0 };
      return { state: { ...state, selected: index }, moved: 0 };
    }
    if (index === keys.notes) return { state: { ...state, notesMode: !state.notesMode }, moved: 0 };
    const cell = state.selected;
    if (cell === null) return { state, moved: 0 };
    const saved = [...state.history, { values: state.values, notes: state.notes }];
    const values = state.values.slice();
    const notes = state.notes.slice();
    if (index === keys.erase) {
      if (!values[cell] && !notes[cell]) return { state, moved: 0 };
      values[cell] = 0;
      notes[cell] = 0;
      return { state: { ...state, values, notes, history: saved }, moved: 1 };
    }
    const digit = index - keys.squares + 1;
    if (state.notesMode && !values[cell]) {
      notes[cell] ^= 1 << digit;
      return { state: { ...state, notes, history: saved }, moved: 1 };
    }
    if (values[cell] === digit) {
      values[cell] = 0;
    } else {
      values[cell] = digit;
      notes[cell] = 0;
      // It can't be anywhere else in its two runs.
      const { runs, of } = kkRuns(state.clues, state.size);
      for (const r of of[cell]) for (const j of runs[r].cells) notes[j] &= ~(1 << digit);
    }
    return { state: { ...state, values, notes, history: saved }, moved: 1 };
  },
  undo: (state) => (state.history.length ? { ...state, ...state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => kakuroSolved(state.clues, state.size, state.values),
  winText: () => "Every total adds up!",
  // The square first, then the runs (and their totals) that explain it.
  hint(state) {
    const next = kkHint(state);
    if (!next) return null;
    const runs = next.wrong ? [] : next.rule === "cross" ? [next.across, next.down] : [next.run];
    const why = runs.flatMap((run) => [run.clue, ...run.cells]);
    return [next.cell, ...new Set(why.filter((i) => i !== next.cell))];
  },
  hintText(state) {
    const next = kkHint(state);
    if (!next) return "Nothing left to work out.";
    const { cell, digit } = next;
    const taps = state.selected === cell ? `Tap the ${digit} key.` : `Tap it, then the ${digit} key.`;
    if (next.wrong) return `The glowing ${state.values[cell]} isn't right: that square is ${digit}. ${taps}`;
    if (next.rule === "cross") {
      return `Across ${kkNeeds(next.across, state.values)}; down ${kkNeeds(next.down, state.values)}. Only ${digit} fits both. ${taps}`;
    }
    const { sum, open } = runLeft(next.run, state.values);
    if (next.rule === "only") {
      return `Every way to make ${sum} from ${open} different numbers uses ${digit}, and only the glowing square in this run can be ${digit}. ${taps}`;
    }
    return `The run's other open squares can only be ${kkNumbers(digitsOfMask(next.allowed))}, so to make ${sum} the glowing square is ${digit}. ${taps}`;
  },
  hintPreview: (state) => kkHint(state)?.digit ?? null,
  hintTarget: (state) => kkHint(state)?.cell ?? null,
  feel(before, after, index) {
    const keys = kakuroKeys(after);
    if (index < keys.squares || index === keys.notes) return { sound: "pick", haptic: "tap" };
    const cell = after.selected;
    const v = after.values[cell];
    if (v && kkClashes(after.clues, after.size, after.values).has(cell)) return { sound: "clash", haptic: "clash" };
    if (v && v !== before.values[cell]) return { sound: "fill", haptic: "tap" };
    return after.notes[cell] !== before.notes[cell] && after.notes[cell] ? { sound: "cross", haptic: "tap" } : { sound: "clear", haptic: null };
  },
  counter: (state) => ["Filled", `${state.values.filter(Boolean).length}/${state.clues.filter((c) => !c).length}`],
  showMoves: false,
  clashes: (state) => kkClashes(state.clues, state.size, state.values),
  /** Totals that can't be right any more: { across: Set, down: Set } of clue squares. */
  wrongTotals(state) {
    const { runs } = kkRuns(state.clues, state.size);
    const wrong = { across: new Set(), down: new Set() };
    for (const run of runs) if (runIsWrong(run, state.values)) wrong[run.dir].add(run.clue);
    return wrong;
  },
  // Upright, the keys sit in two rows under the grid; held sideways ("wide"), in three columns beside it.
  grid(state, { wide = false } = {}) {
    if (wide) return [state.size + 0.3 + 3, Math.max(state.size, 5)];
    return [state.size, state.size + 0.3 + 2];
  },
  cellCount: (state) => state.size * state.size + 11,
  boardVars: (state) => ({ "--n": state.size }),
  place(state, index, { wide = false } = {}) {
    const { size } = state;
    const keys = kakuroKeys(state);
    if (index < keys.squares) return { row: Math.floor(index / size) + 1, col: (index % size) + 1 };
    if (wide) {
      if (index === keys.notes) return { row: 4, col: size + 2, span: 3 };
      if (index === keys.erase) return { row: 5, col: size + 2, span: 3 };
      const d = index - keys.squares;
      return { row: Math.floor(d / 3) + 1, col: size + 2 + (d % 3) };
    }
    // Row size + 1 is a thin spacer. The first key row has 1 to `size`; the second the rest of
    // the numbers, then Notes and Erase sharing what's left.
    const d = index - keys.squares; // 0–8 for the numbers
    if (index < keys.notes) return d < size ? { row: size + 2, col: d + 1 } : { row: size + 3, col: d - size + 1 };
    const used = 9 - size;
    const room = size - used;
    const notesSpan = Math.ceil(room / 2);
    if (index === keys.notes) return { row: size + 3, col: used + 1, span: notesSpan };
    return { row: size + 3, col: used + 1 + notesSpan, span: room - notesSpan };
  },
  look: { gap: 0, wide: true, keys: true },
};

// ---------- Math Cages ----------

const cgHints = new WeakMap(); // worked out once per state
const cgHint = (state) => {
  if (!cgHints.has(state)) cgHints.set(state, nextCagesHint(state));
  return cgHints.get(state);
};
const cgList = (nums) => (nums.length === 1 ? String(nums[0]) : `${nums.slice(0, -1).join(", ")} and ${nums.at(-1)}`);
const cgOr = (nums) => (nums.length === 1 ? String(nums[0]) : `${nums.slice(0, -1).join(", ")} or ${nums.at(-1)}`);
/** The board's buttons: the squares, then the number keys, Notes and Erase (laid out like Sudoku's). */
const cgKeys = (state) => sudokuKeys(state);

const cages = {
  id: "cages",
  name: "Math Cages",
  emoji: "🧮",
  tagline: "Every number once per line, and the cages add up",
  addedLater: true,
  added: "2026-12-14",
  sizes: { easy: "4×4 · + −", medium: "5×5 · + − ×", hard: "6×6 · + − × ÷" },
  rules: [
    "Fill the grid so every <strong>row</strong> and every <strong>column</strong> has each number once: 1 to 4 on a 4×4 grid, up to 6 on 6×6.",
    "The thick outlines are <strong>cages</strong>. The numbers in a cage must make the target in its corner with its sign: <strong>+</strong> add, <strong>×</strong> multiply, <strong>−</strong> the bigger minus the smaller, <strong>÷</strong> the bigger divided by the smaller.",
    "A cage of one square just shows its number. A number can repeat inside a cage, as long as it's not in the same row or column.",
    "Tap a square, then a number key. Turn on <strong>Notes</strong> to jot small possible numbers.",
    "Repeats turn red, and so does a full cage that misses its target. Every puzzle has one answer you can reach by logic — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, cages: list, solution } = createCages(level, seed);
    return { size, cages: list, solution, marks: solution.map(() => 0), notes: solution.map(() => 0), selected: null, notesMode: false, history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.solution.map(() => 0), notes: state.solution.map(() => 0), selected: null, notesMode: false, history: [] }),
  tap(state, index) {
    const keys = cgKeys(state);
    if (index < keys.squares) return { state: state.selected === index ? state : { ...state, selected: index }, moved: 0 };
    if (index === keys.notes) return { state: { ...state, notesMode: !state.notesMode }, moved: 0 };
    const cell = state.selected;
    if (cell === null) return { state, moved: 0 };
    const saved = [...state.history, { marks: state.marks, notes: state.notes }];
    const marks = state.marks.slice();
    const notes = state.notes.slice();
    if (index === keys.erase) {
      if (!marks[cell] && !notes[cell]) return { state, moved: 0 };
      marks[cell] = 0;
      notes[cell] = 0;
      return { state: { ...state, marks, notes, history: saved }, moved: 1 };
    }
    const digit = index - keys.squares + 1;
    if (state.notesMode && !marks[cell]) {
      notes[cell] ^= 1 << digit;
      return { state: { ...state, notes, history: saved }, moved: 1 };
    }
    if (marks[cell] === digit) {
      marks[cell] = 0;
    } else {
      marks[cell] = digit;
      notes[cell] = 0;
      // It can't be anywhere else in its row or column.
      const { size } = state;
      for (let k = 0; k < size; k++) {
        notes[Math.floor(cell / size) * size + k] &= ~(1 << digit);
        notes[k * size + (cell % size)] &= ~(1 << digit);
      }
    }
    return { state: { ...state, marks, notes, history: saved }, moved: 1 };
  },
  undo: (state) => (state.history.length ? { ...state, ...state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => cagesSolved(state.cages, state.size, state.marks),
  winText: () => "Every cage on target!",
  // The square first, then its cage (or the row or column) that explains it.
  hint(state) {
    const next = cgHint(state);
    if (!next) return null;
    const why = next.wrong ? [] : next.rule === "hidden" ? next.line.cells : next.cage.cells;
    return [next.cell, ...why.filter((i) => i !== next.cell)];
  },
  hintText(state) {
    const next = cgHint(state);
    if (!next) return "Nothing left to work out.";
    const { cell, digit } = next;
    const taps = state.selected === cell ? `Tap the ${digit} key.` : `Tap it, then the ${digit} key.`;
    if (next.wrong) return `The glowing ${state.marks[cell]} isn't right: that square is ${digit}. ${taps}`;
    if (next.rule === "single") {
      if (next.cage.op === "") return `The glowing square is a cage on its own, so it's just its number, ${digit}. ${taps}`;
      const label = cageLabel(next.cage);
      if (!next.used.length) return `Every way to make ${label} in this cage's ${next.cage.cells.length} squares puts ${digit} here. ${taps}`;
      return `The ${label} cage allows ${cgOr(next.allows)} here, and its row and column already have ${cgList(next.used)}. ${taps}`;
    }
    if (next.rule === "hidden") {
      return `In ${next.line.kind} ${next.line.n + 1}, ${digit} can only go in the glowing square: the other squares' cages, rows or columns rule it out. ${taps}`;
    }
    return `Try every way to make the ${cageLabel(next.cage)} cage with numbers its rows and columns allow: each puts ${digit} here. ${taps}`;
  },
  hintPreview: (state) => cgHint(state)?.digit ?? null,
  hintTarget: (state) => cgHint(state)?.cell ?? null,
  feel(before, after, index) {
    const keys = cgKeys(after);
    if (index < keys.squares || index === keys.notes) return { sound: "pick", haptic: "tap" };
    const cell = after.selected;
    const v = after.marks[cell];
    if (v && cgClashes(after.size, after.marks).has(cell)) return { sound: "clash", haptic: "clash" };
    if (v && v !== before.marks[cell]) return { sound: "fill", haptic: "tap" };
    return after.notes[cell] !== before.notes[cell] && after.notes[cell] ? { sound: "cross", haptic: "tap" } : { sound: "clear", haptic: null };
  },
  counter: (state) => ["Filled", `${state.marks.filter(Boolean).length}/${state.size * state.size}`],
  showMoves: false,
  clashes: (state) => cgClashes(state.size, state.marks),
  /** Which cage each square is in, and the cages that are full but off target. */
  cageInfo: (state) => ({ of: cageOf(state.cages, state.size), wrong: wrongCages(state.cages, state.marks) }),
  // Laid out like Sudoku: keys in two rows under the grid, or in three columns beside it.
  grid(state, { wide = false } = {}) {
    if (wide) return [state.size + 0.3 + 3, state.size];
    return [state.size, state.size + 0.3 + 2];
  },
  cellCount: (state) => state.size * state.size + state.size + 2,
  boardVars: (state) => ({ "--n": state.size }),
  place(state, index, layout = {}) {
    const keys = cgKeys(state);
    const { size } = state;
    if (index < keys.squares || !layout.wide) return sudoku.place(state, index, layout);
    // Sideways, the number keys fill three columns, then Notes and Erase under them.
    const keyRows = Math.ceil(size / 3);
    if (index === keys.notes) return { row: keyRows + 1, col: size + 2, span: 3 };
    if (index === keys.erase) return { row: keyRows + 2, col: size + 2, span: 3 };
    const d = index - keys.squares;
    return { row: Math.floor(d / 3) + 1, col: size + 2 + (d % 3) };
  },
  look: { gap: 0, wide: true, keys: true },
};

// ---------- Loop ----------

const LP_NEXT = new Map([[null, LP_LINE], [LP_LINE, LP_CROSS], [LP_CROSS, null]]); // a tap goes empty → line → ✕ → empty
const LP_THIN = 0.3; // the dotted tracks between squares, as a share of a square
const lpHints = new WeakMap(); // worked out once per state
const lpHint = (state) => {
  if (!lpHints.has(state)) lpHints.set(state, nextLoopHint(state));
  return lpHints.get(state);
};
const lpEdges = (state) => loopGeometry(state.size).edgeCount;

const loop = {
  id: "loop",
  name: "Loop",
  emoji: "➰",
  tagline: "Draw one loop around the numbers",
  addedLater: true,
  added: "2026-12-14",
  sizes: Object.fromEntries(Object.entries(LOOP_LEVELS).map(([level, { size }]) => [level, `${size}×${size}`])),
  rules: [
    "Draw <strong>one loop</strong> along the dotted lines, joining dots up, down, left and right.",
    "A number in a square says how many of its <strong>four sides</strong> the loop uses. Squares without a number can have any.",
    "The loop never crosses or touches itself, never branches, and there's only one: every dot has two lines or none.",
    "Tap between two dots for a line, again for ✕ (no line), and a third time to clear it. Drag along the dots to draw several lines.",
    "Three lines at a dot, or a number with too many lines, turn red. Every puzzle has one answer you can reach by logic — tap 💡 Hint to see the next step and why.",
  ],
  create(level, seed) {
    const { size, clues, solution } = createLoop(level, seed);
    return { size, clues, solution, marks: solution.map(() => null), history: [], par: null };
  },
  restart: (state) => ({ ...state, marks: state.solution.map(() => null), history: [] }),
  tap(state, index) {
    if (index >= lpEdges(state)) return { state, moved: 0 }; // a square
    const marks = state.marks.slice();
    marks[index] = LP_NEXT.get(marks[index]);
    return { state: { ...state, marks, history: [...state.history, state.marks] }, moved: 1 };
  },
  // Dragging works from the first edge: from an empty edge it draws lines on empty edges, from a
  // line it clears lines, and from a ✕ it marks empty edges ✕.
  paintValue: (state, start) => (start >= lpEdges(state) ? undefined : { null: LP_LINE, [LP_LINE]: null, [LP_CROSS]: LP_CROSS }[state.marks[start]]),
  paint(state, index, { first = false, value }) {
    if (value === undefined || index >= lpEdges(state)) return state;
    const target = value === null ? LP_LINE : null; // which edges a drag changes
    if (state.marks[index] !== target) return state;
    const marks = state.marks.slice();
    marks[index] = value;
    return { ...state, marks, history: first ? [...state.history, state.marks] : state.history };
  },
  paintFeel: (value) => ({ sound: value === LP_LINE ? "fill" : value === LP_CROSS ? "cross" : "clear", haptic: "tap" }),
  undo: (state) => (state.history.length ? { ...state, marks: state.history.at(-1), history: state.history.slice(0, -1) } : state),
  canUndo: (state) => state.history.length > 0,
  isWon: (state) => loopSolved(state.clues, state.size, state.marks),
  winText: () => "One loop, every number matched!",
  // The edge to mark first, then what explains it: a numbered square, or the other edges at a dot.
  hint(state) {
    const next = lpHint(state);
    if (!next) return null;
    const { dotEdges } = loopGeometry(state.size);
    const why = [];
    if (next.square !== undefined) why.push(lpEdges(state) + next.square);
    if (next.dot !== undefined) why.push(...dotEdges[next.dot]);
    if (next.ends) for (const d of next.ends) why.push(...dotEdges[d].filter((e) => state.marks[e] === LP_LINE));
    return [next.edge, ...new Set(why.filter((i) => i !== next.edge))];
  },
  hintText(state) {
    const next = lpHint(state);
    if (!next) return "Nothing left to work out.";
    const mark = "Mark it ✕ (tap twice).";
    if (next.wrong) {
      return next.value === LP_CROSS
        ? "The glowing line isn't part of the loop. Tap it once to change it to ✕."
        : "The glowing edge is part of the loop, not ✕. Tap it twice (✕ → empty → line)."
    }
    const n = next.square === undefined ? null : state.clues[next.square];
    switch (next.rule) {
      case "full": return n === 0
        ? `The outlined 0 has no lines around it, so the glowing edge isn't a line. ${mark}`
        : `The outlined ${n} already has its ${n} line${n === 1 ? "" : "s"}, so the glowing edge isn't one. ${mark}`;
      case "need": return next.need === 1
        ? `The outlined ${n} needs 1 more line, and the glowing edge is its only open side. Tap it once for a line.`
        : `The outlined ${n} needs ${next.need} more lines and has just ${next.need} open sides, so they're all lines. Tap the glowing one.`;
      case "busy": return `Two lines already meet at the glowing edge's dot, and the loop never branches. ${mark}`;
      case "dead": return `The other edges at its dot are all ✕, so a line on the glowing edge would stop dead. ${mark}`;
      case "carry": return "A line stops at this dot, and the glowing edge is its only way on. Tap it once for a line.";
      case "close": return `A line here would close a small loop and leave other lines out. There's only one loop. ${mark}`;
      default: break;
    }
    // The look-ahead step.
    const what = next.square !== undefined ? `the outlined ${n} couldn't get its lines`
      : next.dot !== undefined ? "a dot would end up with a dead end or three lines"
        : "a small loop would close, leaving other lines out";
    return next.tried === LP_LINE
      ? `If the glowing edge were a line, the lines it forces mean ${what}. ${mark}`
      : `If the glowing edge were ✕, the lines that follow mean ${what}. Tap it once for a line.`;
  },
  /** What a hint suggests for its edge: a line or a ✕, shown faintly. */
  hintPreview: (state) => lpHint(state)?.value ?? null,
  hintTarget: (state) => lpHint(state)?.edge ?? null,
  feel(before, after, index) {
    const m = after.marks[index];
    if (m === LP_LINE && brokenParts(after.clues, after.size, after.marks).edges.has(index)) return { sound: "clash", haptic: "clash" };
    return { sound: m === null ? "clear" : m === LP_LINE ? "fill" : "cross", haptic: m === null ? null : "tap" };
  },
  counter: (state) => ["Lines", String(state.marks.filter((m) => m === LP_LINE).length)],
  showMoves: false,
  // Edges sit on thin tracks between the squares; the grid counts in squares.
  grid: (state) => [state.size + (state.size + 1) * LP_THIN, state.size + (state.size + 1) * LP_THIN],
  cellCount: (state) => lpEdges(state) + state.size * state.size,
  boardVars: (state) => ({ "--n": state.size }),
  place(state, index) {
    const { size } = state;
    const acrossCount = (size + 1) * size;
    if (index < acrossCount) return { row: 2 * Math.floor(index / size) + 1, col: 2 * (index % size) + 2 };
    if (index < lpEdges(state)) {
      const k = index - acrossCount;
      return { row: 2 * Math.floor(k / (size + 1)) + 2, col: 2 * (k % (size + 1)) + 1 };
    }
    const s = index - lpEdges(state);
    return { row: 2 * Math.floor(s / size) + 2, col: 2 * (s % size) + 2 };
  },
  /** The dots, drawn under the edges. */
  extras(state) {
    const { size } = state;
    const width = size + (size + 1) * LP_THIN;
    const dots = [];
    for (let r = 0; r <= size; r++) {
      for (let c = 0; c <= size; c++) dots.push(`<circle cx="${LP_THIN / 2 + c * (1 + LP_THIN)}" cy="${LP_THIN / 2 + r * (1 + LP_THIN)}" r="${LP_THIN * 0.32}"/>`);
    }
    return [{ row: "1 / -1", col: "1 / -1", className: "lp-dots", html: `<svg viewBox="0 0 ${width} ${width}" preserveAspectRatio="none" aria-hidden="true">${dots.join("")}</svg>`, label: "" }];
  },
  look: { gap: 0, min: 26, pad: 10 },
};

export const PUZZLES = [lightsOut, slidingTiles, minesweeper, queens, nonogram, codeBreaker, zip, binary, sudoku, bridges, lightUp, tents, starBattle, kakuro, cages, loop, pegJump];

/** The games added together in December 2026: Tents, Star Battle, Kakuro, Math Cages and Loop. */
export const CLASSICS = ["tents", "star-battle", "kakuro", "cages", "loop"];

/** The puzzles that take turns in the daily set. */
export const DAILY_PUZZLES = PUZZLES.filter((puzzle) => puzzle.daily !== false);

export const DAILY_COUNT = 4;
const dayNumber = (day) => {
  const [y, m, d] = day.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
};

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * How far the daily set moves along the list each day: at least DAILY_COUNT, and sharing no
 * factor with the list's length, so every day's set is different and each puzzle comes up
 * DAILY_COUNT days in every `length`. (With 8 puzzles a step of 4 would only ever give two sets.)
 */
function dailyStep(length) {
  let step = DAILY_COUNT;
  while (gcd(step, length) !== 1) step++;
  return step;
}

/** Four of `pool` for `day`, taking turns in a fixed order. */
function rotate(pool, day) {
  const start = dayNumber(day) * dailyStep(pool.length);
  return Array.from({ length: DAILY_COUNT }, (_, k) => pool[(start + k) % pool.length]);
}

/**
 * The daily set for a day ("YYYY-MM-DD"): four of the daily puzzles, the same for everyone.
 * The puzzles take turns in a fixed order, so each one comes up 4 days in every
 * DAILY_PUZZLES.length.
 */
export const dailyRotation = (day) => rotate(DAILY_PUZZLES, day);

/**
 * The second rotation (from when Code Breaker and Zip arrived until Binary Grid did): four of
 * seven. Kept so streaks from those days still count.
 */
export const secondDailyRotation = (day) => rotate(DAILY_PUZZLES.filter((puzzle) => ![...CLASSICS, "binary", "sudoku", "bridges", "light-up"].includes(puzzle.id)), day);

/**
 * The third rotation (from when Binary Grid arrived until Sudoku did): four of eight. Kept so
 * streaks from those days still count.
 */
export const thirdDailyRotation = (day) => rotate(DAILY_PUZZLES.filter((puzzle) => ![...CLASSICS, "sudoku", "bridges", "light-up"].includes(puzzle.id)), day);

/**
 * The fourth rotation (from when Sudoku arrived until Bridges did): four of nine. Kept so
 * streaks from those days still count.
 */
export const fourthDailyRotation = (day) => rotate(DAILY_PUZZLES.filter((puzzle) => ![...CLASSICS, "bridges", "light-up"].includes(puzzle.id)), day);

/**
 * The fifth rotation (from when Bridges arrived until Light Up did): four of ten. Kept so
 * streaks from those days still count.
 */
export const fifthDailyRotation = (day) => rotate(DAILY_PUZZLES.filter((puzzle) => ![...CLASSICS, "light-up"].includes(puzzle.id)), day);

/**
 * The sixth rotation (from when Light Up arrived until the classics did): four of eleven. Kept
 * so streaks from those days still count.
 */
export const sixthDailyRotation = (day) => rotate(DAILY_PUZZLES.filter((puzzle) => !CLASSICS.includes(puzzle.id)), day);

/**
 * The first rotation (from when Nonogram arrived until Code Breaker and Zip did): four of five,
 * each sitting out one day in five. Kept so streaks from those days still count.
 */
export function firstDailyRotation(day) {
  const pool = DAILY_PUZZLES.filter((puzzle) => ![...CLASSICS, "codebreaker", "zip", "binary", "sudoku", "bridges", "light-up"].includes(puzzle.id));
  const rest = dayNumber(day) % pool.length;
  return pool.filter((_, i) => i !== rest);
}

/**
 * How many times `id` has come up in the current daily rotation, up to and including `day`
 * (0 on its first day). Nonogram uses it to show its pictures in turn on its own days, so every
 * picture gets a turn whatever the length of the rotation.
 */
export function dailyTurn(id, day) {
  const length = DAILY_PUZZLES.length;
  const today = dayNumber(day);
  const cycles = Math.floor(today / length);
  let turns = cycles * DAILY_COUNT; // every `length` days, each puzzle comes up DAILY_COUNT times
  for (let d = cycles * length; d <= today; d++) {
    const start = d * dailyStep(length);
    for (let k = 0; k < DAILY_COUNT; k++) if (DAILY_PUZZLES[(start + k) % length].id === id) turns++;
  }
  return turns - 1;
}
export const puzzleById = (id) => PUZZLES.find((puzzle) => puzzle.id === id);
