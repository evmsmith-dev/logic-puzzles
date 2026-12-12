// Logic Puzzles: Home, the game screen, pop-ups and saving. The puzzles themselves are in
// src/puzzles (pure logic); this file wires them to the page.
import { DAILY_LEVEL, DAILY_PUZZLES, LEVELS, LEVEL_NAMES, PUZZLES, dailyRotation, firstDailyRotation, puzzleById, fifthDailyRotation, fourthDailyRotation, secondDailyRotation, thirdDailyRotation } from "./puzzles/index.js";
import { FREEZE_EVERY, MAX_FREEZES, dailyStreak, dayComplete, formatTime, recordDaily, recordScore, recordSolve, streakInfo } from "./lib/progress.js";
import { addDays, dateKey, newSeed } from "./lib/random.js";
import { KEYS, readJson, writeJson } from "./storage.js";
import { getSettings, onSettingsChange, setting, updateSettings } from "./lib/settings.js";
import { audioSettingsChanged, play, setMood, unlockAudio } from "./ui/audio.js";
import { animateMove, fitBoard, renderBoard } from "./ui/board.js";
import { buzz, hapticsAvailable } from "./ui/haptics.js";
import { anyOpen, backToHome, closeTop, enterGame, initOverlays, isOpen, openOverlay } from "./ui/overlays.js";
import { initInstall } from "./ui/install.js";
import { tileArt, tileColor } from "./ui/previews.js";
import { registerServiceWorker } from "./ui/update.js";

const byId = (id) => document.getElementById(id);
const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (n) => NUMBER_WORDS[n] ?? String(n);
const LONG_PRESS_MS = 450;

const app = {
  stats: readJson(KEYS.stats, {}),
  daily: readJson(KEYS.daily, {}),
  levels: readJson("levels", {}), // last level chosen per puzzle
  firstSeen: readJson("firstSeen", {}), // the day a puzzle added in an update first appeared here
  introSeen: readJson("introSeen", null), // puzzles whose rules have been shown once
  game: null, // { puzzleId, level, seed, daily, state, moves, elapsed, hinted, finished }
  flagMode: false,
  hint: null,
};

// ---------- Daily set ----------

/**
 * Notes the day each newly added puzzle first appears on this device, so a streak built before
 * it arrived isn't broken by a puzzle the player couldn't have played.
 */
function noteNewPuzzles() {
  const today = dateKey();
  let changed = false;
  for (const puzzle of PUZZLES) {
    if (puzzle.addedLater && !app.firstSeen[puzzle.id]) {
      app.firstSeen = { ...app.firstSeen, [puzzle.id]: today };
      changed = true;
    }
  }
  if (changed) writeJson("firstSeen", app.firstSeen);
}

/**
 * The puzzles in the daily set on `day`. Since Nonogram arrived the set rotates (see
 * dailyRotation); days before that keep the set they had, so older streaks still count.
 */
function dailyIds(day) {
  // The daily set has changed over time; each day keeps the set it had on this device.
  const original = () => DAILY_PUZZLES
    .filter((puzzle) => ["lights-out", "sliding-tiles", "minesweeper", "queens"].includes(puzzle.id))
    .filter((puzzle) => !puzzle.addedLater || (app.firstSeen[puzzle.id] && app.firstSeen[puzzle.id] <= day))
    .map((puzzle) => puzzle.id);
  const first = () => firstDailyRotation(day).map((puzzle) => puzzle.id);
  const second = () => secondDailyRotation(day).map((puzzle) => puzzle.id);
  const third = () => thirdDailyRotation(day).map((puzzle) => puzzle.id);
  const fourth = () => fourthDailyRotation(day).map((puzzle) => puzzle.id);
  const fifth = () => fifthDailyRotation(day).map((puzzle) => puzzle.id);
  const current = () => dailyRotation(day).map((puzzle) => puzzle.id);
  const eras = [
    { since: app.firstSeen.nonogram, ids: first },
    { since: app.firstSeen.zip, ids: second },
    { since: app.firstSeen.binary, ids: third },
    { since: app.firstSeen.sudoku, ids: fourth },
    { since: app.firstSeen.bridges, ids: fifth },
    { since: app.firstSeen["light-up"], ids: current },
  ];
  let ids = original;
  for (const era of eras) {
    if (!era.since || day < era.since) break;
    // On the day of an update, a player who had already finished the old set keeps it.
    const before = ids;
    ids = day === era.since && before().every((id) => app.daily[day]?.[id]) ? before : era.ids;
  }
  return ids();
}

/** Today's daily puzzles. */
const dailyToday = () => dailyIds(dateKey()).map(puzzleById);

// ---------- Home ----------

const shortDate = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
};

/** A game's coloured icon with a picture of its board (the emoji if it has no picture). */
const gameIcon = (puzzle, size = "") =>
  `<span class="game-icon${size ? ` ${size}` : ""}" aria-hidden="true" style="--tile-color: ${tileColor(puzzle.id)}">${tileArt(puzzle.id) || puzzle.emoji}</span>`;

// A game counts as new on Home for this many days after its `added` date, until it's played.
const NEW_FOR_DAYS = 28;
const WEEKDAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/** True once a level has been solved (Peg Jump: finished with one peg). */
const levelSolved = (puzzleId, level) => {
  const entry = app.stats[puzzleId]?.[level];
  return Boolean(entry?.solved > 0 || entry?.bestScore === 1);
};

const isNew = (puzzle, today) =>
  Boolean(puzzle.added) && today >= puzzle.added && today < addDays(puzzle.added, NEW_FOR_DAYS) && !app.stats[puzzle.id];

