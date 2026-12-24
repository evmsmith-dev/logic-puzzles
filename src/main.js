// Logic Puzzles: Home, the game screen, pop-ups and saving. The puzzles themselves are in
// src/puzzles (pure logic); this file wires them to the page.
import { DAILY_LEVEL, DAILY_PUZZLES, LEVELS, LEVEL_NAMES, PUZZLES, levelName, levelsOf, dailyRotation, firstDailyRotation, puzzleById, fifthDailyRotation, fourthDailyRotation, secondDailyRotation, sixthDailyRotation, thirdDailyRotation } from "./puzzles/index.js";
import { FREEZE_EVERY, MASTERY, MAX_FREEZES, averageTime, cleanSolves, masteryRank, dailyStreak, dayComplete, formatTime, recordDaily, recordScore, recordSolve, streakInfo } from "./lib/progress.js";
import { addDays, dateKey, newSeed } from "./lib/random.js";
import { bestWeeklyRun, currentEvent, findEvent, holidayBadges, daysUntil, doorPuzzle, eventDaysLeft, recordDoor, recordWeekly, weekDaysLeft, weekStart, weeklyPuzzle, weeklyRun } from "./lib/challenges.js";
import { STREAK_MILESTONES, earnTrophies, levelDone, trophyGoals, trophyName } from "./lib/trophies.js";
import { KEYS, readJson, requestPersistentStorage, writeJson } from "./storage.js";
import { backupSummary, makeBackup, readBackup, restoreBackup } from "./lib/backup.js";
import { getSettings, onSettingsChange, setting, updateSettings } from "./lib/settings.js";
import { audioSettingsChanged, play, setMood, unlockAudio } from "./ui/audio.js";
import { animateMove, fitBoard, playSolve, renderBoard } from "./ui/board.js";
import { buzz, hapticsAvailable } from "./ui/haptics.js";
import { anyOpen, backToHome, closeTop, enterGame, initOverlays, isOpen, openOverlay } from "./ui/overlays.js";
import { initInstall } from "./ui/install.js";
import { initPress } from "./ui/press.js";
import { tileArt, tileColor } from "./ui/previews.js";
import { registerServiceWorker } from "./ui/update.js";

const byId = (id) => document.getElementById(id);
/** One of the app's own icons (drawn in styles.css), which look the same on every phone. */
const icon = (name) => `<i class="ic ic-${name}" aria-hidden="true"></i>`;
const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (n) => NUMBER_WORDS[n] ?? String(n);
const LONG_PRESS_MS = 450;

const app = {
  stats: readJson(KEYS.stats, {}),
  daily: readJson(KEYS.daily, {}),
  weekly: readJson(KEYS.weekly, {}), // the weekly big one solved, by its week's Monday
  archive: readJson(KEYS.archive, {}), // past dailies played later: { [day]: { [puzzleId]: result } }
  events: readJson(KEYS.events, {}), // event doors solved: { [eventId]: { [door]: result } }
  trophies: readJson(KEYS.trophies, {}), // trophies earned, kept for good: { [id]: day earned }
  levels: readJson("levels", {}), // last level chosen per puzzle
  firstSeen: readJson("firstSeen", {}), // the day a puzzle added in an update first appeared here
  introSeen: readJson("introSeen", null), // puzzles whose rules have been shown once
  game: null, // { puzzleId, level, seed, daily, challenge, state, moves, elapsed, hinted, touched, finished }; touched: a move or hint has been used
  flagMode: false,
  hint: null,
  hintNudge: false, // the hint is at its first step: squares outlined, answer kept back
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
  const sixth = () => sixthDailyRotation(day).map((puzzle) => puzzle.id);
  const current = () => dailyRotation(day).map((puzzle) => puzzle.id);
  const eras = [
    { since: app.firstSeen.nonogram, ids: first },
    { since: app.firstSeen.zip, ids: second },
    { since: app.firstSeen.binary, ids: third },
    { since: app.firstSeen.sudoku, ids: fourth },
    { since: app.firstSeen.bridges, ids: fifth },
    { since: app.firstSeen["light-up"], ids: sixth },
    { since: app.firstSeen.tents, ids: current }, // the classics all arrived together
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
const levelSolved = (puzzleId, level) => levelDone(app.stats, puzzleId, level);

/**
 * Saves any trophy whose goal is now met (see src/lib/trophies.js), so it's kept even if the
 * streak that earned it ends. Returns { goals, fresh }: every trophy, and those earned just now.
 */
function updateTrophies() {
  const today = dateKey();
  const goals = trophyGoals(PUZZLES, app.stats, streakInfo(app.daily, today, dailyIds).best);
  let fresh;
  ({ trophies: app.trophies, fresh } = earnTrophies(app.trophies, goals, today));
  if (fresh.length) writeJson(KEYS.trophies, app.trophies);
  return { goals, fresh };
}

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
    nextBtn.innerHTML = `${finished ? "Play next" : "Play"} ${icon("play")}`;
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

  renderChallenges(today, allDone);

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
    const { rank } = masteryRank(cleanSolves(app.stats, puzzle.id));
    const label = `${puzzle.name}${fresh ? ", new" : ""}${rank ? `, ${rank.name} rank` : ""}: ${count} of 3 levels solved; ${levelName(puzzle, level)}${best ? `, ${best}` : ""}`;
    return `<button type="button" class="puzzle-tile" data-puzzle="${puzzle.id}" style="--tile-color: ${tileColor(puzzle.id)}" aria-label="${label}">
      ${fresh ? `<span class="tile-new" aria-hidden="true">NEW</span>` : ""}
      ${rank ? `<span class="tile-rank" aria-hidden="true">${rank.emoji}</span>` : ""}
      <span class="tile-picture" aria-hidden="true">${tileArt(puzzle.id) || puzzle.emoji}</span>
      <span class="puzzle-name">${puzzle.name}</span>
      <span class="tile-stars" aria-hidden="true">${solved.map((s) => `<span class="${s ? "is-on" : ""}">★</span>`).join("")}</span>
    </button>`;
  }).join("");
  byId("star-total").textContent = `${stars} of ${PUZZLES.length * LEVELS.length} ★`;
  byId("star-total").setAttribute("aria-label", `${stars} of ${PUZZLES.length * LEVELS.length} stars`);

  const saved = readJson(KEYS.current, null);
  const continueBtn = byId("continue-btn");
  // A puzzle that was only opened, with nothing done yet, isn't worth a card.
  const puzzle = saved && saved.touched !== false && puzzleById(saved.puzzleId);
  continueBtn.hidden = !puzzle;
  if (puzzle) {
    const label = saved.challenge ? challengeName(saved.challenge) : saved.daily ? `Today's ${puzzle.name}` : `${puzzle.name} · ${levelName(puzzle, saved.level)}`;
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

// ---------- Challenges (the cards beside Today) ----------

let pickCard = true; // on opening Home, turn to the card with the most to do
/** The games an event's doors take turns through: those in the app when the event began. */
const eventGames = (event) => DAILY_PUZZLES.filter((puzzle) => !puzzle.added || puzzle.added <= event.start).map((puzzle) => puzzle.id);

const challengeSaveKey = (challenge) => `challenge_${challenge.kind}`;

/** "Dec 7–13", or "Nov 30 – Dec 6" across a month's end. */
function weekRange(monday) {
  const date = (key) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  };
  const [from, to] = [date(monday), date(addDays(monday, 6))];
  const month = (d) => d.toLocaleDateString(undefined, { month: "short" });
  return month(from) === month(to)
    ? `${month(from)} ${from.getDate()}–${to.getDate()}`
    : `${month(from)} ${from.getDate()} – ${month(to)} ${to.getDate()}`;
}

