// Draws a puzzle's board as a grid of buttons. The buttons are made once per board and then
// updated in place after each move, so CSS transitions play, moves can be animated, and
// keyboard and screen-reader focus stays where it was.
import { allJumps, has, legalJumps, rowCol } from "../puzzles/peg-jump.js";
import { litSquares } from "../puzzles/light-up.js";
import { kakuroKeys, puzzleById, sdNotesText, sudokuKeys } from "../puzzles/index.js";
import { runsOf as kakuroRuns } from "../puzzles/kakuro.js";
import { cageLabel } from "../puzzles/cages.js";
import { brokenParts as loopBroken, geometryOf as loopGeometryOf } from "../puzzles/loop.js";

const NUMBER_CLASS = ["", "n1", "n2", "n3", "n4", "n5", "n6", "n7", "n8"];

/** Columns and rows of the board. */
export const gridSize = (puzzleId, state) => puzzleById(puzzleId).grid(state);

function lightsCell(state, i) {
  const on = state.board[i] === 1;
  // On the Twist, the board's edges are dashed: they join up with the far side.
  const wrap = wrapEdges(state, i, state.size, state.size);
  return { className: `cell light${on ? " is-on" : ""}${wrap}`, label: `Light ${i + 1}, ${on ? "on" : "off"}`, text: "" };
}

function tileCell(state, i) {
  const tile = state.board[i];
  if (tile === 0) return { className: "cell tile is-gap", label: "Empty space", text: "" };
  const inPlace = tile === i + 1;
  return { className: `cell tile${inPlace ? " is-home" : ""}`, label: `Tile ${tile}`, text: String(tile) };
}

/** On a Twist that wraps, the board's edge squares get dashed outer edges: " wrap-t wrap-l" and so on. */
function wrapEdges(state, i, cols, rows) {
  if (!state.wrap) return "";
  const [row, col] = [Math.floor(i / cols), i % cols];
  return `${row === 0 ? " wrap-t" : ""}${row === rows - 1 ? " wrap-b" : ""}${col === 0 ? " wrap-l" : ""}${col === cols - 1 ? " wrap-r" : ""}`;
}

function mineCell(state, i, opts) {
  const look = mineLook(state, i, opts);
  return state.wrap ? { ...look, className: look.className + wrapEdges(state, i, state.cols, state.rows) } : look;
}

function mineLook(state, i, { finished }) {
  const { revealed, flags, mines, counts, exploded } = state;
  if (exploded !== null && mines[i]) {
    return { className: `cell mine is-open is-mine${i === exploded ? " is-exploded" : ""}`, label: "Mine", text: "💣" };
  }
  if (revealed[i]) {
    const count = counts[i];
    return { className: `cell mine is-open ${NUMBER_CLASS[count]}`, label: count ? `${count}` : "Empty", text: count ? String(count) : "" };
  }
  if (flags[i]) {
    const wrong = exploded !== null && !mines[i];
    return { className: `cell mine is-flag${wrong ? " is-wrong" : ""}`, label: "Flagged", text: wrong ? "❌" : "🚩" };
  }
  if (finished && mines[i]) return { className: "cell mine is-flag", label: "Mine", text: "🚩" };
  return { className: "cell mine", label: "Hidden", text: "" };
}

const QUEEN_TEXT = ["", "✕", "👑", "✕"];
const QUEEN_LABEL = ["Empty", "Marked ✕", "Queen", "Marked ✕"];
const REGION_WORDS = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "gray"];

function queenCell(state, i, { clashes, regionLetters }) {
  const { size, regions, marks } = state;
  const region = regions[i];
  const row = Math.floor(i / size);
  const col = i % size;
  // Thick lines where the region ends.
  const edges = [
    row === 0 || regions[i - size] !== region ? " et" : "",
    col === size - 1 || regions[i + 1] !== region ? " er" : "",
    row === size - 1 || regions[i + size] !== region ? " eb" : "",
    col === 0 || regions[i - 1] !== region ? " el" : "",
  ].join("");
  const mark = marks[i];
  const clash = mark === 2 && clashes.has(i) ? " is-clash" : "";
  const letter = String.fromCharCode(65 + region);
  return {
    className: `cell queen q${region}${edges}${mark === 1 || mark === 3 ? " is-cross" : ""}${mark === 3 ? " is-auto" : ""}${mark === 2 ? " is-queen" : ""}${clash}`,
    label: `${QUEEN_LABEL[mark]}${clash ? ", breaks a rule" : ""}, ${regionLetters ? `region ${letter}` : `${REGION_WORDS[region]} region`}`,
    text: QUEEN_TEXT[mark],
    // With region letters on, the first square of each region shows its letter in the corner.
    letter: regionLetters && regions.indexOf(region) === i ? letter : null,
  };
}

function pegCell(state, i) {
  const { rows, pegs, selected } = state;
  const [row, col] = rowCol(i);
  const where = `row ${row + 1}, hole ${col + 1}`;
  if (has(pegs, i)) {
    const picked = i === selected;
    return { className: `cell peg has-peg${picked ? " is-selected" : ""}`, label: `${picked ? "Picked-up peg" : "Peg"}, ${where}`, text: "" };
  }
  const target = selected !== null && legalJumps(rows, pegs).some(([from, , to]) => from === selected && to === i);
  return { className: `cell peg${target ? " is-target" : ""}`, label: `Empty hole${target ? ", can land here" : ""}, ${where}`, text: "" };
}

