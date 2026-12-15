// Code Breaker: work out a hidden code of colored pegs. After each guess, you're told how many
// pegs are the right color in the right spot, and how many are a right color in the wrong spot.
// Pure functions. A code is a list of color numbers (0 to colors - 1).
import { randomInt, seededRandom } from "../lib/random.js";

export const CODE_LEVELS = {
  easy: { pegs: 4, colors: 6, repeats: false, guesses: 8 },
  medium: { pegs: 4, colors: 6, repeats: true, guesses: 8 },
  hard: { pegs: 5, colors: 8, repeats: true, guesses: 10 },
  // Twist: Right spots only. Each answer shows only ● (right color, right spot), never ○, so
  // there are two more guesses to work with.
  twist: { pegs: 4, colors: 6, repeats: false, guesses: 10, exactOnly: true },
};

// Each color also has a symbol, so the pegs can be told apart without seeing color.
export const PEG_COLORS = [
  { name: "red", symbol: "♥" },
  { name: "orange", symbol: "▲" },
  { name: "yellow", symbol: "★" },
  { name: "green", symbol: "♣" },
  { name: "blue", symbol: "●" },
  { name: "purple", symbol: "◆" },
  { name: "pink", symbol: "✿" },
  { name: "brown", symbol: "■" },
];

/** How a guess scores against a code: exact (right color, right spot) and near (right color, wrong spot). */
export function score(guess, code) {
  let exact = 0;
  const left = new Map();
  const rest = [];
  guess.forEach((color, i) => {
    if (color === code[i]) exact++;
    else {
      left.set(code[i], (left.get(code[i]) ?? 0) + 1);
      rest.push(color);
    }
  });
  let near = 0;
  for (const color of rest) {
    if (left.get(color) > 0) {
      near++;
      left.set(color, left.get(color) - 1);
    }
  }
  return { exact, near };
}

/** The answer a level gives for a guess: on the Twist (`exactOnly`), ○ is never shown. */
export function answerFor(level, guess, code) {
  const s = score(guess, code);
  return level.exactOnly ? { exact: s.exact, near: 0 } : s;
}

/** Every possible code for a level. */
export function allCodes({ pegs, colors, repeats }) {
  const codes = [];
  const build = (prefix) => {
    if (prefix.length === pegs) {
      codes.push(prefix);
      return;
    }
    for (let c = 0; c < colors; c++) if (repeats || !prefix.includes(c)) build([...prefix, c]);
  };
  build([]);
  return codes;
}

const cache = new Map();
const codesFor = (level) => {
  // Only these settings matter (callers may pass a whole game state, which changes every move).
  const key = `${level.pegs}-${level.colors}-${level.repeats}`;
  if (!cache.has(key)) cache.set(key, allCodes(level));
  return cache.get(key);
};

/** The codes that fit every guess and answer so far. */
export function possibleCodes(level, guesses) {
  return codesFor(level).filter((code) => guesses.every(({ guess, exact, near }) => {
    const s = answerFor(level, guess, code);
    return s.exact === exact && s.near === near;
  }));
}

/** A new code for `level`, the same every time for the same seed. */
export function createCode(level, seed) {
  const settings = CODE_LEVELS[level];
  const random = seededRandom(`codebreaker-${level}-${seed}`);
  const codes = codesFor(settings);
  return codes[randomInt(random, codes.length)];
}

/**
 * The guess that splits the codes still possible most evenly (so its answer rules out the most),
 * preferring guesses that could be the code. Large sets are sampled to keep it quick.
 */
export function bestGuess(level, guesses, current = []) {
  const possible = possibleCodes(level, guesses);
  // Keep any pegs already placed, so the suggestion is exactly what the row will show.
  const keeps = possible.filter((code) => current.every((color, spot) => color == null || code[spot] === color));
  if (!keeps.length) return null;
  if (keeps.length <= 2) return keeps[0];
  const sample = (list, n) => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]));
  const targets = sample(possible, 300);
  let best = null;
  let bestWorst = Infinity;
  for (const guess of sample(keeps, 150)) {
    const groups = new Map();
    for (const code of targets) {
      const s = answerFor(level, guess, code);
      const key = s.exact * 10 + s.near;
      groups.set(key, (groups.get(key) ?? 0) + 1);
    }
    const worst = Math.max(...groups.values());
    if (worst < bestWorst) {
      bestWorst = worst;
      best = guess;
    }
  }
  return best;
}

/**
 * The next hint, from what the clues prove: { kind, ... }.
 * - "spot": the current guess has a color in a spot no possible code has it in.
 * - "only": exactly one code fits the clues.
 * - "known": every possible code has the same color in a spot the guess hasn't filled with it.
 * - "missing": a color in the current guess can't be in the code at all.
 * - "try": a suggested next guess that fits every clue and narrows things down most.
 */
export function nextCodeHint(level, guesses, current) {
  const possible = possibleCodes(level, guesses);
  const colorName = (c) => `${PEG_COLORS[c].symbol} ${PEG_COLORS[c].name}`;
  // Colors that can't be in the code at all.
  const missing = [];
  for (let c = 0; c < level.colors; c++) if (!possible.some((code) => code.includes(c))) missing.push(c);
  for (let spot = 0; spot < level.pegs; spot++) {
    const color = current[spot];
    if (color == null) continue;
    if (missing.includes(color)) {
      return { kind: "missing", spot, color, count: possible.length, text: `${cap(colorName(color))} can't be in the code — your clues rule it out.` };
    }
    if (!possible.some((code) => code[spot] === color)) {
      return { kind: "spot", spot, color, count: possible.length, text: `${cap(colorName(color))} can't be in spot ${spot + 1} — no code that fits your clues has it there.` };
    }
  }
  if (possible.length === 1) {
    return { kind: "only", code: possible[0], count: 1, text: "Only one code fits all your clues — it's shown in your guess row." };
  }
  if (guesses.length) {
    // Only the next empty spot: tapping a color always fills that one, so the hint can be followed.
    const spot = current.indexOf(null);
    if (spot !== -1) {
      const color = possible[0][spot];
      if (possible.every((code) => code[spot] === color)) {
        return { kind: "known", spot, color, count: possible.length, text: `Your clues prove spot ${spot + 1} is ${colorName(color)}: every code that fits has it there.` };
      }
    }
  }
  const code = bestGuess(level, guesses, current);
  if (!code) {
    // Each peg could be right on its own, but no code has them all together.
    const spot = current.findLastIndex((color) => color != null);
    return { kind: "clash", spot, color: current[spot], count: possible.length, text: `No code that fits your clues has these marbles together — take out the glowing ${colorName(current[spot])} and try another color.` };
  }
  if (!current.includes(null)) {
    return { kind: "try", code, count: possible.length, text: `This guess fits every clue so far, so it could be right — tap Check.` };
  }
  const text = guesses.length
    ? `${possible.length} codes still fit your clues. Try the guess shown: it could be right, and its answer will rule out the most.`
    : "Start with a guess that tests several colors at once, like the one shown.";
  return { kind: "try", code, count: possible.length, text };
}

const cap = (text) => {
  // Capitalize the color name after its symbol: "♥ red" → "♥ Red".
  const i = text.indexOf(" ");
  return `${text.slice(0, i + 1)}${text[i + 1].toUpperCase()}${text.slice(i + 2)}`;
};