function renderHome() {
  const today = dateKey();
  const done = app.daily[today] || {};
  const todays = dailyToday();
  const finished = todays.filter((puzzle) => done[puzzle.id]).length;
  const allDone = finished === todays.length;
  const next = todays.find((puzzle) => !done[puzzle.id]);

  // The ring fills a quarter for each of today's four.
  byId("daily-ring").style.setProperty("--done", String(finished / todays.length));
  byId("daily-count").innerHTML = allDone ? "✓" : `${finished}/${todays.length}<small>today</small>`;
  byId("daily-status").textContent = allDone ? "All done for today 🎉" : `${finished} of ${todays.length} done`;
  byId("daily-date").textContent = `· ${shortDate(today)}`;
  byId("daily-next-name").innerHTML = allDone ? "All done 🎉" : `${gameIcon(next, "is-inline")} ${next.name}`;
  const nextBtn = byId("daily-next-btn");
  nextBtn.hidden = allDone;
  if (next) {
    nextBtn.dataset.next = next.id;
    nextBtn.textContent = finished ? "Play next ▶" : "Play ▶";
    nextBtn.setAttribute("aria-label", `Play today's ${next.name}`);
  }
  byId("daily-share-btn").hidden = !dayComplete(app.daily, today, dailyIds);

  byId("daily-list").innerHTML = todays.map((puzzle) => {
    const result = done[puzzle.id];
    const label = `${puzzle.name}, today's ${LEVEL_NAMES[DAILY_LEVEL]} puzzle${result ? `, solved in ${formatTime(result.time)}` : ""}`;
    return `<button type="button" class="daily-item${result ? " is-done" : ""}${puzzle === next ? " is-next" : ""}" data-daily="${puzzle.id}" aria-label="${label}">
      ${gameIcon(puzzle, "is-daily")}
      <span class="daily-name">${result ? `✓ ${formatTime(result.time)}` : puzzle.name}</span>
    </button>`;
  }).join("");

  // This week, Monday to Sunday: 🔥 on finished days, a dashed ring on today until it's done.
  const monday = addDays(today, -((new Date(`${today}T12:00:00`).getDay() + 6) % 7));
  byId("daily-week").innerHTML = WEEKDAY_LETTERS.map((letter, i) => {
    const day = addDays(monday, i);
    const complete = day <= today && dayComplete(app.daily, day, dailyIds);
    const state = complete ? "is-done" : day === today ? "is-today" : day < today ? "is-past" : "is-future";
    const words = complete ? "finished" : day === today ? "today" : day < today ? "not finished" : "";
    return `<li class="week-day ${state}" aria-label="${shortDate(day)}${words ? `, ${words}` : ""}"><span class="week-dot" aria-hidden="true">${complete ? "🔥" : ""}</span><span aria-hidden="true">${letter}</span></li>`;
  }).join("");

  const { streak, freezes } = streakInfo(app.daily, today, dailyIds);
  byId("daily-streak").textContent = streak
    ? `🔥 ${streak}-day streak${freezes ? ` · 🧊 ${freezes} freeze${freezes > 1 ? "s" : ""}` : ""}`
    : `Finish all ${inWords(todays.length)} to start a streak`;
  byId("daily-streak").classList.toggle("is-tip", !streak);

  // One coloured tile per puzzle, with a picture of its board and a star per level solved.
  // Tapping a tile opens the level panel (showLevels).
  let stars = 0;
  byId("puzzle-list").innerHTML = PUZZLES.map((puzzle) => {
    const level = app.levels[puzzle.id] || "easy";
    const best = bestText(puzzle.id, level);
    const solved = LEVELS.map((l) => levelSolved(puzzle.id, l));
    const count = solved.filter(Boolean).length;
    stars += count;
    const fresh = isNew(puzzle, today);
    const label = `${puzzle.name}${fresh ? ", new" : ""}: ${count} of 3 levels solved; ${LEVEL_NAMES[level]}${best ? `, ${best}` : ""}`;
    return `<button type="button" class="puzzle-tile" data-puzzle="${puzzle.id}" style="--tile-color: ${tileColor(puzzle.id)}" aria-label="${label}">
      ${fresh ? `<span class="tile-new" aria-hidden="true">NEW</span>` : ""}
      <span class="tile-picture" aria-hidden="true">${tileArt(puzzle.id) || puzzle.emoji}</span>
      <span class="puzzle-name">${puzzle.name}</span>
      <span class="tile-stars" aria-hidden="true">${solved.map((s) => `<span class="${s ? "is-on" : ""}">★</span>`).join("")}</span>
    </button>`;
  }).join("");
  byId("star-total").textContent = `${stars} of ${PUZZLES.length * LEVELS.length} ★`;
  byId("star-total").setAttribute("aria-label", `${stars} of ${PUZZLES.length * LEVELS.length} stars`);

  const saved = readJson(KEYS.current, null);
  const continueBtn = byId("continue-btn");
  const puzzle = saved && puzzleById(saved.puzzleId);
  continueBtn.hidden = !puzzle;
  if (puzzle) {
    const label = saved.daily ? `Today's ${puzzle.name}` : `${puzzle.name} · ${LEVEL_NAMES[saved.level]}`;
    continueBtn.innerHTML = `${gameIcon(puzzle, "is-continue")}
      <span class="continue-text"><strong>Continue</strong> ${label}</span>
      <span class="continue-time">${formatTime(saved.elapsed)} ›</span>`;
  }
}