function nonoCell(state, i, { hinted }) {
  const { size, marks, solution } = state;
  const row = Math.floor(i / size);
  const col = i % size;
  const mark = marks[i];
  // Thicker lines every 5 squares make counting easier.
  const lines = `${col % 5 === 4 && col < size - 1 ? " b5r" : ""}${row % 5 === 4 && row < size - 1 ? " b5b" : ""}`;
  // A hinted square previews what goes there: a filled block, or a ✕.
  let preview = "";
  if (hinted.has(i)) preview = mark === 1 && !solution[i] ? " hint-wrong" : solution[i] ? " hint-fill" : " hint-cross";
  const names = ["Empty", "Filled", "Marked ✕"];
  return {
    className: `cell nono${mark === 1 ? " is-filled" : ""}${mark === 2 ? " is-cross" : ""}${lines}${preview}`,
    label: `${names[mark]}, row ${row + 1}, column ${col + 1}`,
    text: mark === 2 ? "✕" : "",
  };
}

const PEG_NAMES = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "brown"];
const PEG_SYMBOLS = ["♥", "▲", "★", "♣", "●", "◆", "✿", "■"];

function codeCell(state, i, { hinted }) {
  const { pegs, colors, maxGuesses, guesses, current, repeats } = state;
  const slots = maxGuesses * pegs;
  if (i < slots) {
    const row = Math.floor(i / pegs);
    const spot = i % pegs;
    const where = `guess ${row + 1}, spot ${spot + 1}`;
    if (row < guesses.length) {
      const color = guesses[row].guess[spot];
      return { className: `cell peg-slot pc${color}`, label: `${PEG_NAMES[color]}, ${where}`, text: PEG_SYMBOLS[color] };
    }
    if (row === guesses.length && guesses.at(-1)?.exact !== pegs) {
      const color = current[spot];
      if (color !== null) return { className: `cell peg-slot is-current pc${color}`, label: `${PEG_NAMES[color]}, ${where} (tap to take out)`, text: PEG_SYMBOLS[color] };
      // A hint can preview the color that should go here.
      const preview = hinted.has(i) ? puzzleById("codebreaker").hintPreview(state, spot) : null;
      if (preview !== null && preview !== undefined) {
        return { className: `cell peg-slot is-current is-ghost pc${preview}`, label: `Empty, ${where}; the hint suggests ${PEG_NAMES[preview]}`, text: PEG_SYMBOLS[preview] };
      }
      return { className: "cell peg-slot is-current is-empty", label: `Empty, ${where}`, text: "" };
    }
    return { className: "cell peg-slot is-later", label: where, text: "" };
  }
  if (i < slots + colors) {
    const color = i - slots;
    const used = !repeats && current.includes(color);
    return { className: `cell peg-pick pc${color}${used ? " is-used" : ""}`, label: `${PEG_NAMES[color]}${used ? " (already in your guess)" : ""}`, text: PEG_SYMBOLS[color] };
  }
  const ready = !current.includes(null);
  return { className: `cell code-check${ready ? " is-ready" : ""}`, label: ready ? "Check this guess" : "Check (fill every spot first)", text: "Check ✓" };
}

function zipCell(state, i, { hinted }) {
  const { size, numbers, path, solution } = state;
  const at = path.indexOf(i);
  const number = numbers[i];
  const head = at === path.length - 1;
  // A hint on a square the line hasn't reached previews it with a dot; one on the line marks where to back up to.
  const preview = hinted.has(i) && at === -1 ? " hint-next" : "";
  // Once the line reaches the last number, any squares it skipped are marked so they're easy to see.
  const last = Math.max(...Object.values(numbers));
  const missed = at === -1 && numbers[path[path.length - 1]] === last ? " is-missed" : "";
  return {
    className: `cell zipc${at !== -1 ? " is-on" : ""}${head ? " is-head" : ""}${number !== undefined ? " has-num" : ""}${preview}${missed}`,
    label: `${number !== undefined ? `Number ${number}` : "Square"}${at !== -1 ? ", on the line" : missed ? ", missed by the line" : ""}${head ? " (end)" : ""}, row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`,
    text: number !== undefined ? String(number) : "",
  };
}

function binaryCell(state, i, { clashes, hinted }) {
  const { size, givens, marks } = state;
  const row = Math.floor(i / size);
  const col = i % size;
  const value = marks[i];
  const given = givens[i] !== null;
  const clash = value !== null && clashes.has(i);
  // Thicker lines through the middle make it easier to count halves.
  const lines = `${col === size / 2 - 1 ? " midr" : ""}${row === size / 2 - 1 ? " midb" : ""}`;
  // The hinted square previews its number; a wrong number is crossed in orange.
  let preview = "";
  const binary = puzzleById("binary");
  if (hinted.has(i) && binary.hintTarget(state) === i) preview = value === null ? ` hint-v${binary.hintPreview(state)}` : " hint-wrong";
  return {
    className: `cell bin${value === null ? "" : ` is-v${value}`}${given ? " is-given" : ""}${clash ? " is-clash" : ""}${lines}${preview}`,
    label: `${value === null ? "Empty" : String(value)}${given ? " (given)" : ""}${clash ? ", breaks a rule" : ""}, row ${row + 1}, column ${col + 1}`,
    text: value === null ? "" : String(value),
  };
}

