// Past dailies: the last four weeks of daily sets, played for fun, apart from the streak.
import { expect, test } from "@playwright/test";
import { dailyRotation } from "../../src/puzzles/index.js";
import { addDays } from "../../src/lib/random.js";
import * as h from "./helpers.js";

// The most recent past day with Lights Out in its set (quick to solve by following hints).
const DAY = Array.from({ length: 28 }, (_, i) => addDays(h.TODAY, -(i + 1))).find((day) => dailyRotation(day).some((p) => p.id === "lights-out"));

async function solveByHints(page) {
  for (let i = 0; i < 40 && (await page.locator("#result-overlay").isHidden()); i++) {
    await page.locator("#hint-btn").click();
    await page.locator("#board .is-hint").first().click();
    await page.clock.runFor(100);
    if (await page.locator("#hint-btn").isHidden()) break;
  }
}

test("Past dailies lists the last four weeks; a past puzzle is the day's own and doesn't touch the streak", async ({ page }) => {
  await h.openApp(page);
  await page.locator("#archive-btn").click();
  await expect(page.locator("#archive-overlay")).toBeVisible();
  await expect(page.locator("#archive-body .archive-day")).toHaveCount(28);
  await expect(page.locator("#archive-body .archive-day").first()).toContainText("Yesterday");
  const ids = dailyRotation(DAY).map((p) => p.id);
  await expect(page.locator(`#archive-body [data-day="${DAY}"]`)).toHaveCount(ids.length);

  await page.locator(`#archive-body [data-day="${DAY}"][data-puzzle="lights-out"]`).click();
  await expect(page.locator("#game")).toBeVisible();
  await expect(page.locator("#game-level")).toContainText("Daily ·");
  await expect(page.locator("#new-btn")).toBeHidden();
  // The same puzzle as the daily on that day: its seed is the day.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")).seed)).toBe(DAY);

  await solveByHints(page);
  await h.expectSolved(page, "Lights Out solved!");
  await expect(page.locator("#result-text")).toContainText(`${ids.length - 1} more from`);
  await expect(page.locator("#result-primary")).toHaveText("Next puzzle");
  const saved = await page.evaluate(() => ({
    archive: JSON.parse(localStorage.getItem("logicPuzzles_archive")),
    daily: JSON.parse(localStorage.getItem("logicPuzzles_daily") || "{}"),
  }));
  expect(Object.keys(saved.archive[DAY])).toEqual(["lights-out"]);
  expect(saved.daily[DAY]).toBeUndefined(); // the streak only counts days played on the day

  await page.locator("#result-secondary").click();
  await page.locator("#daily-week").click(); // the week's dots open it too
  await expect(page.locator(`#archive-body [data-day="${DAY}"][data-puzzle="lights-out"]`)).toHaveClass(/is-done/);
});

test("a day played on the day shows its results and keeps the set it had", async ({ page }) => {
  const yesterday = addDays(h.TODAY, -1);
  const set = dailyRotation(yesterday).map((p) => p.id);
  const done = Object.fromEntries(set.map((id) => [id, { time: 61_000, moves: 9 }]));
  await h.openApp(page, { storage: { daily: { [yesterday]: done } } });
  await page.locator("#archive-btn").click();
  const first = page.locator("#archive-body .archive-day").first();
  await expect(first).toHaveClass(/is-complete/);
  await expect(first).toContainText("✓ All done");
  await expect(first.locator(".archive-game.is-done")).toHaveCount(set.length);
});
