// The challenges beside the daily set on Home's carousel: one big puzzle a week, and seasonal
// events with a door a day. Pure functions over plain objects; main.js draws and saves them.
import { addDays } from "./random.js";
import { THEMED_PICTURES } from "../puzzles/nonogram-pictures.js";

// ---------- Weekly big one ----------

/** The games the weekly big one takes turns between: ones solved by logic, with no way to lose. */
export const WEEKLY_GAMES = ["nonogram", "sudoku", "bridges", "light-up", "binary", "queens", "zip"];
export const WEEKLY_LEVEL = "hard";

/** The Monday ("YYYY-MM-DD") of the week `day` is in. */
export function weekStart(day) {
  const [y, m, d] = day.split("-").map(Number);
  const weekday = (new Date(y, m - 1, d).getDay() + 6) % 7; // Monday 0 … Sunday 6
  return addDays(day, -weekday);
}

const weekNumber = (monday) => {
  const [y, m, d] = monday.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / (7 * 86_400_000));
};

/** The week's puzzle: { id, level, seed }, the same for everyone. */
export function weeklyPuzzle(monday) {
  return { id: WEEKLY_GAMES[weekNumber(monday) % WEEKLY_GAMES.length], level: WEEKLY_LEVEL, seed: `weekly-${monday}` };
}

/** Days left in the week, counting `day` itself (Sunday is 1). */
export const weekDaysLeft = (day) => 7 - ((new Date(`${day}T12:00:00`).getDay() + 6) % 7);

/**
 * Weeks in a row with the big one solved. This week counts once it's solved; until then the run
 * up to last week still stands.
 */
export function weeklyRun(weekly, today) {
  let monday = weekStart(today);
  if (!weekly[monday]) monday = addDays(monday, -7);
  let run = 0;
  while (weekly[monday]) {
    run++;
    monday = addDays(monday, -7);
  }
  return run;
}

/** Records a solved big one (only the first finish counts). */
export function recordWeekly(weekly, monday, result) {
  if (weekly[monday]) return weekly;
  return { ...weekly, [monday]: result };
}

// ---------- Seasonal events ----------

/**
 * Events, in date order. Each has a door a day from `start` for `days` days; a door's puzzle is
 * fixed by the event's id and the door's number. Missed doors stay open until the event ends.
 */
export const EVENTS = [
  {
    id: "winter-2026",
    name: "12 puzzles of Christmas",
    short: "Christmas",
    emoji: "🎄",
    badge: "🌟",
    theme: "christmas", // card styling, and THEMED_PICTURES.christmas for picture doors
    start: "2026-12-13",
    days: 12,
    level: "easy",
    // Some doors are a Christmas picture to fill in (Nonogram): { door: [picture, level] }.
    pictureDoors: { 3: [0, "easy"], 6: [1, "easy"], 9: [2, "easy"], 12: [3, "medium"] },
    // What a solved door shows, door 1 first.
    doorArt: ["🧦", "🔔", "🎁", "🍪", "🦌", "⛄", "🕯️", "❄️", "🍬", "⭐", "🛷", "🎄"],
  },
];

/** Days before an event that its card shows, counting down. */
export const EVENT_TEASE_DAYS = 3;

/** The event to show on `today`: { event, door, phase } (phase "soon" or "on"), or null. */
export function currentEvent(today, events = EVENTS) {
  for (const event of events) {
    const end = addDays(event.start, event.days - 1);
    if (today > end) continue;
    if (today >= event.start) return { event, door: dayIndex(event.start, today) + 1, phase: "on" };
    if (today >= addDays(event.start, -EVENT_TEASE_DAYS)) return { event, door: 0, phase: "soon" };
  }
  return null;
}

const dayIndex = (from, to) => {
  const [a, b] = [from, to].map((key) => {
    const [y, m, d] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86_400_000;
  });
  return Math.round(b - a);
};

/** Days until an event starts (1 = tomorrow). */
export const daysUntil = (today, day) => dayIndex(today, day);

/** Days left in an event, counting today. */
export const eventDaysLeft = (event, today) => event.days - dayIndex(event.start, today);

/**
 * Door `n`'s puzzle: { id, level, seed }. A picture door is a themed Nonogram; the other doors
 * take turns through the games (leaving out Nonogram when there are picture doors), starting
 * from a different game each event.
 */
export function doorPuzzle(event, n, gameIds) {
  const seed = `${event.id}-door-${n}`;
  const pictureDoor = event.pictureDoors?.[n];
  if (pictureDoor) return { id: "nonogram", level: pictureDoor[1], seed };
  const games = event.pictureDoors ? gameIds.filter((id) => id !== "nonogram") : gameIds;
  const plain = Array.from({ length: n }, (_, i) => i + 1).filter((d) => !event.pictureDoors?.[d]).length;
  const offset = [...event.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return { id: games[(offset + plain - 1) % games.length], level: event.level, seed };
}

/** The themed picture behind a door's seed ("<event id>-door-<n>"), or null. */
export function doorPicture(seed, events = EVENTS) {
  const match = /^(.+)-door-(\d+)$/.exec(String(seed));
  const event = match && events.find((e) => e.id === match[1]);
  const pictureDoor = event?.pictureDoors?.[Number(match[2])];
  return pictureDoor ? THEMED_PICTURES[event.theme]?.[pictureDoor[0]] ?? null : null;
}

/** Records a solved door (only the first finish counts). */
export function recordDoor(events, eventId, n, result) {
  if (events[eventId]?.[n]) return events;
  return { ...events, [eventId]: { ...events[eventId], [n]: result } };
}