/** True when squares `a` and `b` are both on the same long diagonal. */
function sameDiagonal(a, b, size) {
  const [ra, ca, rb, cb] = [Math.floor(a / size), a % size, Math.floor(b / size), b % size];
  return (ra === ca && rb === cb) || (ra + ca === size - 1 && rb + cb === size - 1);
}

function sudokuCell(state, i, { clashes, hinted }) {
  const { size, boxRows, boxCols, givens, marks, notes, selected, notesMode } = state;
  const sudoku = puzzleById("sudoku");
  const keys = sudokuKeys(state);
  const chosen = selected === null ? 0 : marks[selected];
  if (i >= keys.squares) {
    if (i === keys.notes) return { className: `cell sd-key sd-notes${notesMode ? " is-on" : ""}`, label: `Notes ${notesMode ? "on" : "off"}`, text: "Notes" };
    if (i === keys.erase) return { className: "cell sd-key sd-erase", label: "Erase", text: "Erase" };
    const digit = i - keys.squares + 1;
    const used = marks.filter((v) => v === digit).length >= size;
    return { className: `cell sd-key sd-digit${used ? " is-used" : ""}${chosen === digit ? " is-chosen" : ""}`, label: `${digit}${used ? " (all placed)" : ""}`, text: String(digit) };
  }
  const row = Math.floor(i / size);
  const col = i % size;
  const value = marks[i];
  const given = givens[i] > 0;
  // Thick lines between boxes.
  const lines = `${col % boxCols === boxCols - 1 && col < size - 1 ? " bxr" : ""}${row % boxRows === boxRows - 1 && row < size - 1 ? " bxb" : ""}`;
  const sees = selected !== null && selected !== i && (Math.floor(selected / size) === row || selected % size === col
    || (Math.floor(Math.floor(selected / size) / boxRows) === Math.floor(row / boxRows) && Math.floor((selected % size) / boxCols) === Math.floor(col / boxCols))
    || (state.diagonal && sameDiagonal(selected, i, size)));
  // The Twist's two long diagonals are shaded.
  const diag = state.diagonal && (row === col || row + col === size - 1);
  const looks = [
    diag ? " is-diag" : "",
    given ? " is-given" : "",
    value && !given ? " is-mine" : "",
    i === selected ? " is-selected" : sees ? " is-peer" : "",
    value && chosen && value === chosen && i !== selected ? " is-same" : "",
    value && clashes.has(i) ? " is-clash" : "",
    !value && notes[i] ? " has-notes" : "",
  ].join("");
  let preview = "";
  if (hinted.has(i) && sudoku.hintTarget(state) === i) preview = value ? " hint-wrong" : " hint-digit";
  return {
    className: `cell sd${lines}${looks}${preview}`,
    label: `${value ? String(value) : "Empty"}${given ? " (given)" : ""}${value && clashes.has(i) ? ", repeats" : ""}${!value && notes[i] ? `, notes ${sdNotesText(notes[i], size).replace(/[\s\u2007]+/g, " ").trim()}` : ""}`,
    text: value ? String(value) : notes[i] ? sdNotesText(notes[i], size) : "",
    letter: preview === " hint-digit" ? String(sudoku.hintPreview(state)) : null,
  };
}

function bridgesCell(state, i, { hinted }) {
  const { islands, links, counts, selected, size } = state;
  const island = islands.findIndex((x) => x.cell === i);
  const where = `row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`;
  if (island === -1) {
    const bridge = links.some((link, k) => counts[k] > 0 && link.path.includes(i));
    return { className: `cell brc${bridge ? " has-bridge" : ""}`, label: `${bridge ? "Bridge" : "Water"}, ${where}`, text: "" };
  }
  const have = links.reduce((sum, link, k) => sum + (link.a === island || link.b === island ? counts[k] : 0), 0);
  const need = islands[island].need;
  const status = have === need ? " is-full" : have > need ? " is-over" : "";
  return {
    className: `cell brc br-island${status}${selected === island ? " is-selected" : ""}`,
    label: `Island ${need}, ${have} bridge${have === 1 ? "" : "s"}${have === need ? ", done" : have > need ? ", too many" : ""}${selected === island ? ", picked" : ""}, ${where}`,
    text: String(need),
  };
}