/** "Dec 13". */
const monthDay = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const eventById = (id) => findEvent(id);

/** The name a challenge goes by on the game screen and the Continue card. */
function challengeName(challenge) {
  if (challenge.kind === "past") return `Daily · ${shortDate(challenge.key)}`;
  if (challenge.kind === "weekly") return `Weekly big one · ${weekRange(challenge.key)}`;
  return `${eventById(challenge.key)?.name ?? "Event"} · Door ${challenge.door}`;
}

// ---------- One game's stats ----------

/** A game's stats: its mastery rank, then each level's solves, best and average, and recent times. */
function showStats(puzzleId) {
  const puzzle = puzzleById(puzzleId);
  const clean = cleanSolves(app.stats, puzzleId);
  const { rank, next } = masteryRank(clean);
  const from = rank?.need ?? 0;
  const progress = next ? (clean - from) / (next.need - from) : 1;
  const ranks = MASTERY.map((r) => `<li class="${clean >= r.need ? "is-earned" : ""}" aria-label="${r.name}: ${r.need} hint-free solves${clean >= r.need ? ", earned" : ""}"><span aria-hidden="true">${r.emoji}</span><small aria-hidden="true">${r.need}</small></li>`).join("");
  const levels = levelsOf(puzzle).map((level) => {
    const entry = app.stats[puzzleId]?.[level];
    const average = averageTime(entry);
    const recent = entry?.recent ?? [];
    const slowest = Math.max(...recent, 1);
    // Each bar carries its time above it, and a caption says what the bars are.
    const bars = recent.length > 1
      ? `<ol class="stats-bars" aria-label="Last ${recent.length} hint-free times, oldest first: ${recent.map(formatTime).join(", ")}">${recent.map((t) => `<li style="--h: ${Math.max(0.08, t / slowest).toFixed(3)}" class="${t === entry.bestTime ? "is-best" : ""}"><span aria-hidden="true">${formatTime(t)}</span></li>`).join("")}</ol>
        <p class="stats-bars-caption" aria-hidden="true">Your last ${recent.length} times without a hint, oldest first</p>`
      : "";
    const cell = (label, value) => `<div><span>${label}</span><strong>${value}</strong></div>`;
    return `<section class="stats-level">
      <h3>${level === "twist" ? "🌀 " : ""}${levelName(puzzle, level)} <small>${puzzle.sizes[level]}</small></h3>
      ${entry?.solved ? `<div class="stats-grid">
        ${cell("Solved", entry.solved)}
        ${cell("No hint", entry.clean ?? (entry.bestTime != null ? "1+" : 0))}
        ${cell("Best", entry.bestTime != null ? formatTime(entry.bestTime) : "–")}
        ${cell("Average", average != null ? formatTime(average) : "–")}
      </div>${bars}` : `<p class="stats-none">Not solved yet.</p>`}
    </section>`;
  }).join("");
  byId("stats-title").innerHTML = `${gameIcon(puzzle, "is-inline")} ${puzzle.name}`;
  byId("stats-body").innerHTML = `
    <div class="stats-rank">
      <p class="stats-rank-title">${rank ? `${rank.emoji} ${rank.name} rank` : "No rank yet"}</p>
      <p class="stats-rank-text">${clean} solved without a hint${next ? ` · ${next.need - clean} more for ${next.emoji} ${next.name}` : " · the top rank!"}</p>
      <div class="stats-meter" role="progressbar" aria-label="Progress to the next rank" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress * 100)}"><span style="width: ${Math.round(progress * 100)}%"></span></div>
      <ol class="stats-ranks">${ranks}</ol>
    </div>
    ${levels}
    <p class="stats-none">Average and recent times count only puzzles solved without a hint.</p>`;
  byId("stats-body").scrollTop = 0;
  openOverlay("stats-overlay");
}

// ---------- Past dailies ----------

const ARCHIVE_DAYS = 28;

/** A past day's daily puzzle, played later: the same puzzle as on the day, kept apart from the streak. */
const pastChallenge = (day) => ({ kind: "past", key: day, seed: day });

/**
 * A past day's set: the latest rotation, the set everyone with this version had that day,
 * unless that day was played here with an older set (see dailyIds), which it then keeps.
 */
function pastIds(day) {
  const latest = dailyRotation(day).map((puzzle) => puzzle.id);
  const played = Object.keys(app.daily[day] || {});
  return played.every((id) => latest.includes(id)) ? latest : dailyIds(day);
}

/** Solved on the day, or later from the past dailies. */
const pastResult = (day, puzzleId) => app.daily[day]?.[puzzleId] || app.archive[day]?.[puzzleId] || null;

function showArchive() {
  const today = dateKey();
  const rows = [];
  for (let i = 1; i <= ARCHIVE_DAYS; i++) {
    const day = addDays(today, -i);
    const ids = pastIds(day);
    const done = ids.filter((id) => pastResult(day, id)).length;
    const games = ids.map((id) => {
      const puzzle = puzzleById(id);
      const result = pastResult(day, id);
      return `<button type="button" class="archive-game${result ? " is-done" : ""}" data-day="${day}" data-puzzle="${id}" aria-label="${puzzle.name}, ${shortDate(day)}${result ? `, solved in ${formatTime(result.time)}` : ""}">
        ${gameIcon(puzzle, "is-daily")}<span class="archive-name">${result ? `✓ ${formatTime(result.time)}` : puzzle.name}</span></button>`;
    }).join("");
    rows.push(`<section class="archive-day${done === ids.length ? " is-complete" : ""}">
      <h3>${i === 1 ? "Yesterday" : shortDate(day)} <span class="archive-count">${done === ids.length ? "✓ All done" : `${done}/${ids.length}`}</span></h3>
      <div class="archive-games">${games}</div></section>`);
  }
  byId("archive-body").innerHTML = rows.join("");
  byId("archive-body").scrollTop = 0;
  openOverlay("archive-overlay");
}

function playPast(day, puzzleId) {
  if (pastResult(day, puzzleId)) {
    toast("Already solved. Pick one without a ✓.");
    return;
  }
  afterClosing(() => startNewFromHome(puzzleId, DAILY_LEVEL, null, pastChallenge(day)));
}

function weeklyChallenge(today) {
  const monday = weekStart(today);
  const { id, level, seed } = weeklyPuzzle(monday);
  return { puzzleId: id, level, challenge: { kind: "weekly", key: monday, seed } };
}

function doorChallenge(event, door) {
  const { id, level, seed } = doorPuzzle(event, door, eventGames(event));
  return { puzzleId: id, level, challenge: { kind: "event", key: event.id, door, seed } };
}

