// Home's challenge carousel: Today first, then a seasonal event and the weekly big one.
import { expect, test } from "@playwright/test";
import { DAILY_PUZZLES, dailyRotation } from "../../src/puzzles/index.js";
import { doorPicture, findEvent, doorPuzzle, weekStart, weeklyPuzzle } from "../../src/lib/challenges.js";
import { addDays } from "../../src/lib/random.js";
import * as h from "./helpers.js";

const EVENT = findEvent("christmas-2026");
const EVENT_GAMES = DAILY_PUZZLES.map((p) => p.id);

test("Today is the first card; the dots name the cards and jump between them", async ({ page }) => {
  await h.openApp(page);
  await expect(page.locator('[data-goto]')).toHaveCount(2); // no event in November
  await expect(page.locator('[data-goto="today"]')).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#event-card")).toBeHidden();
  await page.locator('[data-goto="weekly"]').click();
  await expect(page.locator('[data-goto="weekly"]')).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#weekly-card")).toBeInViewport({ ratio: 0.9 });
});

test("Home opens on the next card with something to play once the daily set is done", async ({ page }) => {
  const done = Object.fromEntries(dailyRotation(h.TODAY).map((p) => [p.id, { time: 60_000, moves: 9 }]));
  await h.openApp(page, { storage: { daily: { [h.TODAY]: done } } });
  await expect(page.locator('[data-goto="weekly"]')).toHaveAttribute("aria-current", "true");
});

test("the weekly big one: the week's hard puzzle, kept while other puzzles are played", async ({ page }) => {
  const monday = weekStart(h.TODAY);
  const week = weeklyPuzzle(monday);
  await h.openApp(page);
  await page.locator('[data-goto="weekly"]').click();
  await page.locator("#weekly-play").click();
  await expect(page.locator("#game")).toBeVisible();
  await expect(page.locator("#game-level")).toContainText("Weekly big one");
  await expect(page.locator("#new-btn")).toBeHidden();
  await page.clock.runFor(5_000);
  await page.locator("#game-back-btn").click();

  // Another puzzle replaces Continue, without asking, but the weekly one is still there.
  await h.play(page, "lights-out", "easy");
  await page.locator("#game-back-btn").click();
  await page.locator('[data-goto="weekly"]').click();
  await expect(page.locator("#weekly-play")).toContainText("Keep going");
  await page.locator("#weekly-play").click();
  await expect(page.locator("#game-level")).toContainText("Weekly big one");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  expect(saved.seed).toBe(week.seed);
  expect(saved.puzzleId).toBe(week.id);
  expect(saved.elapsed).toBeGreaterThanOrEqual(5_000);
});

test("the weekly big one shows solved, with a medal run", async ({ page }) => {
  const monday = weekStart(h.TODAY);
  const weekly = { [monday]: { time: 754_000, moves: 80 }, [addDays(monday, -7)]: { time: 1, moves: 1 } };
  await h.openApp(page, { storage: { weekly } });
  await expect(page.locator("#weekly-card")).toContainText("Solved in 12:34");
  await expect(page.locator("#weekly-card")).toContainText("2 weeks in a row");
  await expect(page.locator("#weekly-play")).toHaveCount(0);
  await expect(page.locator("#weekly-card .medals .is-won")).toHaveCount(2);
});

test("an event shows a few days ahead, then opens a door a day; missed doors stay open", async ({ page }) => {
  await h.openApp(page, { day: addDays(EVENT.start, -1) });
  await expect(page.locator("#event-card")).toContainText("Starts tomorrow");
  await expect(page.locator("#event-card .door:not([disabled])")).toHaveCount(0);

  // The first picture door, visited two days after it opened: a Christmas picture to fill in.
  const door = Number(Object.keys(EVENT.pictureDoors).sort((a, b) => a - b)[0]);
  const picture = doorPicture(doorPuzzle(EVENT, door, EVENT_GAMES).seed);
  const page2 = await page.context().newPage();
  await h.openApp(page2, { day: addDays(EVENT.start, door + 1) });
  await expect(page2.locator("#event-card")).toHaveClass(/is-themed is-christmas/);
  await expect(page2.locator("#event-card .door:not([disabled])")).toHaveCount(door + 2);
  await expect(page2.locator(`#event-card .door[data-door="${door + 2}"]`)).toHaveClass(/is-today/);
  await page2.locator('[data-goto="event"]').click();
  await page2.locator(`#event-card .door[data-door="${door}"]`).click();
  await expect(page2.locator("#game-level")).toContainText(`Door ${door}`);
  const cells = picture.rows.join("").split("");
  for (const [i, ch] of cells.entries()) if (ch === "#") await h.tapCell(page2, i);
  await h.expectSolved(page2, "Nonogram solved!");
  await expect(page2.locator("#result-text")).toContainText(`1 of ${EVENT.days} doors done`);
  await expect(page2.locator("#result-primary")).toHaveText("Next door");
  await page2.locator("#result-secondary").click();
  await expect(page2.locator(`#event-card .door[data-door="${door}"]`)).toHaveClass(/is-done/);
  await expect(page2.locator(`#event-card .door[data-door="${door}"]`)).toHaveText(EVENT.doorArt[door - 1]);
});

test("the trophy shelf shows best runs, medals and a badge per holiday", async ({ page }) => {
  const halloween = findEvent("halloween-2026");
  const doors = Object.fromEntries(Array.from({ length: halloween.days }, (_, i) => [i + 1, { time: 1 }]));
  const monday = weekStart(h.TODAY);
  const weekly = { [monday]: { time: 1 }, [addDays(monday, -7)]: { time: 1 }, [addDays(monday, -21)]: { time: 1 } };
  await h.openApp(page, { storage: { weekly, events: { "halloween-2026": doors } } });
  await page.locator("#trophy-btn").click();
  await expect(page.locator("#trophy-overlay")).toBeVisible();
  await expect(page.locator(".trophy-stats")).toContainText("3weekly medals");
  await expect(page.locator(".trophy-stats")).toContainText("best run 2 weeks");
  await expect(page.locator(".trophy-badge")).toHaveCount(8);
  await expect(page.locator(".trophy-badge.is-earned")).toHaveCount(1);
  await expect(page.locator(".trophy-badge.is-earned")).toContainText("Halloween");
  await expect(page.locator(".trophy-weeks .is-won")).toHaveCount(3);
});