function lightUpCell(state, i, { clashes, hinted }) {
  const { walls, marks, size } = state;
  const lightUp = puzzleById("light-up");
  const wall = walls[i];
  if (wall !== null) {
    // A numbered wall goes green once it has its lights, and red when it can't be right.
    const number = wall >= 0;
    const around = [i - size, i + size, i % size ? i - 1 : -1, (i + 1) % size ? i + 1 : -1]
      .filter((j) => j >= 0 && j < walls.length && marks[j] === 1).length;
    const status = clashes.has(i) ? " is-clash" : number && around === wall ? " is-done" : "";
    return {
      className: `cell lu lu-wall${number ? " has-number" : ""}${status}`,
      label: number ? `Wall ${wall}${status === " is-clash" ? ", wrong number of lights" : status === " is-done" ? ", done" : ""}` : "Wall",
      text: number ? String(wall) : "",
    };
  }
  const lit = litSquaresOf(state)[i];
  const m = marks[i];
  const clash = m === 1 && clashes.has(i);
  // The hinted square previews a light or a ✕; a wrong mark is crossed in orange.
  let preview = "";
  if (hinted.has(i) && lightUp.hintTarget(state) === i) {
    const hint = lightUp.hintPreview(state);
    preview = m !== null ? " hint-wrong" : hint === 1 ? " hint-bulb" : " hint-dot";
  }
  return {
    className: `cell lu${lit ? " is-lit" : ""}${m === 1 ? " is-bulb" : m === 2 ? " is-dot" : ""}${clash ? " is-clash" : ""}${preview}`,
    label: `${m === 1 ? "Light" : m === 2 ? "Marked no light" : "Empty"}${lit && m !== 1 ? ", lit" : !lit ? ", dark" : ""}${clash ? ", shines on another light" : ""}`,
    text: m === 1 ? "💡" : m === 2 ? "✕" : "",
  };
}
function tentsCell(state, i, { clashes, hinted }) {
  // The Twist's big trees need two tents: a "2" badge in the corner.
  if (state.trees[i] === 2) return { className: "cell tn tn-tree tn-big", label: "Big tree, needs two tents", text: "🌳", letter: "2" };
  if (state.trees[i]) return { className: "cell tn tn-tree", label: "Tree", text: "🌳" };
  const m = state.marks[i];
  const clash = m === 1 && clashes.has(i);
  // The hinted square previews a tent or a ✕; a wrong mark is crossed in orange.
  let preview = "";
  const tents = puzzleById("tents");
  if (hinted.has(i) && tents.hintTarget(state) === i) preview = m !== null ? " hint-wrong" : tents.hintPreview(state) === 1 ? " hint-tent" : " hint-dot";
  return {
    className: `cell tn${m === 1 ? " is-tent" : m === 2 ? " is-grass" : ""}${clash ? " is-clash" : ""}${preview}`,
    label: `${m === 1 ? "Tent" : m === 2 ? "Marked no tent" : "Empty"}${clash ? ", touches another tent" : ""}`,
    text: m === 1 ? "⛺" : m === 2 ? "✕" : "",
  };
}

function kakuroCell(state, i, { clashes, hinted }) {
  const { size, clues, values, notes, selected, notesMode } = state;
  const kakuro = puzzleById("kakuro");
  const keys = kakuroKeys(state);
  if (i >= keys.squares) {
    if (i === keys.notes) return { className: `cell sd-key sd-notes kk-key${notesMode ? " is-on" : ""}`, label: `Notes ${notesMode ? "on" : "off"}`, text: "Notes" };
    if (i === keys.erase) return { className: "cell sd-key sd-erase kk-key", label: "Erase", text: size >= 7 ? "Erase" : "" }; // on the smallest board Erase gets one square
    const digit = i - keys.squares + 1;
    const chosen = selected === null ? 0 : values[selected];
    return { className: `cell sd-key sd-digit kk-key${chosen === digit ? " is-chosen" : ""}`, label: String(digit), text: String(digit) };
  }
  const clue = clues[i];
  if (clue) {
    // A dark square: the across total top right, the down total bottom left (drawn from data-letter).
    const wrong = kakuro.wrongTotals(state);
    const done = kakuroDone(state);
    const across = clue.across ?? null;
    const down = clue.down ?? null;
    const looks = [
      across !== null || down !== null ? " has-clue" : "",
      wrong.across.has(i) ? " ac-bad" : done.has(`a${i}`) ? " ac-done" : "",
      wrong.down.has(i) ? " dn-bad" : done.has(`d${i}`) ? " dn-done" : "",
    ].join("");
    // A hidden total (the Twist's) is 0, shown as ?.
    const shown = (sum) => (sum === 0 ? "?" : String(sum));
    const words = [across !== null ? `across ${across === 0 ? "hidden" : across}` : "", down !== null ? `down ${down === 0 ? "hidden" : down}` : ""].filter(Boolean).join(", ");
    return { className: `cell kk kk-clue${looks}`, label: words ? `Total ${words}` : "Dark square", text: across !== null ? shown(across) : "", letter: down !== null ? shown(down) : null };
  }
  const value = values[i];
  const sees = selected !== null && selected !== i && kakuroPeers(state, selected).has(i);
  let preview = "";
  if (hinted.has(i) && kakuro.hintTarget(state) === i) preview = value ? " hint-wrong" : " hint-digit";
  const looks = [
    i === selected ? " is-selected" : sees ? " is-peer" : "",
    value && clashes.has(i) ? " is-clash" : "",
    !value && notes[i] ? " has-notes" : "",
  ].join("");
  return {
    className: `cell kk sd${looks}${preview}`,
    label: `${value ? String(value) : "Empty"}${value && clashes.has(i) ? ", repeats" : ""}${!value && notes[i] ? `, notes ${sdNotesText(notes[i], 9).replace(/[\s\u2007]+/g, " ").trim()}` : ""}`,
    text: value ? String(value) : notes[i] ? sdNotesText(notes[i], 9) : "",
    letter: preview === " hint-digit" ? String(kakuro.hintPreview(state)) : null,
  };
}
/** The squares in the same runs as `cell`. */
function kakuroPeers(state, cell) {
  const { runs, of } = kakuroRuns(state.clues, state.size);
  return new Set(of[cell].flatMap((r) => (r < 0 ? [] : runs[r].cells)));
}
const kakuroDoneCache = new WeakMap(); // worked out once per state
/** Totals whose runs are filled and add up: "a<clue>" and "d<clue>". */
function kakuroDone(state) {
  if (kakuroDoneCache.has(state)) return kakuroDoneCache.get(state);
  const done = new Set();
  for (const run of kakuroRuns(state.clues, state.size).runs) {
    const nums = run.cells.map((i) => state.values[i]);
    if (nums.every(Boolean) && new Set(nums).size === nums.length && (!run.sum || nums.reduce((a, b) => a + b, 0) === run.sum)) done.add(`${run.dir[0]}${run.clue}`);
  }
  kakuroDoneCache.set(state, done);
  return done;
}