/** The door to play next: today's if it's still shut, otherwise the first one missed, or 0. */
function nextDoor(event, today) {
  const solved = app.events[event.id] || {};
  if (!solved[today]) return today;
  for (let n = 1; n < today; n++) if (!solved[n]) return n;
  return 0;
}

/** The saved, unfinished copy of a challenge (if it's still the current one). */
function savedChallenge(challenge) {
  const own = readJson(challengeSaveKey(challenge), null);
  return own && own.seed === challenge.seed ? own : null;
}

function renderChallenges(today, todayDone) {
  const cards = [{ card: "today", emoji: "🔥", name: "Today", todo: !todayDone }];

  // A seasonal event, while it runs and for a few days before.
  const showing = currentEvent(today);
  const eventCard = byId("event-card");
  eventCard.hidden = !showing;
  if (showing) {
    const { event, door, phase } = showing;
    const solved = app.events[event.id] || {};
    const count = Object.keys(solved).length;
    const next = phase === "on" ? nextDoor(event, door) : 0;
    const left = phase === "on" ? eventDaysLeft(event, today) : 0;
    const until = daysUntil(today, event.start);
    const range = `${monthDay(event.start)} – ${monthDay(addDays(event.start, event.days - 1))}`;
    const tag = phase === "soon"
      ? `<span class="cc-tag is-hot">${until === 1 ? "Starts tomorrow" : `Starts in ${until} days`}</span>`
      : count === event.days ? `<span class="cc-tag">${event.badge} Done</span>`
        : `<span class="cc-tag is-hot">${left === 1 ? "Last day" : `${left} days left`}</span>`;
    const doors = Array.from({ length: event.days }, (_, i) => {
      const n = i + 1;
      const done = Boolean(solved[n]);
      const open = phase === "on" && n <= door;
      const state = done ? "is-done" : n === door && phase === "on" ? "is-today" : open ? "is-open" : "is-shut";
      const words = done ? "solved" : n === door && phase === "on" ? "today's door" : open ? "missed, still open" : "not open yet";
      return `<button type="button" class="door ${state}" data-door="${n}" aria-label="Door ${n}, ${words}"${open ? "" : " disabled"}>${done ? event.doorArt?.[i] ?? "★" : n}</button>`;
    }).join("");
    const nextPuzzle = next ? puzzleById(doorChallenge(event, next).puzzleId) : null;
    eventCard.style.setProperty("--cols", String(event.days <= 8 ? event.days : event.days <= 12 ? Math.ceil(event.days / 2) : 8));
    eventCard.className = `cc cc-event challenge-card is-themed is-${event.theme}`;
    eventCard.style.setProperty("--ev-a", event.colors[0]);
    eventCard.style.setProperty("--ev-b", event.colors[1]);
    eventCard.style.setProperty("--ev-rim", event.rim);
    eventCard.style.setProperty("--ev-tag", event.tag);
    eventCard.innerHTML = `<span class="cc-snow" aria-hidden="true">${event.deco}</span>
      <div class="cc-head"><h2 id="event-title">${event.emoji} ${event.name}</h2>${tag}</div>
      <div class="doors" role="group" aria-label="Doors">${doors}</div>
      <div class="cc-row">
        <div class="cc-main">
          ${phase === "soon"
            ? `<p class="cc-name">A door a day</p><p class="cc-sub">${range} · a new puzzle each day</p>`
            : nextPuzzle
              ? `<p class="cc-name">Door ${next}: ${gameIcon(nextPuzzle, "is-inline")} ${nextPuzzle.name}</p><p class="cc-sub">${count} of ${event.days} · ${event.badge} badge for all ${event.days}</p>`
              : count === event.days
                ? `<p class="cc-name">All ${event.days} done ${event.badge}</p><p class="cc-sub">You earned the ${event.badge} badge.</p>`
                : `<p class="cc-name">Door ${door} solved ✓</p><p class="cc-sub">${count} of ${event.days} · next door tomorrow</p>`}
        </div>
        ${nextPuzzle ? `<button type="button" class="daily-next" id="event-play" data-door="${next}" aria-label="Open door ${next}, ${nextPuzzle.name}">Open</button>` : ""}
      </div>`;
    cards.push({ card: "event", emoji: event.emoji, name: event.short, todo: Boolean(nextPuzzle) });
  }

  // The weekly big one.
  const week = weeklyChallenge(today);
  const monday = week.challenge.key;
  const puzzle = puzzleById(week.puzzleId);
  const result = app.weekly[monday];
  const saved = !result && savedChallenge(week.challenge);
  const daysLeft = weekDaysLeft(today);
  const run = weeklyRun(app.weekly, today);
  const medals = Array.from({ length: 6 }, (_, i) => {
    const key = addDays(monday, (i - 5) * 7);
    const won = Boolean(app.weekly[key]);
    const now = i === 5 && !won;
    return `<li class="${won ? "is-won" : now ? "is-now" : ""}" aria-label="Week of ${weekRange(key)}: ${won ? "solved" : now ? "this week" : "not solved"}">${won ? "🏅" : ""}</li>`;
  }).join("");
  byId("weekly-card").innerHTML = `
    <div class="cc-head"><h2 id="weekly-title">⛰️ This week's big one</h2>${result ? "" : `<span class="cc-tag">${daysLeft === 1 ? "Last day" : `${daysLeft} days left`}</span>`}</div>
    <div class="cc-row">
      <span class="game-icon cc-art${result ? "" : " is-mystery"}" aria-hidden="true" style="--tile-color: ${tileColor(puzzle.id)}">${tileArt(puzzle.id) || puzzle.emoji}${result ? "" : `<span class="cc-q">?</span>`}</span>
      <div class="cc-main">
        <p class="cc-name">${puzzle.name}</p>
        <p class="cc-sub">${LEVEL_NAMES[week.level]} · ${puzzle.sizes[week.level]} · ${weekRange(monday)}</p>
        <p class="cc-sub">${saved ? `${formatTime(saved.elapsed)} so far, saved as you go` : "Saved as you go"}</p>
        ${result
          ? `<p class="cc-done">✓ Solved in ${formatTime(result.time)}</p>`
          : `<button type="button" class="daily-next" id="weekly-play" aria-label="${saved ? "Keep going with" : "Play"} this week's ${puzzle.name}">${saved ? "Keep going" : "Play"} ${icon("play")}</button>`}
      </div>
    </div>
    <div class="cc-foot"><ol class="medals" aria-label="Last six weeks">${medals}</ol><span>${run ? `🏅 ${run} week${run > 1 ? "s" : ""} in a row` : result ? "" : "Solve it for a 🏅"}</span></div>`;
  cards.push({ card: "weekly", emoji: "⛰️", name: "Weekly", todo: !result });

  // Dots under the row: one per card; the current card's is named.
  byId("challenges").classList.toggle("is-single", cards.length === 1);
  const current = currentCard();
  byId("challenge-dots").innerHTML = cards.map(({ card, emoji, name, todo }) =>
    `<button type="button" class="challenge-dot" data-goto="${card}" aria-label="${name}${todo && card !== "today" ? ", something to play" : ""}" aria-current="${card === current}"><span aria-hidden="true">${emoji}</span><span class="dot-name" aria-hidden="true">${name}</span>${todo && card !== "today" ? `<span class="dot-pip" aria-hidden="true"></span>` : ""}</button>`).join("");

  if (pickCard) {
    pickCard = false;
    // Today until the daily set is done; then the first card with something left to play.
    const target = todayDone ? cards.find((c) => c.todo)?.card ?? "today" : "today";
    requestAnimationFrame(() => showCard(target, { instant: true }));
  }
}

