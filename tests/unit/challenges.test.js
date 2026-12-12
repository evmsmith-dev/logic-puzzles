import assert from "node:assert/strict";
import { test } from "node:test";
import { EVENTS, WEEKLY_GAMES, currentEvent, doorPicture, doorPuzzle, eventDaysLeft, recordDoor, recordWeekly, weekDaysLeft, weekStart, weeklyPuzzle, weeklyRun } from "../../src/lib/challenges.js";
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
  const ids = Array.from({ length: WEEKLY_GAMES.length }, (_, i) => weeklyPuzzle(addDays("2026-12-07", i * 7)).id);
  assert.deepEqual([...ids].sort(), [...WEEKLY_GAMES].sort());
  assert.deepEqual(weeklyPuzzle("2026-12-07"), weeklyPuzzle("2026-12-07"));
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
  for (const event of EVENTS.filter((e) => e.pictureDoors)) {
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
    assert.equal(event.doorArt.length, event.days);
  }
  assert.equal(doorPicture("2026-12-13"), null);
});