function cagesCell(state, i, { clashes, hinted }) {
  const { size, marks, notes, selected, notesMode } = state;
  const cagesGame = puzzleById("cages");
  const keys = sudokuKeys(state);
  const chosen = selected === null ? 0 : marks[selected];
  if (i >= keys.squares) {
    if (i === keys.notes) return { className: `cell sd-key sd-notes${notesMode ? " is-on" : ""}`, label: `Notes ${notesMode ? "on" : "off"}`, text: "Notes" };
    if (i === keys.erase) return { className: "cell sd-key sd-erase", label: "Erase", text: "Erase" };
    const digit = i - keys.squares + 1;
    const used = marks.filter((v) => v === digit).length >= size;
    return { className: `cell sd-key sd-digit${used ? " is-used" : ""}${chosen === digit ? " is-chosen" : ""}`, label: `${digit}${used ? " (all placed)" : ""}`, text: String(digit) };
  }
  const { of, wrong } = cagesInfoOf(state);
  const k = of[i];
  const cage = state.cages[k];
  const row = Math.floor(i / size);
  const col = i % size;
  // Thick lines where a cage ends; the cage's target sits in its first square's corner.
  const edges = [
    row === 0 || of[i - size] !== k ? " et" : "",
    col === size - 1 || of[i + 1] !== k ? " er" : "",
    row === size - 1 || of[i + size] !== k ? " eb" : "",
    col === 0 || of[i - 1] !== k ? " el" : "",
  ].join("");
  const value = marks[i];
  const sees = selected !== null && selected !== i && (Math.floor(selected / size) === row || selected % size === col);
  let preview = "";
  if (hinted.has(i) && cagesGame.hintTarget(state) === i) preview = value ? " hint-wrong" : ` hint-digit hint-d${cagesGame.hintPreview(state)}`;
  const first = cage.cells[0] === i;
  const label = cageLabel(cage);
  const looks = [
    i === selected ? " is-selected" : sees ? " is-peer" : "",
    value && chosen && value === chosen && i !== selected ? " is-same" : "",
    value && clashes.has(i) ? " is-clash" : "",
    !value && notes[i] ? " has-notes" : "",
    first && wrong.has(k) ? " cage-wrong" : "",
  ].join("");
  return {
    className: `cell sd cg${edges}${looks}${preview}`,
    label: `${value ? String(value) : "Empty"}${value && clashes.has(i) ? ", repeats" : ""}, cage ${label}${wrong.has(k) ? " (missed)" : ""}`,
    text: value ? String(value) : notes[i] ? sdNotesText(notes[i], size <= 6 ? 6 : 9) : "",
    letter: first ? label : null,
  };
}
const cagesInfoCache = new WeakMap(); // worked out once per state
function cagesInfoOf(state) {
  if (!cagesInfoCache.has(state)) cagesInfoCache.set(state, puzzleById("cages").cageInfo(state));
  return cagesInfoCache.get(state);
}