/** A short best result for a puzzle and level ("Best 0:42", "3 solved", "Best finish: 2 pegs"), or "". */
function bestText(puzzleId, level, { long = false } = {}) {
  const best = app.stats[puzzleId]?.[level];
  if (best?.bestTime != null) return `Best ${formatTime(best.bestTime)}${long ? ` · ${best.solved} solved` : ""}`;
  if (best?.solved) return `${best.solved} solved`;
  if (best?.bestScore != null) return `Best finish: ${best.bestScore} pegs`; // Peg Jump before a one-peg finish
  return "";
}

// ---------- Choosing a level ----------

let levelPuzzle = null; // the puzzle the level panel is for

/** Opens the level panel for a puzzle: its three levels with their best results, and Play. */
function showLevels(puzzleId) {
  const puzzle = puzzleById(puzzleId);
  levelPuzzle = puzzleId;
  const icon = byId("level-emoji");
  icon.style.setProperty("--tile-color", tileColor(puzzle.id));
  icon.innerHTML = tileArt(puzzle.id) || puzzle.emoji;
  byId("level-title").textContent = puzzle.name;
  byId("level-tagline").textContent = puzzle.tagline;
  drawLevelChoices();
  openOverlay("level-overlay", { focus: "#level-play" });
}

function drawLevelChoices() {
  const puzzle = puzzleById(levelPuzzle);
  const chosen = app.levels[levelPuzzle] || "easy";
  byId("level-choices").innerHTML = LEVELS.map((level) => {
    const best = bestText(levelPuzzle, level, { long: true });
    return `<button type="button" class="level-choice" data-level="${level}" aria-pressed="${level === chosen}">
      <span class="level-name">${LEVEL_NAMES[level]}</span>
      <span class="level-size">${puzzle.sizes[level]}</span>
      <span class="level-best">${best || "Not played yet"}</span>
    </button>`;
  }).join("");
  byId("level-play").dataset.play = levelPuzzle;
  byId("level-play").textContent = `Play ${LEVEL_NAMES[chosen]}`;
}

/** Closes the top pop-up, then runs `action` once it has closed (so history stays in step). */
function afterClosing(action) {
  const onClosed = () => {
    removeEventListener("popstate", onClosed);
    setTimeout(action, 0);
  };
  addEventListener("popstate", onClosed);
  closeTop();
}

// ---------- The game ----------

let timerHandle = null;
let runningSince = null; // performance.now() when the clock last started, or null if stopped
let lastResult = null; // the finished puzzle's result pop-up, so "🏁 Result" can bring it back

const elapsed = () => app.game.elapsed + (runningSince === null ? 0 : performance.now() - runningSince);

function startClock() {
  if (runningSince !== null || !app.game || app.game.finished) return;
  runningSince = performance.now();
  clearInterval(timerHandle);
  timerHandle = setInterval(updateStatus, 250);
}

function stopClock() {
  if (runningSince === null) return;
  app.game.elapsed = elapsed();
  runningSince = null;
  clearInterval(timerHandle);
  timerHandle = null;
}

function saveGame() {
  if (!app.game) return;
  if (app.game.finished) {
    writeJson(KEYS.current, null);
    return;
  }
  const { puzzleId, level, seed, daily, state, moves, hinted } = app.game;
  writeJson(KEYS.current, { puzzleId, level, seed, daily, state, moves, hinted, elapsed: elapsed() });
}

function updateStatus() {
  const { game } = app;
  if (!game) return;
  byId("game-time").textContent = formatTime(elapsed());
  const puzzle = puzzleById(game.puzzleId);
  const [label, value] = puzzle.counter?.(game.state) ?? ["Moves", game.moves];
  byId("game-moves-label").textContent = label;
  byId("game-moves").textContent = value;
  const par = game.state.par;
  byId("game-par-item").hidden = !par;
  if (par) byId("game-par").textContent = par;
  if (puzzle.undo) byId("undo-btn").disabled = game.finished || !puzzle.canUndo(game.state);
  // Once the puzzle is over, Hint gives way to a button that brings the result back.
  const over = Boolean(game.finished && lastResult);
  byId("result-btn").hidden = !over;
  byId("hint-btn").hidden = over || byId("hint-btn").dataset.off === "true";
}

function drawBoard() {
  const { game } = app;
  renderBoard(byId("board"), game.puzzleId, game.state, { hint: app.hint, finished: game.finished, regionLetters: setting("regionLetters") });
  fitBoard(byId("board-area"), byId("board"), game.puzzleId, game.state);
  updateStatus();
}

function showGame() {
  const { game } = app;
  const puzzle = puzzleById(game.puzzleId);
  byId("home").hidden = true;
  byId("game").hidden = false;
  byId("game-name").innerHTML = `${gameIcon(puzzle, "is-inline")} ${puzzle.name}`;
  byId("game-level").textContent = game.daily ? `Daily · ${shortDate(game.daily)}` : `${LEVEL_NAMES[game.level]} · ${puzzle.sizes[game.level]}`;
  byId("game-level").classList.toggle("is-daily", Boolean(game.daily));
  byId("flag-btn").hidden = game.puzzleId !== "minesweeper";
  setFlagMode(false);
  byId("hint-btn").dataset.off = String(puzzle.hasHint ? !puzzle.hasHint(game.state) : false);
  byId("undo-btn").hidden = !puzzle.undo;
  byId("new-btn").hidden = Boolean(game.daily); // the daily puzzle is fixed for the day
  app.hint = null;
  hideHintToast();
  window.scrollTo(0, 0);
  drawBoard();
  setMood(game.puzzleId);
  startClock();
}