/** The card most in view in the row. */
function currentCard() {
  const track = byId("challenge-track");
  const middle = track.scrollLeft + track.clientWidth / 2;
  let best = "today";
  let bestGap = Infinity;
  for (const card of track.querySelectorAll(".challenge-card:not([hidden])")) {
    const gap = Math.abs(card.offsetLeft - track.offsetLeft + card.offsetWidth / 2 - middle);
    if (gap < bestGap) [best, bestGap] = [card.dataset.card, gap];
  }
  return best;
}

function showCard(name, { instant = false } = {}) {
  const track = byId("challenge-track");
  const card = track.querySelector(`[data-card="${name}"]`);
  if (!card || card.hidden) return;
  const left = card.offsetLeft - track.offsetLeft - (track.clientWidth - card.offsetWidth) / 2;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  track.scrollTo({ left: Math.max(0, left), behavior: instant || reduce ? "instant" : "smooth" });
  markDots();
}

function markDots() {
  const current = currentCard();
  for (const dot of byId("challenge-dots").children) dot.setAttribute("aria-current", String(dot.dataset.goto === current));
  // The cards beside the one showing peek in as colour only, so their cut-off words don't look
  // like a layout glitch.
  for (const card of byId("challenge-track").querySelectorAll(".challenge-card")) card.classList.toggle("is-peek", card.dataset.card !== current);
}

/** The words and buttons of a solved challenge's result pop-up. */
function challengeResult(challenge, bestNote, winText = "") {
  const lead = winText ? `${winText} ` : "";
  const home = ["Home", () => backToHome()];
  if (challenge.kind === "past") {
    const day = challenge.key;
    const left = pastIds(day).filter((id) => !pastResult(day, id));
    if (!left.length) return { text: `${lead}${bestNote ? `${bestNote} ` : ""}That's every daily from ${shortDate(day)}.`, primary: home };
    return {
      text: `${lead}${bestNote ? `${bestNote} ` : ""}${left.length} more from ${shortDate(day)}.`,
      primary: ["Next puzzle", () => startGame(left[0], DAILY_LEVEL, { challenge: pastChallenge(day) })],
      secondary: home,
    };
  }
  if (challenge.kind === "weekly") {
    const run = weeklyRun(app.weekly, dateKey());
    return {
      text: `${bestNote ? `${bestNote} ` : ""}🏅 ${run > 1 ? `${run} weeks in a row!` : "This week's medal is yours."} A new big one comes on Monday.`,
      primary: home,
    };
  }
  const event = eventById(challenge.key);
  const showing = currentEvent(dateKey());
  const count = Object.keys(app.events[event.id] || {}).length;
  const next = showing?.event.id === event.id && showing.phase === "on" ? nextDoor(event, showing.door) : 0;
  if (count === event.days) return { text: `${lead}${event.badge} All ${event.days} doors done! The ${event.badge} badge is yours.`, primary: home };
  if (next) {
    const { puzzleId, level, challenge: c } = doorChallenge(event, next);
    return { text: `${lead}${count} of ${event.days} doors done. Door ${next} is still open.`, primary: ["Next door", () => startGame(puzzleId, level, { challenge: c })], secondary: home };
  }
  return { text: `${lead}${count} of ${event.days} doors done. The next door opens tomorrow.`, primary: home };
}

/** The app's address, without index.html. */
const appUrl = () => new URL(".", location.href).href;

/**
 * Opens the phone's share sheet with the text, or copies it when there's no share sheet (or it
 * won't open). Nothing is sent anywhere else: the player picks where it goes.
 */