function loopCell(state, i, { hinted }) {
  const { size, clues, marks } = state;
  const loopGame = puzzleById("loop");
  const edges = marks.length;
  const broken = loopBrokenOf(state);
  if (i >= edges) {
    const s = i - edges;
    const clue = clues[s];
    if (clue === null) return { className: "cell lp-sq", label: "Square", text: "" };
    const lines = loopSquareLines(state, s);
    const open = loopGeometryOf(size).squareEdges[s].some((e) => marks[e] === null);
    // A number fades once its sides are all settled and it has its lines.
    const status = broken.squares.has(s) ? " is-over" : lines === clue && !open ? " is-done" : "";
    return { className: `cell lp-sq has-number${status}`, label: `${clue}${status === " is-over" ? ", can't be matched" : status ? ", done" : ""}`, text: String(clue) };
  }
  const across = i < (size + 1) * size;
  const m = marks[i];
  let preview = "";
  if (hinted.has(i) && loopGame.hintTarget(state) === i) preview = m !== null ? " hint-wrong" : loopGame.hintPreview(state) === 1 ? " hint-line" : " hint-cross";
  return {
    className: `cell lp-edge ${across ? "lp-a" : "lp-d"}${m === 1 ? " is-line" : m === 2 ? " is-cross" : ""}${m === 1 && broken.edges.has(i) ? " is-clash" : ""}${preview}`,
    label: `${across ? "Across" : "Up and down"} edge: ${m === 1 ? "line" : m === 2 ? "no line" : "empty"}`,
    text: m === 2 ? "✕" : "",
  };
}
const loopBrokenCache = new WeakMap(); // worked out once per state
function loopBrokenOf(state) {
  if (!loopBrokenCache.has(state)) loopBrokenCache.set(state, loopBroken(state.clues, state.size, state.marks));
  return loopBrokenCache.get(state);
}
const loopSquareLines = (state, s) => loopGeometryOf(state.size).squareEdges[s].filter((e) => state.marks[e] === 1).length;

const litCache = new WeakMap(); // worked out once per state
function litSquaresOf(state) {
  if (!litCache.has(state)) litCache.set(state, litSquares(state.walls, state.size, state.marks));
  return litCache.get(state);
}

const DRAW = { "lights-out": lightsCell, "sliding-tiles": tileCell, minesweeper: mineCell, queens: queenCell, "peg-jump": pegCell, nonogram: nonoCell, codebreaker: codeCell, zip: zipCell, binary: binaryCell, sudoku: sudokuCell, bridges: bridgesCell, "light-up": lightUpCell, tents: tentsCell, kakuro: kakuroCell, cages: cagesCell, loop: loopCell };

const cellsOf = (boardEl) => boardEl.querySelectorAll(":scope > [data-index]");

/**
 * Draws the board. `hint` is a square (or list of squares) to highlight; `finished` locks the
 * board. New buttons are made only when the board's shape changes.
 */
/** Puzzles with `look.wide` get a side-by-side layout when their space is wider than tall. */
function layoutOf(boardEl, puzzle) {
  const area = boardEl.parentElement;
  const wide = Boolean(puzzle.look.wide) && Boolean(area) && area.clientWidth > area.clientHeight;
  if (wide) boardEl.dataset.wide = "true";
  else delete boardEl.dataset.wide;
  return { wide };
}

export function renderBoard(boardEl, puzzleId, state, { hint = null, nudge = false, finished = false, regionLetters = false } = {}) {
  const puzzle = puzzleById(puzzleId);
  const layout = layoutOf(boardEl, puzzle);
  const [cols, rows] = puzzle.grid(state, layout);
  const count = puzzle.cellCount?.(state) ?? cols * rows;
  const draw = DRAW[puzzleId];
  const hinted = new Set(hint === null ? [] : [hint].flat());
  // The first step of a two-step hint outlines the squares but keeps their answer back.
  const previewed = nudge ? new Set() : hinted;
  const clashes = puzzle.clashes?.(state) ?? new Set();
  boardEl.className = `board board-${puzzleId}${finished ? " is-finished" : ""}`;
  boardEl.style.setProperty("--cols", puzzle.place && !puzzle.boardVars ? cols * 2 : cols); // Peg Jump uses half-width columns
  for (const [name, value] of Object.entries(puzzle.boardVars?.(state, layout) ?? {})) boardEl.style.setProperty(name, value);
  const extras = puzzle.extras?.(state, { hint, ...layout }) ?? [];

  const shape = `${puzzleId}:${cols}x${rows}:${count}:${extras.length}:${layout.wide}`;
  const rebuilt = boardEl.dataset.shape !== shape;
  if (rebuilt) {
    boardEl.dataset.shape = shape;
    const buttons = [];
    for (let i = 0; i < count; i++) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.index = i;
      if (puzzle.place) {
        const spot = puzzle.place(state, i, layout);
        button.style.gridRow = spot.row;
        button.style.gridColumn = spot.span ? `${spot.col} / span ${spot.span}` : spot.col;
        if (spot.span) button.style.setProperty("--span", spot.span); // lets wide keys size their label to fit
      }
      buttons.push(button);
    }
    // Things drawn around the squares that aren't squares (Nonogram's clues).
    const decorations = extras.map(({ row, col }) => {
      const el = document.createElement("div");
      el.style.gridRow = row;
      el.style.gridColumn = col;
      el.setAttribute("role", "note");
      return el;
    });
    boardEl.replaceChildren(...buttons, ...decorations);
  }

  const buttons = cellsOf(boardEl);
  const changed = [];
  const clashed = [];
  for (let i = 0; i < count; i++) {
    const { className, label, text, letter = null } = draw(state, i, { finished, clashes, regionLetters, hinted: previewed });
    const button = buttons[i];
    const fullClass = className + (hinted.has(i) ? " is-hint" : "");
    // A placed square says where it is; others get their row and column.
    const fullLabel = puzzle.place ? label : `${label}, row ${Math.floor(i / cols) + 1}, column ${(i % cols) + 1}`;
    if (button.textContent !== text || lasting(button.className) !== lasting(fullClass)) changed.push(button);
    if (MISTAKE.test(fullClass) && !MISTAKE.test(button.className)) clashed.push(button);
    if (button.className !== fullClass) button.className = fullClass;
    if (button.getAttribute("aria-label") !== fullLabel) button.setAttribute("aria-label", fullLabel);
    if (button.textContent !== text) button.textContent = text;
    if (letter) button.dataset.letter = letter;
    else delete button.dataset.letter;
    button.disabled = finished;
  }
  const decorations = boardEl.querySelectorAll(":scope > [role=note]");
  extras.forEach(({ className, html, label, row, col }, i) => {
    const el = decorations[i];
    // Some decorations move (Code Breaker's hint text sits under the current guess).
    if (el.style.gridRow !== String(row)) el.style.gridRow = row;
    if (el.style.gridColumn !== String(col)) el.style.gridColumn = col;
    if (el.className !== className) el.className = className;
    if (el.innerHTML !== html) el.innerHTML = html;
    if (el.getAttribute("aria-label") !== label) el.setAttribute("aria-label", label);
  });
  waveDoneGroups(boardEl, puzzle, state, buttons, rebuilt || finished);
  if (rebuilt || finished) return;
  // A move gets a small pop on the squares it changed (games with their own move animation keep
  // theirs), and a square that has just become a mistake gives a short shake. A big change, such
  // as a restart or Minesweeper opening an area, doesn't pop.
  if (changed.length <= 6 && !ANIMATE[puzzleId]) changed.forEach((cell) => motion(cell, POP, 140));
  if (clashed.length <= 6) clashed.forEach((cell) => motion(cell, SHAKE, 220));
}