/** The first time a puzzle is opened, shows its rules; the clock waits until they're closed. */
function showIntroOnce() {
  const { puzzleId } = app.game;
  if (app.introSeen?.[puzzleId]) return;
  app.introSeen = { ...app.introSeen, [puzzleId]: true };
  writeJson("introSeen", app.introSeen);
  stopClock();
  showHelp(puzzleId, { onClose: () => startClock() });
}

/** Starts a puzzle. `daily` is today's date key for the daily puzzle. */
function startGame(puzzleId, level, { daily = null, resume = null } = {}) {
  const puzzle = puzzleById(puzzleId);
  lastResult = null;
  if (resume) {
    app.game = { ...resume, finished: false };
  } else {
    const seed = daily || newSeed();
    app.game = { puzzleId, level, seed, daily, state: puzzle.create(level, seed), moves: 0, elapsed: 0, hinted: false, finished: false };
  }
  const wasOnGame = !byId("game").hidden;
  showGame();
  if (!wasOnGame) enterGame(leaveGame);
  showIntroOnce(); // after enterGame, so closing the rules returns to the game
  saveGame();
}

function leaveGame() {
  stopClock();
  saveGame();
  hideHintToast();
  setMood(null);
  app.game = null;
  byId("game").hidden = true;
  byId("home").hidden = false;
  renderHome();
}

function setFlagMode(on) {
  app.flagMode = on;
  const button = byId("flag-btn");
  button.textContent = on ? "🚩 Flag" : "⛏️ Dig";
  button.setAttribute("aria-pressed", String(on));
  button.classList.toggle("is-flagging", on);
}

function afterMove(moved) {
  const { game } = app;
  const puzzle = puzzleById(game.puzzleId);
  game.moves += moved;
  app.hint = null;
  hideHintToast();
  if (puzzle.isWon(game.state)) finishGame(true);
  else if (puzzle.isLost?.(game.state)) finishGame(false);
  else {
    drawBoard();
    saveGame();
  }
}

function tap(index) {
  const { game } = app;
  if (!game || game.finished) return;
  const puzzle = puzzleById(game.puzzleId);
  const before = game.state;
  const { state, moved } = puzzle.tap(game.state, index, { flagMode: app.flagMode, autoCross: setting("autoCross") });
  if (state === before) return;
  game.state = state;
  // The move's sound first, so a win's chime and feel come after it. (feedback never throws.)
  feedback(puzzle.feel?.(before, state, index) ?? { haptic: "tap" });
  afterMove(moved);
  animateMove(byId("board"), game.puzzleId, before, state);
  showNotice(puzzle, before, state);
}

/** A puzzle's message after a move, if it has one (Zip: the line skipped squares). */
function showNotice(puzzle, before, after) {
  const note = !app.game?.finished && puzzle.notice?.(before, after);
  if (note) toast(note, { untilMove: true });
}

/** Plays a move's sound and vibration: { sound, haptic, detail }. */
function feedback({ sound = null, haptic = null, detail = {} }) {
  try {
    if (sound) play(sound, detail);
    if (haptic) buzz(haptic);
  } catch {
    // Sound and vibration are extras; a failure must never stop the game.
  }
}

function flagSquare(index) {
  const { game } = app;
  if (!game || game.finished || game.puzzleId !== "minesweeper") return;
  const next = puzzleById("minesweeper").flag(game.state, index);
  if (next === game.state) return;
  game.state = next;
  feedback({ sound: "flag", haptic: "flag" });
  afterMove(0);
}

/** Takes back the last move. After a round that ended with no moves left, play carries on. */
function undoMove() {
  const { game } = app;
  const puzzle = game && puzzleById(game.puzzleId);
  if (!puzzle?.undo || !puzzle.canUndo(game.state)) return;
  game.state = puzzle.undo(game.state);
  game.moves = Math.max(0, game.moves - 1);
  game.finished = false;
  lastResult = null;
  app.hint = null;
  hideHintToast();
  play("undo");
  drawBoard();
  startClock();
  saveGame();
}

function showHint() {
  const { game } = app;
  if (!game || game.finished) return;
  const puzzle = puzzleById(game.puzzleId);
  const index = puzzle.hint(game.state);
  if (index === null) {
    toast(puzzle.noHintText?.(game.state) ?? "No hint right now.");
    return;
  }
  game.hinted = true;
  app.hint = index;
  drawBoard();
  saveGame();
  play("hint");
  if (puzzle.hintInBoard?.(game.state)) return; // the board shows the words itself
  // The hint stays up until the next move, so there's time to read it.
  toast(puzzle.hintText?.(game.state, index, { regionLetters: setting("regionLetters") }) ?? "Try tapping the glowing square.", {
    untilMove: true,
    avoid: [...document.querySelectorAll("#board .is-hint")],
    top: Boolean(puzzle.look.keys),
  });
}