async function shareText(lines, { title, invite = "Play free:" } = {}) {
  const text = [...lines, "", `${invite} ${appUrl()}`].join("\n");
  if (navigator.share) {
    try {
      await navigator.share(title ? { title, text } : { text });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return; // the player closed the share sheet
      // Otherwise (no share target, or the tap was too long ago) copy it instead.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied — paste it to share.");
  } catch {
    toast(`Share this link: ${appUrl()}`);
  }
}

/** "Share the app" on Home and in Settings. */
function shareApp() {
  return shareText(
    ["🧩 Logic Puzzles: 16 free puzzle games, from Sudoku and Queens to Nonogram and Bridges, with a new daily set every day.", "Works offline, no ads, no sign-up."],
    { title: "Logic Puzzles", invite: "Try it:" },
  );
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
  byId("level-choices").innerHTML = levelsOf(puzzle).map((level) => {
    const best = bestText(levelPuzzle, level, { long: true });
    const twist = level === "twist";
    return `<button type="button" class="level-choice${twist ? " is-twist" : ""}" data-level="${level}" aria-pressed="${level === chosen}">
      <span class="level-name">${twist ? `<span class="twist-mark" aria-hidden="true">🌀</span> ` : ""}${levelName(puzzle, level)}</span>
      <span class="level-size">${puzzle.sizes[level]}</span>
      <span class="level-best">${best || "Not played yet"}</span>
    </button>`;
  }).join("");
  byId("level-play").dataset.play = levelPuzzle;
  byId("level-play").textContent = `Play ${LEVEL_NAMES[chosen] ?? LEVEL_NAMES.easy}`;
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
let lastResult = null; // the finished puzzle's result pop-up, so "Result" can bring it back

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
  const { puzzleId, level, seed, daily, challenge, state, moves, hinted, touched } = app.game;
  if (app.game.finished) {
    writeJson(KEYS.current, null);
    if (challenge) writeJson(challengeSaveKey(challenge), null);
    return;
  }
  const saved = { puzzleId, level, seed, daily, challenge, state, moves, hinted, touched, elapsed: elapsed() };
  writeJson(KEYS.current, saved);
  // A challenge keeps its own copy too, so playing something else doesn't lose it.
  if (challenge) writeJson(challengeSaveKey(challenge), saved);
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
  renderBoard(byId("board"), game.puzzleId, game.state, { hint: app.hint, nudge: app.hintNudge, finished: game.finished, regionLetters: setting("regionLetters") });
  byId("hint-label").textContent = app.hintNudge ? "Show" : "Hint";
  fitBoard(byId("board-area"), byId("board"), game.puzzleId, game.state);
  updateStatus();
}

function showGame() {
  const { game } = app;
  const puzzle = puzzleById(game.puzzleId);
  byId("home").hidden = true;
  byId("game").hidden = false;
  // The game's Home tile colour follows it onto its screen: the background glow, the board's
  // tray, the chips and the New button all take it.
  document.documentElement.style.setProperty("--game", tileColor(puzzle.id));
  matchTopBar();
  byId("game-name").innerHTML = `${gameIcon(puzzle, "is-inline")} ${puzzle.name}`;
  const level = byId("game-level");
  level.textContent = game.challenge ? challengeName(game.challenge)
    : game.daily ? `Daily · ${shortDate(game.daily)}`
    : game.level === "twist" ? "🌀 Twist: " : `${LEVEL_NAMES[game.level]} · ${puzzle.sizes[game.level]}`;
  // A twist's name stays in one piece, so in a narrow header it moves down a line whole
  // ("🌀 Twist:" over "Right spots only") instead of being cut off.
  if (game.level === "twist" && !game.challenge && !game.daily) {
    const name = document.createElement("span");
    name.className = "twist-name";
    name.textContent = puzzle.twist?.name ?? "";
    level.append(name);
  }
  level.classList.toggle("is-daily", Boolean(game.daily || game.challenge));
  level.classList.toggle("is-twist", game.level === "twist" && !game.daily && !game.challenge);
  byId("flag-btn").hidden = game.puzzleId !== "minesweeper";
  setFlagMode(false);
  byId("hint-btn").dataset.off = String(puzzle.hasHint ? !puzzle.hasHint(game.state) : false);
  byId("undo-btn").hidden = !puzzle.undo;
  byId("new-btn").hidden = Boolean(game.daily || game.challenge); // these puzzles are fixed
  app.hint = null;
  app.hintNudge = false;
  hideHintToast();
  window.scrollTo(0, 0);
  drawBoard();
  setMood(game.puzzleId);
  startClock();
}

/** The first time a puzzle is opened, shows its rules; the clock waits until they're closed. */
function showIntroOnce() {
  const { puzzleId, level } = app.game;
  // A twist has its own first time ("sudoku:twist"), with its new rule at the top.
  const twist = level === "twist";
  const key = twist ? `${puzzleId}:twist` : puzzleId;
  if (app.introSeen?.[key]) return;
  app.introSeen = { ...app.introSeen, [key]: true };
  writeJson("introSeen", app.introSeen);
  stopClock();
  // New to a game and starting above Easy (the daily set is always Medium): offer an Easy one
  // first. The puzzle being left isn't lost; a daily or challenge waits on Home.
  const offerEasy = !twist && level !== "easy" && !app.stats[puzzleId];
  showHelp(puzzleId, { onClose: () => startClock(), twist, offerEasy });
}

/** From a new game's rules: swap to an Easy puzzle of the same game. */
function tryEasyFirst() {
  const { game } = app;
  const fixed = game.daily || game.challenge;
  if (fixed) saveGame(); // the challenge keeps its own copy
  afterClosing(() => {
    startGame(game.puzzleId, "easy");
    toast(fixed ? "Here's an Easy one to start. The other puzzle is still on Home." : "Here's an Easy one to start.");
  });
}

/**
 * Starts a puzzle. `daily` is today's date key for the daily puzzle; `challenge` is
 * { kind, key, door?, seed } for a challenge from the carousel.
 */
function startGame(puzzleId, level, { daily = null, challenge = null, resume = null } = {}) {
  const puzzle = puzzleById(puzzleId);
  lastResult = null;
  if (resume) {
    app.game = { ...resume, touched: resume.touched !== false, finished: false };
  } else {
    const seed = challenge?.seed || daily || newSeed();
    app.game = { puzzleId, level, seed, daily, challenge, state: puzzle.create(level, seed), moves: 0, elapsed: 0, hinted: false, touched: false, finished: false };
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
  matchTopBar();
  pickCard = true;
  renderHome();
}

function setFlagMode(on) {
  app.flagMode = on;
  const button = byId("flag-btn");
  button.innerHTML = on ? `${icon("flag")}Flag` : `${icon("dig")}Dig`;
  button.setAttribute("aria-pressed", String(on));
  button.classList.toggle("is-flagging", on);
}

function afterMove(moved) {
  const { game } = app;
  const puzzle = puzzleById(game.puzzleId);
  game.moves += moved;
  game.touched = true;
  app.hint = null;
  app.hintNudge = false;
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
  app.hintNudge = false;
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
  game.touched = true;
  // Two steps (unless turned off in Settings): first the squares to look at, with the reason
  // left for the player to find; tapping again shows the answer and why.
  const nudge = Boolean(puzzle.hintNudge && setting("twoStepHints") && app.hint === null);
  app.hint = index;
  app.hintNudge = nudge;
  drawBoard();
  saveGame();
  play("hint");
  if (nudge) {
    toast("There's a step you can work out in the outlined squares. Stuck? Tap Show.", {
      untilMove: true,
      hint: true,
      avoid: [...document.querySelectorAll("#board .is-hint")],
      top: Boolean(puzzle.look.keys),
    });
    return;
  }
  if (puzzle.hintInBoard?.(game.state)) return; // the board shows the words itself
  // The hint stays up until the next move, so there's time to read it.
  toast(puzzle.hintText?.(game.state, index, { regionLetters: setting("regionLetters") }) ?? "Try tapping the glowing square.", {
    untilMove: true,
    hint: true,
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
      primary: undo ? ["Undo", () => undoMove()] : ["Try again", () => restartGame()],
      secondary: undo
        ? ["Start over", () => restartGame()]
        : game.daily || game.challenge ? ["Home", () => backToHome()] : ["New puzzle", () => startGame(game.puzzleId, game.level)],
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
  if (game.challenge?.kind === "weekly") {
    app.weekly = recordWeekly(app.weekly, game.challenge.key, result);
    writeJson(KEYS.weekly, app.weekly);
  }
  if (game.challenge?.kind === "past") {
    const day = game.challenge.key;
    app.archive = { ...app.archive, [day]: { ...app.archive[day], [game.puzzleId]: result } };
    writeJson(KEYS.archive, app.archive);
  }
  if (game.challenge?.kind === "event") {
    app.events = recordDoor(app.events, game.challenge.key, game.challenge.door, result);
    writeJson(KEYS.events, app.events);
  }
  ({ stats: app.stats, newBest } = recordSolve(app.stats, game.puzzleId, game.level, result));
  writeJson(KEYS.stats, app.stats);
  if (puzzle.scored) {
    // A one-peg finish is the best possible score.
    ({ stats: app.stats } = recordScore(app.stats, game.puzzleId, game.level, 1));
    writeJson(KEYS.stats, app.stats);
  }
  requestPersistentStorage(); // progress now worth keeping: ask the browser not to clear it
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
  let primary = null;
  let secondary = ["Home", () => backToHome()];
  // Once the whole daily set is done, Home is the only way on: it shows the day's Share button.
  if (game.daily && !remaining.length) [primary, secondary] = [secondary, null];
  if (game.challenge) ({ text, primary, secondary } = challengeResult(game.challenge, bestNote, puzzle.winText?.(game.state)));
  const { fresh } = updateTrophies();
  if (fresh.length) text = `${text ? `${text} ` : ""}🏆 New trophy: ${fresh.map(trophyName).join(", ")}!`;
  showResult({
    emoji: "🎉",
    art: puzzle.resultArt?.(game.state) ?? null,
    title: `${puzzle.name} solved!`,
    text,
    stats,
    primary: primary || (game.daily
      ? ["Next puzzle", () => startGame(remaining[0].id, DAILY_LEVEL, { daily: today })]
      : ["New puzzle", () => startGame(game.puzzleId, game.level)]),
    secondary,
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
  app.hintNudge = false;
  hideHintToast();
  drawBoard();
  startClock();
  saveGame();
}

// ---------- Pop-ups ----------

// A pause before the result pop-up, so the finished board can be seen first. A win gets a
// longer one, time to take in the solved board and the confetti.
const RESULT_DELAY = { won: 2600, lost: 800 };

function showResult({ emoji, title, text, stats, primary, secondary = null, art = null, delay = RESULT_DELAY.won }) {
  // A picture of the finished board (Nonogram) takes the place of the emoji.
  if (art) byId("result-emoji").innerHTML = art;
  else byId("result-emoji").textContent = emoji;
  byId("result-title").textContent = title;
  byId("result-text").textContent = text;
  byId("result-text").hidden = !text;
  byId("result-stats").innerHTML = stats.map(([label, value]) => `<div class="result-stat"><span>${label}</span><strong>${value}</strong></div>`).join("");
  byId("result-primary").textContent = primary[0];
  byId("result-secondary").textContent = secondary?.[0] ?? "";
  byId("result-secondary").hidden = !secondary;
  const result = { primary: primary[1], secondary: secondary?.[1] };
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
function askConfirm({ title, text, ok, cancel = "Keep playing" }) {
  byId("confirm-title").textContent = title;
  byId("confirm-cancel").textContent = cancel;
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
function showHelp(puzzleId, { onClose = null, twist = false, offerEasy = false } = {}) {
  const puzzle = puzzleById(puzzleId);
  byId("help-actions").hidden = !offerEasy;
  const fromGuide = isOpen("guide-overlay");
  byId("help-title").textContent = `How to play ${puzzle.name}`;
  byId("help-back").hidden = !fromGuide;
  // A game with a twist explains it in its own box: first when a twist is starting, last otherwise.
  const twistBox = puzzle.twist ? `
    <section class="help-section help-twist">
      <h3><span aria-hidden="true">🌀</span> Twist: ${puzzle.twist.name}</h3>
      <p>${puzzle.twist.rule}</p>
    </section>` : "";
  byId("help-body").innerHTML = `
    <p class="help-lead">${gameIcon(puzzle, "is-medium")}<span>${puzzle.tagline}.</span></p>
    ${twist ? twistBox : ""}
    <section class="help-section">
      <ul>${puzzle.rules.map((rule) => `<li>${rule}</li>`).join("")}</ul>
    </section>
    ${twist ? "" : twistBox}`;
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
        <li>A puzzle solved with a hint doesn't set a best time.</li>
        <li>⛰️ Swipe the Today card for more challenges: a big Hard puzzle each week (solve it for a 🏅) and events with a door a day. These never affect your streak.</li>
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

/** The trophy shelf: best runs, every weekly medal, a badge per holiday, and badges for milestones, twists and no-hint Hard solves, kept for good. */
function showTrophies() {
  const today = dateKey();
  const { streak, best } = streakInfo(app.daily, today, dailyIds);
  const medals = Object.keys(app.weekly).length;
  const run = weeklyRun(app.weekly, today);
  const bestRun = bestWeeklyRun(app.weekly);
  const stars = PUZZLES.reduce((sum, puzzle) => sum + LEVELS.filter((level) => levelSolved(puzzle.id, level)).length, 0);
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const stat = (emoji, value, label, note) => `<div class="trophy-stat"><span class="trophy-emoji" aria-hidden="true">${emoji}</span><strong>${value}</strong><span>${label}</span>${note ? `<small>${note}</small>` : ""}</div>`;

  // The last twelve weeks of the big one, oldest first.
  const monday = weekStart(today);
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const key = addDays(monday, (i - 11) * 7);
    const won = Boolean(app.weekly[key]);
    return `<li class="${won ? "is-won" : key === monday ? "is-now" : ""}" aria-label="Week of ${weekRange(key)}: ${won ? "solved" : "not solved"}">${won ? "🏅" : ""}</li>`;
  }).join("");

  const showing = currentEvent(today);
  const badges = holidayBadges(app.events).map(({ theme, holiday, years }) => {
    const live = showing?.event.theme === theme ? showing : null;
    const done = live ? Object.keys(app.events[live.event.id] || {}).length : 0;
    const note = years.length ? years.join(", ")
      : live?.phase === "on" ? `On now · ${done} of ${live.event.days}`
        : live ? "Starts soon" : "Not yet";
    const label = `${holiday.name}: ${years.length ? `badge earned ${plural(years.length, "time")}` : note}`;
    return `<li class="trophy-badge${years.length ? " is-earned" : ""}" style="--ev-a: ${holiday.colors[0]}; --ev-b: ${holiday.colors[1]}" aria-label="${label}">
      <span class="trophy-badge-emoji" aria-hidden="true">${holiday.badge}${years.length > 1 ? `<b>×${years.length}</b>` : ""}</span>
      <strong aria-hidden="true">${holiday.short}</strong>
      <small aria-hidden="true">${note}</small>
    </li>`;
  }).join("");

  // Badges earned by playing: kept once earned (app.trophies), greyed out until then.
  const { goals } = updateTrophies();
  const earned = (goal) => Boolean(app.trophies[goal.id]);
  const badge = (goal, { icon, title, note, colors, extra = "" }) => {
    const won = earned(goal);
    return `<li class="trophy-badge${won ? " is-earned" : ""}" style="--ev-a: ${colors[0]}; --ev-b: ${colors[1]}" aria-label="${title}: ${won ? `earned${note ? `, ${note}` : ""}` : note}">
      <span class="trophy-badge-emoji${icon.startsWith("<") ? " is-game" : ""}" aria-hidden="true">${icon}${extra}</span>
      <strong aria-hidden="true">${title}</strong>
      <small aria-hidden="true">${note}</small>
    </li>`;
  };
  const gameColors = (puzzle) => [tileColor(puzzle.id), `color-mix(in srgb, ${tileColor(puzzle.id)}, #000 35%)`];
  const STREAK_ICONS = { 7: "🔥", 30: "☄️", 100: "💯" };
  const milestones = goals.filter((goal) => goal.group === "streak" || goal.group === "all").map((goal) => goal.group === "streak"
    ? badge(goal, { icon: STREAK_ICONS[goal.days] || "🔥", title: `${goal.days} days`, note: earned(goal) ? "In a row" : `${goal.progress} of ${goal.days}`, colors: ["#ff7043", "#c62828"] })
    : badge(goal, { icon: "🎯", title: "All-rounder", note: earned(goal) ? `All ${goal.of} games` : `${goal.progress} of ${goal.of} games`, colors: ["#7e57c2", "#3949ab"] })).join("");
  const twists = goals.filter((goal) => goal.group === "twist").map((goal) =>
    badge(goal, { icon: gameIcon(goal.puzzle, "is-medium"), title: goal.puzzle.name, note: goal.puzzle.twist.name, colors: gameColors(goal.puzzle), extra: "<b>🌀</b>" })).join("");
  const hard = goals.filter((goal) => goal.group === "hard").map((goal) =>
    badge(goal, { icon: gameIcon(goal.puzzle, "is-medium"), title: goal.puzzle.name, note: goal.bestTime != null ? formatTime(goal.bestTime) : earned(goal) ? "Done" : "Not yet", colors: gameColors(goal.puzzle) })).join("");
  let mastered = 0;
  const mastery = PUZZLES.map((puzzle) => {
    const clean = cleanSolves(app.stats, puzzle.id);
    const { rank, next } = masteryRank(clean);
    if (rank) mastered++;
    const note = next ? `${clean} of ${next.need}` : "Top rank";
    return `<li class="trophy-badge is-tappable${rank ? " is-earned" : ""}" style="--ev-a: ${gameColors(puzzle)[0]}; --ev-b: ${gameColors(puzzle)[1]}">
      <button type="button" class="trophy-stats-btn" data-stats="${puzzle.id}" aria-label="${puzzle.name}: ${rank ? `${rank.name} rank` : "no rank yet"}, ${clean} hint-free solves. Show stats">
        <span class="trophy-badge-emoji is-game" aria-hidden="true">${gameIcon(puzzle, "is-medium")}${rank ? `<b>${rank.emoji}</b>` : ""}</span>
        <strong aria-hidden="true">${puzzle.name}</strong>
        <small aria-hidden="true">${note}</small>
      </button>
    </li>`;
  }).join("");
  const count = (group) => { const list = goals.filter((goal) => group.includes(goal.group)); return `${list.filter(earned).length}/${list.length}`; };

  byId("trophy-body").innerHTML = `
    <div class="trophy-stats">
      ${stat("🔥", plural(best, "day"), "best daily streak", streak ? `${streak} now` : "")}
      ${stat("🏅", medals, `weekly medal${medals === 1 ? "" : "s"}`, bestRun ? `best run ${plural(bestRun, "week")}${run ? ` · ${run} now` : ""}` : "")}
      ${stat("⭐", `${stars}/${PUZZLES.length * LEVELS.length}`, "stars", "")}
    </div>
    <h3 class="trophy-heading">⛰️ Weekly big one</h3>
    <ol class="medals trophy-weeks" aria-label="The last twelve weeks">${weeks}</ol>
    <h3 class="trophy-heading">Milestones <span class="trophy-count">${count(["streak", "all"])}</span></h3>
    <p class="trophy-tip">Daily streaks of ${STREAK_MILESTONES.join(", ").replace(/, (\d+)$/, " and $1")} days (kept even if a streak ends), and a solve in every game.</p>
    <ul class="trophy-badges trophy-milestones">${milestones}</ul>
    <h3 class="trophy-heading">Holiday badges</h3>
    <p class="trophy-tip">Solve every door of a holiday event to earn its badge.</p>
    <ul class="trophy-badges trophy-holidays">${badges}</ul>
    <h3 class="trophy-heading">🌀 Twists <span class="trophy-count">${count(["twist"])}</span></h3>
    <p class="trophy-tip">Solve a game's Twist level, under Hard.</p>
    <ul class="trophy-badges trophy-twists">${twists}</ul>
    <h3 class="trophy-heading">🎖️ Mastery <span class="trophy-count">${mastered}/${PUZZLES.length}</span></h3>
    <p class="trophy-tip">Solve a game without hints ${MASTERY.map((r) => `${r.need} times for ${r.emoji}`).join(", ").replace(/, ([^,]+)$/, " and $1")}. Tap one for its stats.</p>
    <ul class="trophy-badges trophy-mastery">${mastery}</ul>
    <h3 class="trophy-heading">💪 Hard, no hints <span class="trophy-count">${count(["hard"])}</span></h3>
    <p class="trophy-tip">Solve a Hard puzzle without a hint. Shows your best time.</p>
    <ul class="trophy-badges trophy-hard">${hard}</ul>`;
  openOverlay("trophy-overlay");
}

const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// Setting switches: element id → setting name.
const SWITCHES = {
  "set-sound": "sound",
  "set-music": "music",
  "set-vibration": "vibration",
  "set-relaxed": "relaxed",
  "set-two-step": "twoStepHints",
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
  matchTopBar();
}

/** Colours the phone's top bar like the top of the screen: the page, or the game's tint over it. */
function matchTopBar() {
  const probe = document.createElement("i");
  probe.className = "top-bar-probe";
  document.body.append(probe);
  // Drawn on a canvas, so a mixed colour comes back as plain red, green and blue.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const pen = canvas.getContext("2d");
  pen.fillStyle = getComputedStyle(probe).backgroundColor;
  probe.remove();
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
  document.querySelector('meta[name="theme-color"]').content = `rgb(${r}, ${g}, ${b})`;
}

// ---------- Back up and restore ----------

function showBackup() {
  byId("backup-status").textContent = "";
  byId("backup-restore-status").textContent = "";
  byId("backup-input").value = "";
  byId("backup-share").hidden = !navigator.share;
  openOverlay("backup-overlay", { focus: "#backup-copy" });
}

function backupStatus(id, message, error = false) {
  const el = byId(id);
  el.textContent = message;
  el.classList.toggle("is-error", error);
}

async function copyBackup() {
  saveGame(); // the puzzle in progress goes in the backup too
  const code = makeBackup(localStorage, dateKey());
  try {
    await navigator.clipboard.writeText(code);
    backupStatus("backup-status", "Copied. Paste it somewhere safe.");
  } catch {
    // No clipboard here: put the code in the box so it can be selected and copied by hand.
    byId("backup-input").value = code;
    byId("backup-input").select();
    backupStatus("backup-status", "Copy the code from the box below.");
  }
}

async function shareBackup() {
  saveGame();
  try {
    await navigator.share({ title: "Logic Puzzles backup", text: makeBackup(localStorage, dateKey()) });
  } catch {
    // Closed the share sheet: nothing to do.
  }
}

async function restoreFromCode() {
  const backup = readBackup(byId("backup-input").value);
  if (!backup) {
    backupStatus("backup-restore-status", "That isn't a Logic Puzzles backup code. Check it was pasted in full.", true);
    return;
  }
  const { solved, trophies, medals } = backupSummary(backup);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const parts = [`${count(solved, "puzzle", "puzzles")} solved`, count(trophies, "trophy", "trophies"), count(medals, "weekly medal", "weekly medals")];
  const ok = await askConfirm({
    title: "Restore this backup?",
    text: `${backup.day ? `Made ${backup.day}: ` : "It has "}${parts.join(", ")}. The progress on this device will be replaced.`,
    ok: "Restore",
    cancel: "Cancel",
  });
  if (!ok) return;
  app.game = null; // don't save the current puzzle over the restored one on the way out
  restoreBackup(localStorage, backup);
  location.reload();
}

// ---------- Small helpers ----------

let toastHandle = null;
let toastUntilMove = false;

/** Shows a short message. With `untilMove`, it stays until the next move instead of fading. */
function toast(message, { untilMove = false, avoid = [], top = false, hint = false } = {}) {
  const el = byId("toast");
  el.textContent = message;
  el.classList.toggle("is-lasting", untilMove); // stays under any pop-up opened over it
  // Held sideways the message sits beside the board (see styles.css), so it never needs to move.
  const sideways = matchMedia("(orientation: landscape) and (min-aspect-ratio: 5/4)").matches;
  // `top`: the board has its own buttons underneath (Sudoku's number keys), so the message always goes up.
  // A hint always goes in the same place, just under the timer and counter, so players learn
  // where to look; it drops to the bottom only when it would cover the squares it points at.
  // Other messages sit at the bottom.
  // At the top (or beside the board, held sideways) it sits just under the timer and counter,
  // so they stay readable.
  const underStatus = `${document.querySelector("#game .game-status").getBoundingClientRect().bottom + 6}px`;
  const beside = sideways && !byId("game").hidden;
  let atTop = !sideways && (top || hint);
  el.classList.toggle("at-top", atTop);
  el.style.top = atTop || beside ? underStatus : "";
  if (atTop && !top && avoid.length) {
    const box = el.getBoundingClientRect();
    const bottom = box.bottom + 20; // it's measured while still slid up, before it shows
    const covers = avoid.some((cell) => {
      const r = cell.getBoundingClientRect();
      return r.bottom > box.top && r.top < bottom && r.right > box.left && r.left < box.right;
    });
    if (covers) {
      atTop = false;
      el.classList.remove("at-top");
      el.style.top = "";
    }
  }
  // Beside the board the message has only the gap between the timer and the buttons. A long one
  // (or one drawn before the font has loaded, which runs wider) gets smaller text rather than
  // spilling over the buttons.
  el.style.fontSize = el.style.lineHeight = "";
  if (beside) {
    const box = el.getBoundingClientRect();
    const buttons = [...document.querySelectorAll("#game .control:not([hidden])")].map((b) => b.getBoundingClientRect())
      .filter((b) => b.right > box.left && b.left < box.right).map((b) => b.top);
    const room = Math.min(innerHeight, ...buttons) - 6 - parseFloat(underStatus);
    // Never below 10 px; past that, the lines close up a little instead.
    for (let size = parseFloat(getComputedStyle(el).fontSize) - 0.5; el.offsetHeight > room && size >= 10; size -= 0.5) el.style.fontSize = `${size}px`;
    if (el.offsetHeight > room) el.style.lineHeight = "1.12";
  }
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

/** A solve: a ripple across the board, then confetti in the game's own colours. */
function celebrate() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  playSolve(byId("board"));
  if (typeof window.confetti !== "function") return;
  const color = tileColor(app.game.puzzleId);
  window.confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors: [color, darken(color), "#ffca28", "#ffffff"] });
}

/** A hex colour about a third darker (confetti takes hex colours only). */
function darken(hex) {
  const n = parseInt(hex.slice(1), 16);
  const part = (shift) => Math.round(((n >> shift) & 255) * 0.65).toString(16).padStart(2, "0");
  return `#${part(16)}${part(8)}${part(0)}`;
}

function shareDaily() {
  const today = dateKey();
  const lines = dailyToday().map((puzzle) => {
    const result = app.daily[today]?.[puzzle.id];
    return `${puzzle.emoji} ${result ? formatTime(result.time) : "—"}${result?.hinted ? " (hint)" : ""}`;
  });
  const streak = dailyStreak(app.daily, today, dailyIds);
  return shareText(
    [`Logic Puzzles daily 🧩 ${shortDate(today)}`, ...lines, ...(streak > 1 ? [`🔥 ${streak}-day streak`] : [])],
    { invite: "Can you beat my times? Play free:" },
  );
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
  updateTrophies(); // progress from before trophies existed earns them straight away
  noteSeenIntros();
  initOverlays();
  initPress();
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
    if (saved && puzzleById(saved.puzzleId)) startGame(saved.puzzleId, saved.level, { daily: saved.daily, challenge: saved.challenge, resume: saved });
  });
  byId("daily-share-btn").addEventListener("click", shareDaily);
  byId("archive-btn").addEventListener("click", showArchive);
  byId("level-stats").addEventListener("click", () => showStats(levelPuzzle));
  byId("help-play").addEventListener("click", () => closeTop());
  byId("help-easy").addEventListener("click", tryEasyFirst);
  byId("trophy-body").addEventListener("click", (event) => {
    const button = event.target.closest("[data-stats]");
    if (button) showStats(button.dataset.stats);
  });
  byId("daily-week").addEventListener("click", showArchive); // the week's dots lead to the days before
  byId("archive-body").addEventListener("click", (event) => {
    const game = event.target.closest("[data-day]");
    if (game) playPast(game.dataset.day, game.dataset.puzzle);
  });
  byId("challenge-track").addEventListener("scroll", () => markDots(), { passive: true });
  byId("challenge-dots").addEventListener("click", (event) => {
    const dot = event.target.closest("[data-goto]");
    if (dot) showCard(dot.dataset.goto);
  });
  byId("weekly-card").addEventListener("click", (event) => {
    if (!event.target.closest("#weekly-play")) return;
    const { puzzleId, level, challenge } = weeklyChallenge(dateKey());
    startNewFromHome(puzzleId, level, null, challenge);
  });
  byId("event-card").addEventListener("click", (event) => {
    const button = event.target.closest("[data-door]:not([disabled])");
    const showing = currentEvent(dateKey());
    if (!button || showing?.phase !== "on") return;
    const door = Number(button.dataset.door);
    if (app.events[showing.event.id]?.[door]) {
      toast(`Door ${door} is already solved.`);
      return;
    }
    const { puzzleId, level, challenge } = doorChallenge(showing.event, door);
    startNewFromHome(puzzleId, level, null, challenge);
  });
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
  byId("trophy-btn").addEventListener("click", showTrophies);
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
  byId("share-app-btn").addEventListener("click", shareApp);
  byId("share-app-setting").addEventListener("click", shareApp);
  byId("backup-setting").addEventListener("click", showBackup);
  byId("backup-copy").addEventListener("click", copyBackup);
  byId("backup-share").addEventListener("click", shareBackup);
  byId("backup-restore").addEventListener("click", restoreFromCode);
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
  matchTopBar();
  document.body.classList.add("is-ready");
  writeJson(KEYS.helpSeen, true); // each puzzle's rules now show the first time it's opened
  initInstall();
  registerServiceWorker();
}

/** From Home: an unfinished puzzle is replaced only after asking. */
async function startNewFromHome(puzzleId, level, daily = null, challenge = null) {
  if (challenge) {
    // A challenge carries on from its own saved copy.
    const own = readJson(challengeSaveKey(challenge), null);
    if (own && own.seed === challenge.seed && own.puzzleId === puzzleId) {
      startGame(puzzleId, level, { challenge, resume: own });
      return;
    }
  }
  const saved = readJson(KEYS.current, null);
  const same = saved && saved.puzzleId === puzzleId && saved.level === level && saved.daily === daily && saved.seed === (challenge?.seed ?? saved.seed) && Boolean(saved.challenge) === Boolean(challenge);
  if (same) {
    startGame(puzzleId, level, { daily, challenge, resume: saved });
    return;
  }
  // An unfinished challenge has its own saved copy, so it isn't lost.
  if (saved && saved.moves > 0 && !saved.challenge) {
    const name = puzzleById(saved.puzzleId)?.name || "puzzle";
    const ok = await askConfirm({ title: `Leave your ${name}?`, text: "You have an unfinished puzzle. Starting a new one will replace it.", ok: "Start new" });
    if (!ok) return;
  }
  startGame(puzzleId, level, { daily, challenge });
}

init();