// Classes that come and go without the square itself changing (a hint, the selected square and
// the squares it can see), so they don't count as a change worth a pop.
const PASSING = /(^|\s)(is-hint|is-peer|is-same|is-selected|is-current|is-chosen|is-ready|hint-[\w-]+)(?=\s|$)/g;
const lasting = (className) => className.replace(PASSING, "").trim();
const MISTAKE = /(^|\s)(is-clash|is-over|is-exploded|cage-wrong)(\s|$)/;
const POP = [{ transform: "scale(0.86)" }, { transform: "scale(1.06)", offset: 0.6 }, { transform: "none" }];
const SHAKE = [{ transform: "none" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "translateX(-2px)" }, { transform: "none" }];

/** Plays a short keyframe animation, unless the player prefers less motion. */
function motion(el, frames, duration, options = {}) {
  if (reduceMotion() || typeof el.animate !== "function") return;
  try {
    el.animate(frames, { duration, easing: "ease-out", ...options });
  } catch {
    // An animation is never worth an error.
  }
}

const doneBefore = new WeakMap(); // board → the groups that were done when it was last drawn

/** A row, box or cage that has just been completed gets a quick wave across its squares. */
function waveDoneGroups(boardEl, puzzle, state, buttons, quiet) {
  if (!puzzle.doneGroups) return;
  const groups = puzzle.doneGroups(state);
  const keys = new Set(groups.map((cells) => cells.join(",")));
  const before = doneBefore.get(boardEl);
  doneBefore.set(boardEl, keys);
  if (quiet || !before) return;
  const fresh = groups.filter((cells) => !before.has(cells.join(",")));
  if (fresh.length > 3) return; // a restart or undo of many moves, not one completion
  for (const cells of fresh) {
    cells.forEach((i, k) => motion(buttons[i], [{ transform: "none" }, { transform: "scale(1.1)", offset: 0.5 }, { transform: "none" }], 260, { delay: k * 35 }));
  }
}

/**
 * A solve: a wave runs across the squares from the top left corner, and the board's tray
 * flashes gold. It fits inside the wait before the result pop-up.
 */
export function playSolve(boardEl) {
  if (reduceMotion() || typeof boardEl.animate !== "function") return;
  const cells = [...cellsOf(boardEl)].filter((cell) => !cell.matches(".sd-key, .kk-key, .cg-key, .peg-pick, .code-check"));
  if (!cells.length) return;
  const box = boardEl.getBoundingClientRect();
  const reach = box.width + box.height || 1;
  cells.forEach((cell) => {
    const r = cell.getBoundingClientRect();
    const along = (r.left - box.left + r.top - box.top) / reach; // 0 at the top left, 1 at the bottom right
    motion(cell, [{ transform: "none" }, { transform: "scale(1.12)", offset: 0.45 }, { transform: "none" }], 360, { delay: Math.round(along * 600), easing: "ease-in-out" });
  });
  motion(boardEl, [{ filter: "none" }, { filter: "drop-shadow(0 0 14px #ffca28)", offset: 0.4 }, { filter: "none" }], 1100, { delay: 150 });
}

// ---------- Move animations ----------

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How far square `from` sits from square `to`, in pixels. */
function offset(cells, from, to) {
  const a = cells[from].getBoundingClientRect();
  const b = cells[to].getBoundingClientRect();
  return [a.left - b.left, a.top - b.top];
}

