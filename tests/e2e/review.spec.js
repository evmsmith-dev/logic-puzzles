// Changes from the game design and UI review: the same patterns in every game.
import { expect, test } from "@playwright/test";
import * as h from "./helpers.js";

test.use({ viewport: { width: 384, height: 832 } });

for (const id of ["minesweeper", "queens", "nonogram", "bridges", "sudoku", "tents"]) {
  test(`${id}: the hint shows in the same place, just under the timer, without covering what it points at`, async ({ page }) => {
    await h.openApp(page);
    await h.play(page, id, "medium");
    await page.locator("#hint-btn").click();
    const toast = page.locator("#toast");
    await expect(toast).toHaveClass(/is-visible/);
    const box = await toast.boundingBox();
    const status = await page.locator("#game .game-status").boundingBox();
    const hinted = await page.locator("#board .is-hint").evaluateAll((cells) => cells.map((c) => c.getBoundingClientRect().toJSON()));
    const covers = hinted.some((r) => r.bottom > box.y && r.top < box.y + box.height && r.right > box.x && r.left < box.x + box.width);
    if (!covers) expect(Math.abs(box.y - (status.y + status.height + 6))).toBeLessThan(4);
    expect(covers).toBe(false);
  });
}

test("Code Breaker lays its colors out in even rows: 3 + 3, and 4 + 4 on Hard", async ({ page }) => {
  await h.openApp(page);
  for (const [level, perRow] of [["easy", 3], ["hard", 4]]) {
    await h.play(page, "codebreaker", level);
    const rows = await page.locator("#board .peg-pick").evaluateAll((els) => {
      const tops = {};
      for (const el of els) { const t = Math.round(el.getBoundingClientRect().top); tops[t] = (tops[t] || 0) + 1; }
      return Object.values(tops);
    });
    expect(rows).toEqual([perRow, perRow]);
    await page.locator("#game-back-btn").click();
  }
});

test("New looks like the other buttons; Hint carries the game's colour", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "queens", "easy");
  const bg = (sel) => page.locator(sel).evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await bg("#new-btn")).toBe(await bg("#restart-btn"));
  expect(await bg("#hint-btn")).not.toBe(await bg("#restart-btn"));
});

test("the challenge card peeking from the edge shows its colour, not cut-off words", async ({ page }) => {
  await h.openApp(page, { day: "2026-12-17" });
  await expect(page.locator(".challenge-card.is-peek").first()).toBeAttached();
  await expect(page.locator('[data-card="today"]')).not.toHaveClass(/is-peek/);
  await expect(page.locator(".challenge-card.is-peek > :not(.cc-snow)").first()).toHaveCSS("opacity", "0");
});

test("Queens in dark mode: regions use bright, distinct colours, and the hint ring shows on each", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await h.openApp(page);
  await h.play(page, "queens", "hard");
  const colours = await page.locator("#board .queen").evaluateAll((cells) => [...new Set(cells.map((c) => getComputedStyle(c).backgroundColor))]);
  expect(colours.length).toBe(8);
  // Every region colour is bright enough to read as its colour name, not a muddy brown.
  for (const c of colours) {
    const [r, g, b] = c.match(/\d+/g).map(Number);
    expect(Math.max(r, g, b)).toBeGreaterThan(110);
  }
  await page.locator("#hint-btn").click();
  const hint = page.locator("#board .queen.is-hint").first();
  await expect(hint).toHaveCSS("outline-color", "rgb(255, 109, 0)");
  await expect(hint).toHaveCSS("animation-name", "none");
});

test("Stats: a game's rank, its levels' solves, best and average, and a medal on its tile", async ({ page }) => {
  const stats = { sudoku: { easy: { solved: 7, bestTime: 120_000, bestMoves: 40, clean: 6, timeSum: 6 * 150_000, timed: 6, recent: [200_000, 150_000, 120_000] } } };
  await h.openApp(page, { storage: { stats } });
  await expect(page.locator('#puzzle-list [data-puzzle="sudoku"] .tile-rank')).toHaveText("🥉");
  await expect(page.locator('#puzzle-list [data-puzzle="queens"] .tile-rank')).toHaveCount(0);
  await h.openLevels(page, "sudoku");
  await page.locator("#level-stats").click();
  await expect(page.locator("#stats-overlay")).toBeVisible();
  await expect(page.locator("#stats-body .stats-rank")).toContainText("Bronze rank");
  await expect(page.locator("#stats-body .stats-rank")).toContainText("6 solved without a hint · 19 more for 🥈 Silver");
  const easy = page.locator("#stats-body .stats-level").first();
  await expect(easy).toContainText("Solved7");
  await expect(easy).toContainText("Best2:00");
  await expect(easy).toContainText("Average2:30");
  await expect(easy.locator(".stats-bars li")).toHaveCount(3);
  await expect(easy.locator(".stats-bars")).toHaveText("3:202:302:00");
  await expect(easy.locator(".stats-bars-caption")).toHaveText("Your last 3 times without a hint, oldest first");
  await expect(page.locator("#stats-body .stats-level").nth(1)).toContainText("Not solved yet");
});

