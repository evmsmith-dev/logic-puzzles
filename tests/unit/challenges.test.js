import assert from "node:assert/strict";
import { test } from "node:test";
import { CLASSICS_WEEK, HOLIDAYS, WEEKLY_GAMES, currentEvent, doorPicture, easter, eventsFor, findEvent, thanksgiving, doorPuzzle, eventDaysLeft, recordDoor, recordWeekly, weekDaysLeft, weekStart, weeklyPuzzle, weeklyRun } from "../../src/lib/challenges.js";
import { addDays } from "../../src/lib/random.js";

test("a week runs Monday to Sunday", () => {
  assert.equal(weekStart("2026-12-07"), "2026-12-07"); // a Monday
  assert.equal(weekStart("2026-12-12"), "2026-12-07");
  assert.equal(weekStart("2026-12-13"), "2026-12-07"); // Sunday
  assert.equal(weekStart("2026-12-01"), "2026-11-30");
  assert.equal(weekDaysLeft("2026-12-07"), 7);
  assert.equal(weekDaysLeft("2026-12-13"), 1);
});

test("the weekly big one takes turns between the games, the same for everyone", () => {
  const ids = Array.from({ length: WEEKLY_GAMES.length }, (_, i) => weeklyPuzzle(addDays(CLASSICS_WEEK, i * 7)).id);
  assert.deepEqual([...ids].sort(), [...WEEKLY_GAMES].sort());
  assert.deepEqual(weeklyPuzzle("2026-12-07"), weeklyPuzzle("2026-12-07"));
  // Weeks before the classics arrived keep the game they had.
  assert.deepEqual(["2026-11-30", "2026-12-07", "2026-12-14"].map((monday) => weeklyPuzzle(monday).id), ["bridges", "light-up", "binary"]);
  assert.ok(Array.from({ length: 12 }, (_, i) => weeklyPuzzle(addDays("2026-09-07", i * 7)).id).every((id) => WEEKLY_GAMES.slice(0, 7).includes(id)));
  assert.equal(weeklyPuzzle("2026-12-07").level, "hard");
});

test("the weekly run counts weeks in a row, and this week counts once it's solved", () => {
  let weekly = recordWeekly({}, "2026-11-23", { time: 1 });
  weekly = recordWeekly(weekly, "2026-11-30", { time: 1 });
  assert.equal(weeklyRun(weekly, "2026-12-12"), 2); // not this week yet
  weekly = recordWeekly(weekly, "2026-12-07", { time: 5 });
  assert.equal(weeklyRun(weekly, "2026-12-12"), 3);
  assert.equal(recordWeekly(weekly, "2026-12-07", { time: 2 }), weekly); // only the first finish counts
  assert.equal(weeklyRun(weekly, "2026-12-21"), 0); // a week missed
});

test("an event is teased, then opens a door a day until it ends", () => {
  const event = { id: "test", start: "2026-12-13", days: 12, level: "easy" };
  const events = [event];
  assert.equal(currentEvent("2026-12-09", events), null);
  assert.deepEqual(currentEvent("2026-12-10", events), { event, door: 0, phase: "soon" });
  assert.deepEqual(currentEvent("2026-12-13", events), { event, door: 1, phase: "on" });
  assert.deepEqual(currentEvent("2026-12-24", events), { event, door: 12, phase: "on" });
  assert.equal(currentEvent("2026-12-25", events), null);
  assert.equal(eventDaysLeft(event, "2026-12-13"), 12);
  assert.equal(eventDaysLeft(event, "2026-12-24"), 1);
});