const ANIMATE = {
  // Tiles slide from where they were.
  "sliding-tiles"(boardEl, cells, before, after) {
    after.board.forEach((tile, i) => {
      const was = before.board.indexOf(tile);
      if (!tile || was === i) return;
      const [dx, dy] = offset(cells, was, i);
      cells[i].animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 140, easing: "ease-out" });
    });
  },
  // The peg hops over in an arc, and the jumped peg pops off.
  "peg-jump"(boardEl, cells, before, after) {
    if (before.pegs === after.pegs) return;
    const jump = allJumps(after.rows).find(([from, over, to]) =>
      has(before.pegs, from) && has(before.pegs, over) && !has(before.pegs, to)
      && !has(after.pegs, from) && !has(after.pegs, over) && has(after.pegs, to));
    if (!jump) return; // an undo or restart
    const [from, over, to] = jump;
    const [dx, dy] = offset(cells, from, to);
    cells[to].animate([
      { transform: `translate(${dx}px, ${dy}px) scale(0.82)` },
      { transform: `translate(${dx / 2}px, ${dy / 2 - cells[to].offsetHeight * 0.6}px) scale(1.08)`, offset: 0.5 },
      { transform: "scale(0.82)" },
    ], { duration: 280, easing: "ease-in-out" });
    const ghost = document.createElement("div");
    ghost.className = "peg-ghost";
    ghost.style.cssText = `left:${cells[over].offsetLeft}px;top:${cells[over].offsetTop}px;width:${cells[over].offsetWidth}px;height:${cells[over].offsetHeight}px`;
    boardEl.append(ghost);
    ghost.animate([
      { transform: "scale(0.82)", opacity: 1 },
      { transform: "scale(1)", opacity: 1, offset: 0.35 },
      { transform: "scale(0.2)", opacity: 0 },
    ], { duration: 300, delay: 120, easing: "ease-in", fill: "backwards" }).finished.finally(() => ghost.remove());
  },
  // A new queen pops in.
  queens(boardEl, cells, before, after) {
    after.marks.forEach((mark, i) => {
      if (mark === 2 && before.marks[i] !== 2) {
        cells[i].animate([{ transform: "scale(0.6)" }, { transform: "scale(1.1)", offset: 0.6 }, { transform: "none" }], { duration: 220, easing: "ease-out" });
      }
    });
  },
};

/** Animates the change from `before` to `after`, unless the player prefers less motion. */
export function animateMove(boardEl, puzzleId, before, after) {
  if (!ANIMATE[puzzleId] || reduceMotion() || typeof Element.prototype.animate !== "function") return;
  try {
    ANIMATE[puzzleId](boardEl, cellsOf(boardEl), before, after);
  } catch {
    // An animation is never worth an error.
  }
}

// On a big screen a board stops growing at about this size, so a 4×4 board on a desktop
// doesn't get comically large.
const MAX_BOARD = 720;

/** Sizes squares to fill the space available, so the board is as big as the screen allows. */
export function fitBoard(areaEl, boardEl, puzzleId, state) {
  const puzzle = puzzleById(puzzleId);
  let [cols, rows] = puzzle.grid(state, layoutOf(boardEl, puzzle));
  const { gap, pad = 0, min = 24, turnable = false } = puzzle.look;
  // A tall board on a wide screen (Minesweeper on a phone held sideways) is turned on its side:
  // the CSS lays the squares out column by column, which swaps rows and columns on screen.
  const turned = turnable && rows > cols && areaEl.clientWidth > areaEl.clientHeight;
  if (turned) [cols, rows] = [rows, cols];
  if (turned) boardEl.dataset.turned = "true";
  else delete boardEl.dataset.turned;
  // The area's padding leaves room for the tray drawn around the board.
  const area = getComputedStyle(areaEl);
  const inner = (size, a, b) => size - (parseFloat(a) || 0) - (parseFloat(b) || 0);
  const width = Math.min(inner(areaEl.clientWidth, area.paddingLeft, area.paddingRight), MAX_BOARD) - 2 * pad;
  const height = Math.min(inner(areaEl.clientHeight, area.paddingTop, area.paddingBottom), MAX_BOARD) - 2 * pad;
  // Grid sizes can be fractional (Nonogram's clues), so count only the gaps between whole squares.
  const fit = (space, count) => (space - gap * Math.max(0, Math.ceil(count) - 1)) / count;
  // Below `min` the squares get too small to tap; the board then scrolls instead.
  const cell = Math.max(min, Math.floor(Math.min(fit(width, cols), fit(height, rows))));
  areaEl.classList.toggle("is-scrolling", cell * cols + gap * (cols - 1) > width || cell * rows + gap * (rows - 1) > height);
  boardEl.style.setProperty("--cell", `${cell}px`);
  // Upright, Sudoku's number keys grow taller than its small squares where there's room, up to about
  // 54 px, leaving space above the board for a hint message.
  const spare = puzzle.look.keys && !("wide" in boardEl.dataset) ? height - cell * rows - 76 : 0;
  boardEl.style.setProperty("--key-h", String(Math.max(1, Math.min(1 + spare / (2 * cell), 54 / cell, 1.4)).toFixed(3)));
  boardEl.style.setProperty("--gap", `${gap}px`);
  boardEl.style.setProperty("--pad", `${pad}px`);
}