test("a hint-free solve counts toward mastery; the trophy shelf lists every game's rank", async ({ page }) => {
  await h.openApp(page, { storage: { stats: { "lights-out": { easy: { solved: 4, bestTime: 9000, bestMoves: 4, clean: 4 } } } } });
  await h.play(page, "lights-out", "easy");
  for (let i = 0; i < 30 && (await page.locator("#hint-btn").isVisible()); i++) {
    await page.locator("#hint-btn").click();
    await page.locator("#board .is-hint").first().click();
    await page.clock.runFor(100);
  }
  await h.expectSolved(page, "Lights Out solved!");
  const entry = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_stats"))["lights-out"].easy);
  expect(entry.solved).toBe(5);
  expect(entry.clean).toBe(4); // hints were used, so it doesn't count
  await page.locator("#result-secondary").click();
  await page.locator("#trophy-btn").click();
  await expect(page.locator(".trophy-mastery .trophy-badge")).toHaveCount(16);
  await page.locator('.trophy-mastery [data-stats="lights-out"]').click();
  await expect(page.locator("#stats-title")).toContainText("Lights Out");
  await expect(page.locator("#stats-body .stats-rank")).toContainText("4 solved without a hint · 1 more for 🥉 Bronze");
});

test("two-step hints: first the squares to look at, with the answer kept back; then the answer", async ({ page }) => {
  await h.openApp(page, { storage: { settings: { twoStepHints: true } } });
  await h.play(page, "sudoku", "medium");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#toast")).toContainText("There's a step you can work out in the outlined squares");
  await expect(page.locator("#board .is-hint").first()).toBeVisible();
  await expect(page.locator("#board .hint-digit")).toHaveCount(0); // the number isn't shown yet
  await expect(page.locator("#hint-btn")).toHaveText("💡 Show");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#board .hint-digit")).toHaveCount(1);
  await expect(page.locator("#toast")).toContainText("can only go");
  await expect(page.locator("#hint-btn")).toHaveText("💡 Hint");
});

test("two-step hints can be turned off, and games where the hint is the move show it at once", async ({ page }) => {
  await h.openApp(page, { storage: { settings: { twoStepHints: true } } });
  await h.play(page, "lights-out", "easy");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#hint-btn")).toHaveText("💡 Hint");
  await page.locator("#game-back-btn").click();
  await page.locator("#settings-btn").click();
  await page.locator("#set-two-step").uncheck();
  await page.locator("#settings-overlay .overlay-close").click();
  await h.play(page, "sudoku", "medium");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#board .hint-digit")).toHaveCount(1);
});

test("new to a daily game: its rules offer an Easy one first, and the daily waits on Home", async ({ page }) => {
  await h.openApp(page, { help: true });
  await page.locator("#daily-next-btn").click();
  await expect(page.locator("#help-overlay")).toBeVisible();
  await expect(page.locator("#help-actions")).toBeVisible();
  await page.locator("#help-easy").click();
  await expect(page.locator("#help-overlay")).toBeHidden();
  await expect(page.locator("#game-level")).toContainText("Easy");
  await expect(page.locator("#toast")).toContainText("Easy one to start");
  await page.locator("#game-back-btn").click();
  await expect(page.locator("#daily-count")).toContainText("0/4"); // still to play
});

test("the Easy offer only shows for a game never played, above Easy", async ({ page }) => {
  await h.openApp(page, { help: true, storage: { stats: { sudoku: { easy: { solved: 1, bestTime: 1, bestMoves: 1 } } } } });
  await h.play(page, "sudoku", "medium");
  await expect(page.locator("#help-overlay")).toBeVisible();
  await expect(page.locator("#help-actions")).toBeHidden();
  await page.keyboard.press("Escape");
  await page.locator("#game-back-btn").click();
  await h.play(page, "queens", "easy");
  await expect(page.locator("#help-actions")).toBeHidden();
  await page.keyboard.press("Escape");
  await page.locator("#game-back-btn").click();
  await h.play(page, "queens", "hard"); // rules already seen: no pop-up at all
  await expect(page.locator("#help-overlay")).toBeHidden();
});