function finishGame(won) {
  const { game } = app;
  stopClock();
  game.finished = true;
  const time = game.elapsed;
  drawBoard();
  writeJson(KEYS.current, null);
  const puzzle = puzzleById(game.puzzleId);
  if (!won) {
    const { emoji, title, text, undo, score, scoreName, sound, haptic } = puzzle.lostResult(game.state);
    feedback({ sound, haptic });
    let note = text;
    if (score != null) {
      // A ranked finish (Peg Jump with pegs left): keep the best one.
      const previous = app.stats[game.puzzleId]?.[game.level]?.bestScore;
      let newBest;
      ({ stats: app.stats, newBest } = recordScore(app.stats, game.puzzleId, game.level, score));
      writeJson(KEYS.stats, app.stats);
      note = `${newBest && previous != null ? "Your best finish yet! " : ""}${text}`;
      if (!newBest) note += ` Your best: ${scoreName(previous)}.`;
    }
    showResult({
      emoji,
      title,
      text: note,
      stats: [],
      primary: undo ? ["↶ Undo", () => undoMove()] : ["Try again", () => restartGame()],
      secondary: undo
        ? ["Start over", () => restartGame()]
        : game.daily ? ["Home", () => backToHome()] : ["New puzzle", () => startGame(game.puzzleId, game.level)],
      delay: RESULT_DELAY.lost,
    });
    return;
  }
  const result = { time, moves: game.moves, hinted: game.hinted };
  let newBest = { time: false, moves: false };
  if (game.daily) {
    app.daily = recordDaily(app.daily, game.daily, game.puzzleId, result);
    writeJson(KEYS.daily, app.daily);
  }
  ({ stats: app.stats, newBest } = recordSolve(app.stats, game.puzzleId, game.level, result));
  writeJson(KEYS.stats, app.stats);
  if (puzzle.scored) {
    // A one-peg finish is the best possible score.
    ({ stats: app.stats } = recordScore(app.stats, game.puzzleId, game.level, 1));
    writeJson(KEYS.stats, app.stats);
  }
  celebrate();
  feedback({ sound: "win", haptic: "win" });
  const stats = [
    setting("relaxed") ? null : ["Time", formatTime(time) + (newBest.time ? " 🏅" : "")],
    puzzle.showMoves === false ? null : ["Moves", String(game.moves) + (newBest.moves ? " 🏅" : "")],
    game.state.par ? ["Fewest possible", String(game.state.par)] : null,
  ].filter(Boolean);
  const bestNote = newBest.time && !setting("relaxed") ? "A new best time!" : game.hinted ? "Solved with a hint — hints don't count toward your best time." : "";
  const today = dateKey();
  const remaining = dailyToday().filter((p) => !app.daily[today]?.[p.id]);
  let text = [puzzle.winText?.(game.state), bestNote].filter(Boolean).join(" ");
  if (game.daily) {
    text = remaining.length
      ? `${bestNote ? `${bestNote} ` : ""}${remaining.length} more daily puzzle${remaining.length > 1 ? "s" : ""} to go.`
      : `That's all ${inWords(dailyToday().length)} for today! 🔥 ${dailyStreak(app.daily, today, dailyIds)}-day streak.`;
  }
  showResult({
    emoji: "🎉",
    art: puzzle.resultArt?.(game.state) ?? null,
    title: `${puzzle.name} solved!`,
    text,
    stats,
    primary: game.daily
      ? (remaining.length ? ["Next puzzle", () => startGame(remaining[0].id, DAILY_LEVEL, { daily: today })] : ["Share", () => shareDaily()])
      : ["New puzzle", () => startGame(game.puzzleId, game.level)],
    secondary: ["Home", () => backToHome()],
  });
}

function restartGame() {
  const { game } = app;
  if (!game) return;
  const puzzle = puzzleById(game.puzzleId);
  // The clock keeps going on a restart, so restarting can't be used to get a better time.
  const keep = game.finished ? 0 : elapsed();
  stopClock();
  Object.assign(game, { state: puzzle.restart(game.state), moves: 0, finished: false, elapsed: keep });
  lastResult = null;
  app.hint = null;
  hideHintToast();
  drawBoard();
  startClock();
  saveGame();
}

// ---------- Pop-ups ----------

// A pause before the result pop-up, so the finished board can be seen first. A win gets a
// longer one, time to take in the solved board and the confetti.
const RESULT_DELAY = { won: 1500, lost: 800 };

function showResult({ emoji, title, text, stats, primary, secondary, art = null, delay = RESULT_DELAY.won }) {
  // A picture of the finished board (Nonogram) takes the place of the emoji.
  if (art) byId("result-emoji").innerHTML = art;
  else byId("result-emoji").textContent = emoji;
  byId("result-title").textContent = title;
  byId("result-text").textContent = text;
  byId("result-text").hidden = !text;
  byId("result-stats").innerHTML = stats.map(([label, value]) => `<div class="result-stat"><span>${label}</span><strong>${value}</strong></div>`).join("");
  byId("result-primary").textContent = primary[0];
  byId("result-secondary").textContent = secondary[0];
  const result = { primary: primary[1], secondary: secondary[1] };
  lastResult = result;
  updateStatus();
  const { game } = app;
  setTimeout(() => {
    // Not if the player has moved on in the meantime (or already opened it with 🏁 Result).
    if (lastResult === result && app.game === game && game.finished && !byId("game").hidden && !anyOpen()) openResult();
  }, delay);
}

function openResult() {
  if (!lastResult || !app.game?.finished) return;
  openOverlay("result-overlay", { focus: "#result-primary" });
}

function runResultAction(which) {
  if (!isOpen("result-overlay")) return; // a second tap while it closes
  const action = lastResult?.[which];
  if (!action) return;
  if (action === backToHome) {
    backToHome();
    return;
  }
  // Close the pop-up first; start the next thing once it has closed.
  const onClosed = () => {
    removeEventListener("popstate", onClosed);
    setTimeout(action, 0);
  };
  addEventListener("popstate", onClosed);
  closeTop();
}

/** Asks before doing something that loses progress. Resolves true for the red button. */
function askConfirm({ title, text, ok }) {
  byId("confirm-title").textContent = title;
  byId("confirm-text").textContent = text;
  byId("confirm-ok").textContent = ok;
  return new Promise((resolve) => {
    let answer = false;
    byId("confirm-ok").onclick = () => {
      answer = true;
      closeTop();
    };
    openOverlay("confirm-overlay", { focus: "#confirm-cancel", onClose: () => resolve(answer) });
  });
}

