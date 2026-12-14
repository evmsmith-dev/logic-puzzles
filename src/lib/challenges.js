// The challenges beside the daily set on Home's carousel: one big puzzle a week, and seasonal
// events with a door a day. Pure functions over plain objects; main.js draws and saves them.
import { addDays } from "./random.js";
import { THEMED_PICTURES } from "../puzzles/nonogram-pictures.js";

// ---------- Weekly big one ----------

/** The games the weekly big one takes turns between: ones solved by logic, with no way to lose. */
export const WEEKLY_GAMES = ["nonogram", "sudoku", "bridges", "light-up", "binary", "queens", "zip", "tents", "kakuro", "star-battle", "cages", "loop"];
/** Weeks before the classics arrived keep the turns they had, so past weeks stay the same. */
export const CLASSICS_WEEK = "2026-12-21";
const EARLIER_WEEKLY_GAMES = WEEKLY_GAMES.slice(0, 7);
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
  const games = monday < CLASSICS_WEEK ? EARLIER_WEEKLY_GAMES : WEEKLY_GAMES;
  return { id: games[weekNumber(monday) % games.length], level: WEEKLY_LEVEL, seed: `weekly-${monday}` };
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

/** The most weeks in a row the big one has been solved. */
export function bestWeeklyRun(weekly) {
  let best = 0;
  let run = 0;
  let last = null;
  for (const monday of Object.keys(weekly).sort()) {
    run = last && addDays(last, 7) === monday ? run + 1 : 1;
    best = Math.max(best, run);
    last = monday;
  }
  return best;
}

/** Records a solved big one (only the first finish counts). */
export function recordWeekly(weekly, monday, result) {
  if (weekly[monday]) return weekly;
  return { ...weekly, [monday]: result };
}

// ---------- Seasonal events ----------

const pad = (n) => String(n).padStart(2, "0");

/** Easter Sunday ("YYYY-MM-DD") in `year` (the Gregorian computus). */
export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** US Thanksgiving ("YYYY-MM-DD"): the fourth Thursday of November. */
export function thanksgiving(year) {
  const first = new Date(year, 10, 1).getDay(); // Sunday 0
  return `${year}-11-${pad(1 + ((4 - first + 7) % 7) + 21)}`;
}

/**
 * Holiday events, each a week (Christmas: 12 days) ending on the holiday, every year. A door a
 * day; `pictureDoors` are themed Nonograms ({ door: [picture in THEMED_PICTURES[theme], level] });
 * `doorArt` is what each solved door shows; `colors` and `rim` style the card.
 */
export const HOLIDAYS = {
  newyear: {
    name: "New Year countdown", short: "New Year", emoji: "🎉", badge: "🥂", deco: "✨",
    colors: ["#303f9f", "#0d1033"], rim: "#ffd54f", tag: "#c2185b",
    ends: (y) => `${y + 1}-01-01`, days: 7,
    pictureDoors: { 4: [0, "easy"], 7: [1, "easy"] },
    doorArt: ["🎈", "🎊", "🕯️", "🎆", "🍾", "🎶", "🕛"],
  },
  valentines: {
    name: "Valentine's week", short: "Valentine's", emoji: "💘", badge: "💝", deco: "💕",
    colors: ["#ec407a", "#880e4f"], rim: "#ffffff", tag: "#4a148c",
    ends: (y) => `${y}-02-14`, days: 7,
    pictureDoors: { 4: [0, "easy"], 7: [1, "easy"] },
    doorArt: ["🌹", "🍫", "💐", "💌", "🧸", "💍", "❤️"],
  },
  stpatricks: {
    name: "St Patrick's week", short: "St Patrick's", emoji: "☘️", badge: "🌈", deco: "🍀",
    colors: ["#43a047", "#1b5e20"], rim: "#ffd54f", tag: "#e65100",
    ends: (y) => `${y}-03-17`, days: 7,
    pictureDoors: { 4: [0, "easy"], 7: [1, "easy"] },
    doorArt: ["🍀", "🌈", "🪙", "🎻", "🎩", "🥔", "☘️"],
  },
  easter: {
    name: "Easter egg hunt", short: "Easter", emoji: "🐣", badge: "🧺", deco: "🌷",
    colors: ["#7e57c2", "#4527a0"], rim: "#fff59d", tag: "#00897b",
    ends: (y) => easter(y), days: 7,
    pictureDoors: { 4: [0, "easy"], 7: [1, "easy"] },
    doorArt: ["🌷", "🐣", "🥕", "🐰", "🦋", "🍫", "🥚"],
  },
  july4: {
    name: "Fourth of July", short: "July 4th", emoji: "🎆", badge: "🏅", deco: "⭐",
    colors: ["#1e3a8a", "#0b1640"], rim: "#ef5350", tag: "#c62828",
    ends: (y) => `${y}-07-04`, days: 7,
    pictureDoors: { 4: [0, "easy"], 7: [1, "easy"] },
    doorArt: ["⭐", "🍉", "🌭", "🧨", "🦅", "🎇", "🎆"],
  },
  halloween: {
    name: "Halloween week", short: "Halloween", emoji: "🎃", badge: "🍬", deco: "🦇",
    colors: ["#ef6c00", "#3e1f00"], rim: "#b388ff", tag: "#4a148c",
    ends: (y) => `${y}-10-31`, days: 7,
    pictureDoors: { 4: [0, "easy"], 7: [1, "easy"] },
    doorArt: ["🕸️", "🦇", "🕯️", "👻", "🍭", "🧙", "🎃"],
  },
  thanksgiving: {
    name: "Thanksgiving week", short: "Thanksgiving", emoji: "🦃", badge: "🥧", deco: "🍁",
    colors: ["#a1572a", "#4e2a12"], rim: "#ffcc80", tag: "#bf360c",
    ends: (y) => thanksgiving(y), days: 7,
    pictureDoors: { 4: [0, "easy"], 7: [1, "easy"] },
    doorArt: ["🍁", "🌽", "🥧", "🍂", "🍎", "🧺", "🦃"],
  },
  christmas: {
    name: "12 puzzles of Christmas", short: "Christmas", emoji: "🎄", badge: "🌟", deco: "❄️",
    colors: ["#d32f2f", "#7f1010"], rim: "#ffd54f", tag: "#1b5e20",
    ends: (y) => `${y}-12-24`, days: 12,
    pictureDoors: { 3: [0, "easy"], 6: [1, "easy"], 9: [2, "easy"], 12: [3, "medium"] },
    doorArt: ["🧦", "🔔", "🎁", "🍪", "🦌", "⛄", "🕯️", "❄️", "🍬", "⭐", "🛷", "🎄"],
  },
};