test("each door has its own fixed puzzle, and only a door's first finish counts", () => {
  const event = { id: "plain", start: "2026-12-13", days: 12, level: "easy" };
  const games = ["a", "b", "c", "d"];
  const doors = Array.from({ length: 4 }, (_, i) => doorPuzzle(event, i + 1, games).id);
  assert.deepEqual([...doors].sort(), games);
  assert.equal(doorPuzzle(event, 2, games).seed, `${event.id}-door-2`);
  const once = recordDoor({}, event.id, 2, { time: 3 });
  assert.equal(recordDoor(once, event.id, 2, { time: 1 }), once);
  assert.deepEqual(recordDoor(once, event.id, 3, { time: 1 })[event.id], { 2: { time: 3 }, 3: { time: 1 } });
});

test("picture doors are themed Nonograms of the right size; the other doors skip Nonogram", async () => {
  const { NONOGRAM_LEVELS } = await import("../../src/puzzles/nonogram.js");
  const games = ["nonogram", "a", "b", "c"];
  for (const event of eventsFor(2027)) {
    for (let n = 1; n <= event.days; n++) {
      const door = doorPuzzle(event, n, games);
      const picture = doorPicture(door.seed);
      if (event.pictureDoors[n]) {
        assert.equal(door.id, "nonogram");
        assert.equal(picture.rows.length, NONOGRAM_LEVELS[door.level].size, `door ${n}`);
      } else {
        assert.notEqual(door.id, "nonogram");
        assert.equal(picture, null);
      }
    }
    assert.equal(event.doorArt.length, event.days, event.id);
  }
  assert.equal(doorPicture("2026-12-13"), null);
});

test("holidays land on the right dates every year, each ending on its day", () => {
  assert.equal(easter(2026), "2026-04-05");
  assert.equal(easter(2027), "2027-03-28");
  assert.equal(easter(2030), "2030-04-21");
  assert.equal(thanksgiving(2026), "2026-11-26");
  assert.equal(thanksgiving(2027), "2027-11-25");
  const events = eventsFor(2027);
  assert.equal(events.length, Object.keys(HOLIDAYS).length);
  const byTheme = Object.fromEntries(events.map((e) => [e.theme, e]));
  assert.equal(byTheme.valentines.start, "2027-02-08");
  assert.equal(byTheme.july4.start, "2027-06-28");
  assert.equal(byTheme.christmas.start, "2027-12-13");
  assert.equal(byTheme.newyear.start, "2027-12-26"); // ends on New Year's Day 2028
  assert.deepEqual(findEvent("halloween-2027"), byTheme.halloween);
  assert.equal(findEvent("nope-2027"), null);
});

test("the card shows the running event, and the next one a few days before it starts", () => {
  assert.equal(currentEvent("2026-12-12").phase, "soon");
  assert.equal(currentEvent("2026-12-24").event.id, "christmas-2026"); // New Year is counting down, but Christmas runs
  assert.equal(currentEvent("2026-12-25").event.id, "newyear-2026");
  assert.equal(currentEvent("2027-01-01").event.id, "newyear-2026");
  assert.equal(currentEvent("2027-01-02"), null);
  assert.equal(currentEvent("2027-10-31").door, 7);
});

test("the best weekly run and holiday badges are kept for good", async () => {
  const { bestWeeklyRun, holidayBadges, findEvent: find } = await import("../../src/lib/challenges.js");
  const weekly = { "2026-11-02": {}, "2026-11-09": {}, "2026-11-16": {}, "2026-11-30": {}, "2026-12-07": {} };
  assert.equal(bestWeeklyRun(weekly), 3);
  assert.equal(bestWeeklyRun({}), 0);
  const all = (id) => Object.fromEntries(Array.from({ length: find(id).days }, (_, i) => [i + 1, { time: 1 }]));
  const events = { "halloween-2026": all("halloween-2026"), "halloween-2027": all("halloween-2027"), "christmas-2026": { 1: { time: 1 } } };
  const badges = Object.fromEntries(holidayBadges(events).map((b) => [b.theme, b.years]));
  assert.deepEqual(badges.halloween, [2026, 2027]);
  assert.deepEqual(badges.christmas, []); // one door isn't the badge
  assert.equal(Object.keys(badges)[0], "newyear");
});