/** One game's rules. From the list of games (`fromGuide`), "‹ All games" and Back return to it. */
function showHelp(puzzleId, { onClose = null } = {}) {
  const puzzle = puzzleById(puzzleId);
  const fromGuide = isOpen("guide-overlay");
  byId("help-title").textContent = `How to play ${puzzle.name}`;
  byId("help-back").hidden = !fromGuide;
  byId("help-body").innerHTML = `
    <p class="help-lead">${gameIcon(puzzle, "is-medium")}<span>${puzzle.tagline}.</span></p>
    <section class="help-section">
      <ul>${puzzle.rules.map((rule) => `<li>${rule}</li>`).join("")}</ul>
    </section>`;
  byId("help-body").scrollTop = 0;
  // The list stays open underneath (for Back), but out of sight.
  byId("guide-overlay").classList.toggle("is-covered", fromGuide);
  openOverlay("help-overlay", {
    focus: fromGuide ? "#help-back" : undefined,
    onClose: () => {
      byId("guide-overlay").classList.remove("is-covered");
      if (fromGuide) byId("guide-body").querySelector(`[data-rules="${puzzleId}"]`)?.focus({ preventScroll: true });
      onClose?.();
    },
  });
}

/** How to play, for every game: the daily rules, then a grid of games, each opening its rules. */
function showGuide() {
  byId("guide-body").innerHTML = `
    <section class="help-section help-daily">
      <h3>🔥 Daily puzzles &amp; streaks</h3>
      <ul>
        <li>${cap(inWords(dailyToday().length))} ${LEVEL_NAMES[DAILY_LEVEL]} puzzles a day, the same for everyone. Finish them all to keep your streak.</li>
        <li>🧊 ${FREEZE_EVERY} days in a row earns a freeze (hold up to ${MAX_FREEZES}). It saves your streak if you miss a day.</li>
        <li>💡 A puzzle solved with a hint doesn't set a best time.</li>
      </ul>
    </section>
    <h3 class="guide-heading">The games</h3>
    <ul class="guide-list">${PUZZLES.map((puzzle) => `
      <li><button type="button" class="guide-row" data-rules="${puzzle.id}" aria-label="${puzzle.name} rules: ${puzzle.tagline}">
        ${gameIcon(puzzle)}
        <span class="guide-text"><strong>${puzzle.name}</strong></span>
      </button></li>`).join("")}
    </ul>`;
  openOverlay("guide-overlay");
}

const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Setting switches: element id → setting name.
const SWITCHES = {
  "set-sound": "sound",
  "set-music": "music",
  "set-vibration": "vibration",
  "set-relaxed": "relaxed",
  "set-auto-cross": "autoCross",
  "set-region-letters": "regionLetters",
  "set-large-text": "largeText",
};

function showSettings() {
  const current = readJson(KEYS.theme, "auto");
  document.querySelectorAll(".theme-btn").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.themeValue === current)));
  const settings = getSettings();
  for (const [id, name] of Object.entries(SWITCHES)) byId(id).checked = settings[name];
  byId("set-music-volume").value = Math.round(settings.musicVolume * 100);
  showMusicOptions(settings);
  byId("vibration-row").hidden = !hapticsAvailable();
  openOverlay("settings-overlay");
}

/** Music style and volume show only while music is on. */
function showMusicOptions(settings) {
  byId("music-volume-row").hidden = !settings.music;
  byId("music-style-row").hidden = !settings.music;
  document.querySelectorAll(".music-style-btn").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.musicStyle === settings.musicStyle)));
}

/** Settings that change the page itself. */
function applySettings(settings) {
  document.documentElement.classList.toggle("large-text", settings.largeText);
  document.documentElement.classList.toggle("relaxed", settings.relaxed);
}