/** One holiday's event in `year`: { id, theme, start, days, level, …the holiday's settings }. */
export function holidayEvent(theme, year) {
  const holiday = HOLIDAYS[theme];
  const start = addDays(holiday.ends(year), 1 - holiday.days);
  return { ...holiday, id: `${theme}-${year}`, theme, start, level: "easy" };
}

/** Every holiday event in `year`, in date order. */
export const eventsFor = (year) => Object.keys(HOLIDAYS).map((theme) => holidayEvent(theme, year)).sort((a, b) => (a.start < b.start ? -1 : 1));

/**
 * Holiday badges: for each holiday, in calendar order, { theme, holiday, years } where `years`
 * lists the years every door was solved.
 */
export function holidayBadges(events) {
  return Object.entries(HOLIDAYS).map(([theme, holiday]) => ({
    theme,
    holiday,
    years: Object.keys(events)
      .map(findEvent)
      .filter((event) => event?.theme === theme && Object.keys(events[event.id]).length >= event.days)
      .map((event) => Number(event.id.slice(-4)))
      .sort(),
  }));
}

/** The event an id names ("christmas-2026"), or null. */
export function findEvent(id) {
  const match = /^([a-z0-9]+)-(\d{4})$/.exec(String(id));
  return match && HOLIDAYS[match[1]] ? holidayEvent(match[1], Number(match[2])) : null;
}

/** Days before an event that its card shows, counting down. */
export const EVENT_TEASE_DAYS = 3;

/**
 * The event to show on `today`: { event, door, phase } (phase "soon" or "on"), or null. A running
 * event wins over one that's only counting down.
 */
export function currentEvent(today, events = null) {
  const year = Number(today.slice(0, 4));
  const list = events ?? [...eventsFor(year - 1), ...eventsFor(year)];
  let soon = null;
  for (const event of list) {
    const end = addDays(event.start, event.days - 1);
    if (today > end) continue;
    if (today >= event.start) return { event, door: dayIndex(event.start, today) + 1, phase: "on" };
    if (!soon && today >= addDays(event.start, -EVENT_TEASE_DAYS)) soon = { event, door: 0, phase: "soon" };
  }
  return soon;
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
export function doorPicture(seed) {
  const match = /^(.+)-door-(\d+)$/.exec(String(seed));
  const event = match && findEvent(match[1]);
  const pictureDoor = event?.pictureDoors?.[Number(match[2])];
  return pictureDoor ? THEMED_PICTURES[event.theme]?.[pictureDoor[0]] ?? null : null;
}

/** Records a solved door (only the first finish counts). */
export function recordDoor(events, eventId, n, result) {
  if (events[eventId]?.[n]) return events;
  return { ...events, [eventId]: { ...events[eventId], [n]: result } };
}