function applyTheme(preference) {
  const dark = preference === "dark" || (preference === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
}

// ---------- Small helpers ----------

let toastHandle = null;
let toastUntilMove = false;

/** Shows a short message. With `untilMove`, it stays until the next move instead of fading. */
function toast(message, { untilMove = false, avoid = [], top = false } = {}) {
  const el = byId("toast");
  el.textContent = message;
  // Move to the top if the message would cover any of the squares in `avoid`.
  // Held sideways the message sits beside the board (see styles.css), so it never needs to move.
  const sideways = matchMedia("(orientation: landscape) and (min-aspect-ratio: 5/4)").matches;
  // `top`: the board has its own buttons underneath (Sudoku's number keys), so the message always goes up.
  const atTop = !sideways && (top || avoid.some((cell) => cell.getBoundingClientRect().bottom > innerHeight * 0.5));
  el.classList.toggle("at-top", atTop);
  // At the top (or beside the board, held sideways) it sits just under the timer and counter,
  // so they stay readable.
  const underStatus = `${document.querySelector("#game .game-status").getBoundingClientRect().bottom + 6}px`;
  el.style.top = atTop || (sideways && !byId("game").hidden) ? underStatus : "";
  el.classList.add("is-visible");
  clearTimeout(toastHandle);
  toastUntilMove = untilMove;
  if (!untilMove) toastHandle = setTimeout(() => el.classList.remove("is-visible"), 2200);
}

function hideHintToast() {
  if (!toastUntilMove) return;
  toastUntilMove = false;
  byId("toast").classList.remove("is-visible");
}

function celebrate() {
  if (typeof window.confetti !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  window.confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
}

async function shareDaily() {
  const today = dateKey();
  const lines = dailyToday().map((puzzle) => {
    const result = app.daily[today]?.[puzzle.id];
    return `${puzzle.emoji} ${result ? formatTime(result.time) : "—"}${result?.hinted ? " (hint)" : ""}`;
  });
  const streak = dailyStreak(app.daily, today, dailyIds);
  const url = new URL(".", location.href).href; // the app's address, without index.html
  const text = [
    `Logic Puzzles daily 🧩 ${shortDate(today)}`,
    ...lines,
    ...(streak > 1 ? [`🔥 ${streak}-day streak`] : []),
    "",
    `Can you beat my times? Play free: ${url}`,
  ].join("\n");
  try {
    if (navigator.share) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      toast("Copied — paste it to share.");
    }
  } catch {
    // Sharing was cancelled.
  }
}

// ---------- Wiring ----------

function wireBoard() {
  const board = byId("board");
  let pressTimer = null;
  let longPressed = false;
  let drag = null; // { pointerId, start, active, saved, painted, value, from }
  let dragged = false;

  // Puzzles with paint() (Queens, Nonogram): dragging across squares marks them all, as the
  // puzzle decides. The whole drag is one undo step.
  const paint = (index) => {
    const puzzle = puzzleById(app.game.puzzleId);
    drag.painted.add(index);
    const next = puzzle.paint(app.game.state, index, { first: !drag.saved, value: drag.value, from: drag.from });
    if (next === app.game.state) return;
    if (!drag.saved) app.game.moves += 1;
    drag.saved = true;
    const before = app.game.state;
    app.game.state = next;
    feedback(puzzle.paintFeel(drag.value));
    afterMove(0); // redraws and saves, and a drag can finish the puzzle
    showNotice(puzzle, before, next);
  };
  board.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.pointerId || !app.game || app.game.finished) return;
    const tracing = puzzleById(app.game.puzzleId).traces; // Zip: draw square by square, back and forth
    if (event.pointerType === "mouse" && event.buttons === 0) {
      endDrag(); // the button was let go outside the board
      return;
    }
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest?.("#board [data-index]");
    if (!cell) return;
    const index = Number(cell.dataset.index);
    if (!drag.active) {
      if (index === drag.start) return;
      drag.active = true;
      dragged = true;
      paint(drag.start);
    }
    if (tracing ? index !== drag.last : !drag.painted.has(index)) paint(index);
    drag.last = index;
  });
  const endDrag = () => { drag = null; };
  // A drag can end anywhere, even off the board.
  addEventListener("pointerup", endDrag);
  addEventListener("pointercancel", endDrag);

  board.addEventListener("pointerdown", (event) => {
    const cell = event.target.closest("[data-index]");
    longPressed = false;
    dragged = false;
    const puzzle = app.game && puzzleById(app.game.puzzleId);
    if (cell && puzzle?.paint && !app.game.finished) {
      const start = Number(cell.dataset.index);
      drag = {
        pointerId: event.pointerId, start, active: false, saved: false, painted: new Set(),
        value: puzzle.paintValue(app.game.state, start), from: app.game.state.marks?.[start], // Zip has no marks
      };
    }
    if (!cell || app.game?.puzzleId !== "minesweeper") return;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      longPressed = true;
      flagSquare(Number(cell.dataset.index));
    }, LONG_PRESS_MS);
  });
  const cancel = () => clearTimeout(pressTimer);
  board.addEventListener("pointerup", () => { cancel(); endDrag(); });
  board.addEventListener("pointerleave", cancel);
  board.addEventListener("pointercancel", () => { cancel(); endDrag(); });
  board.addEventListener("contextmenu", (event) => {
    // Right-click flags on a computer; on phones, stop the long-press menu.
    event.preventDefault();
    const cell = event.target.closest("[data-index]");
    if (cell && !longPressed && event.pointerType !== "touch") flagSquare(Number(cell.dataset.index));
  });
  board.addEventListener("click", (event) => {
    const cell = event.target.closest("[data-index]");
    if (!cell) return;
    if (longPressed || dragged) {
      // The long press already flagged, or the drag already marked.
      longPressed = false;
      dragged = false;
      return;
    }
    tap(Number(cell.dataset.index));
  });
}

/**
 * Players from before per-puzzle intros saw every puzzle's rules on their first visit, so don't
 * show intros for puzzles they've already played.
 */
function noteSeenIntros() {
  if (app.introSeen) return;
  const played = new Set(Object.keys(app.stats));
  for (const day of Object.values(app.daily)) for (const id of Object.keys(day)) played.add(id);
  const saved = readJson(KEYS.current, null);
  if (saved) played.add(saved.puzzleId);
  app.introSeen = readJson(KEYS.helpSeen, false) ? Object.fromEntries([...played].map((id) => [id, true])) : {};
  writeJson("introSeen", app.introSeen);
}

function wireSettings() {
  for (const [id, name] of Object.entries(SWITCHES)) {
    byId(id).addEventListener("change", (event) => updateSettings({ [name]: event.target.checked }));
  }
  byId("set-music-volume").addEventListener("input", (event) => updateSettings({ musicVolume: Number(event.target.value) / 100 }));
  document.querySelectorAll(".music-style-btn").forEach((button) => button.addEventListener("click", () => updateSettings({ musicStyle: button.dataset.musicStyle })));
  onSettingsChange((settings, changes) => {
    applySettings(settings);
    showMusicOptions(settings);
    if ("sound" in changes || "music" in changes || "musicVolume" in changes) audioSettingsChanged();
    if ("vibration" in changes && settings.vibration) buzz("tap");
    if (app.game && ("regionLetters" in changes || "relaxed" in changes)) drawBoard();
  });
  applySettings(getSettings());
  // Browsers only allow sound after a tap. iPhones count only the end of a tap (or a click),
  // so listen for those too; unlockAudio is cheap once audio is running.
  for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) {
    document.addEventListener(type, unlockAudio, { passive: true, capture: true });
  }
}

function init() {
  noteNewPuzzles();
  noteSeenIntros();
  initOverlays();
  wireBoard();
  wireSettings();

  byId("puzzle-list").addEventListener("click", (event) => {
    const tile = event.target.closest("[data-puzzle]");
    if (tile) showLevels(tile.dataset.puzzle);
  });
  byId("level-choices").addEventListener("click", (event) => {
    const choice = event.target.closest("[data-level]");
    if (!choice) return;
    app.levels = { ...app.levels, [levelPuzzle]: choice.dataset.level };
    writeJson("levels", app.levels);
    drawLevelChoices();
    renderHome();
    byId("level-choices").querySelector(`[data-level="${choice.dataset.level}"]`)?.focus();
  });
  byId("level-play").addEventListener("click", () => {
    const id = levelPuzzle;
    afterClosing(() => startNewFromHome(id, app.levels[id] || "easy"));
  });
  byId("level-rules").addEventListener("click", () => {
    const id = levelPuzzle;
    afterClosing(() => showHelp(id));
  });
  byId("daily-list").addEventListener("click", (event) => {
    const item = event.target.closest("[data-daily]");
    if (!item) return;
    const today = dateKey();
    if (app.daily[today]?.[item.dataset.daily]) {
      toast("Already solved today — new puzzles tomorrow!");
      return;
    }
    startNewFromHome(item.dataset.daily, DAILY_LEVEL, today);
  });
  byId("continue-btn").addEventListener("click", () => {
    const saved = readJson(KEYS.current, null);
    if (saved && puzzleById(saved.puzzleId)) startGame(saved.puzzleId, saved.level, { daily: saved.daily, resume: saved });
  });
  byId("daily-share-btn").addEventListener("click", shareDaily);
  byId("daily-next-btn").addEventListener("click", (event) => {
    const id = event.currentTarget.dataset.next;
    if (id) startNewFromHome(id, DAILY_LEVEL, dateKey());
  });
  byId("help-btn").addEventListener("click", () => showGuide());
  byId("guide-body").addEventListener("click", (event) => {
    const row = event.target.closest("[data-rules]");
    if (row) showHelp(row.dataset.rules);
  });
  byId("settings-btn").addEventListener("click", showSettings);
  document.querySelectorAll(".theme-btn").forEach((button) => button.addEventListener("click", () => {
    writeJson(KEYS.theme, button.dataset.themeValue);
    applyTheme(button.dataset.themeValue);
    document.querySelectorAll(".theme-btn").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
  }));
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => applyTheme(readJson(KEYS.theme, "auto")));

  byId("game-back-btn").addEventListener("click", () => backToHome());
  byId("game-help-btn").addEventListener("click", () => showHelp(app.game?.puzzleId));
  byId("hint-btn").addEventListener("click", showHint);
  byId("undo-btn").addEventListener("click", undoMove);
  byId("flag-btn").addEventListener("click", () => setFlagMode(!app.flagMode));
  byId("restart-btn").addEventListener("click", async () => {
    if (!app.game) return;
    if (app.game.moves > 0 && !app.game.finished) {
      const ok = await askConfirm({ title: "Start this puzzle over?", text: "Your moves will be undone. The clock keeps running.", ok: "Restart" });
      if (!ok) return;
    }
    restartGame();
  });
  byId("new-btn").addEventListener("click", async () => {
    if (!app.game) return;
    if (app.game.moves > 0 && !app.game.finished) {
      const ok = await askConfirm({ title: "Start a new puzzle?", text: "This one will be lost.", ok: "New puzzle" });
      if (!ok) return;
    }
    startGame(app.game.puzzleId, app.game.level);
  });
  byId("result-primary").addEventListener("click", () => runResultAction("primary"));
  byId("result-secondary").addEventListener("click", () => runResultAction("secondary"));
  byId("result-btn").addEventListener("click", openResult);

  // Pause the clock while the app is in the background, and save in case it's closed.
  document.addEventListener("visibilitychange", () => {
    if (!app.game) return;
    if (document.visibilityState === "hidden") {
      stopClock();
      saveGame();
    } else if (!anyOpen()) startClock(); // pop-ups (rules, results) restart it when they close
  });
  addEventListener("pagehide", () => saveGame());
  addEventListener("resize", () => {
    if (app.game) drawBoard(); // a turned phone can change the board's layout, not just its size
  });

  renderHome();
  document.body.classList.add("is-ready");
  writeJson(KEYS.helpSeen, true); // each puzzle's rules now show the first time it's opened
  initInstall();
  registerServiceWorker();
}

/** From Home: an unfinished puzzle is replaced only after asking. */
async function startNewFromHome(puzzleId, level, daily = null) {
  const saved = readJson(KEYS.current, null);
  const same = saved && saved.puzzleId === puzzleId && saved.level === level && saved.daily === daily;
  if (same) {
    startGame(puzzleId, level, { daily, resume: saved });
    return;
  }
  if (saved && saved.moves > 0) {
    const name = puzzleById(saved.puzzleId)?.name || "puzzle";
    const ok = await askConfirm({ title: `Leave your ${name}?`, text: "You have an unfinished puzzle. Starting a new one will replace it.", ok: "Start new" });
    if (!ok) return;
  }
  startGame(puzzleId, level, { daily });
}

init();
