import { expect, test } from "@playwright/test";
import { solve as solveLights } from "../../src/puzzles/lights-out.js";
import { createMinesweeper } from "../../src/puzzles/minesweeper.js";
import { createQueens } from "../../src/puzzles/queens.js";
import { solveSmall } from "../../src/puzzles/sliding-tiles.js";
import { dailyRotation } from "../../src/puzzles/index.js";
import * as h from "./helpers.js";

/** The first day from TODAY whose daily set has `id` in it. */
const dayWith = (id) => {
  for (let i = 0; ; i++) {
    const day = new Date(Date.parse(`${h.TODAY}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    if (dailyRotation(day).some((p) => p.id === id)) return day;
  }
};

test("first visit: Home lists the puzzles, and each puzzle's rules show the first time it's opened", async ({ page }) => {
  await h.openApp(page, { help: true });
  await expect(page.locator("#help-overlay")).toBeHidden(); // no wall of rules on Home
  await expect(page.locator(".puzzle-tile")).toHaveCount(16);
  await expect(page.locator(".daily-item")).toHaveCount(4);
  await expect(page.locator("#daily-status")).toContainText("0 of 4 done");

  await h.play(page, "queens", "easy");
  await expect(page.locator("#help-overlay")).toBeVisible();
  await expect(page.locator("#help-title")).toHaveText("How to play Queens");
  // The clock waits while the rules are open.
  await page.clock.runFor(5_000);
  await expect(page.locator("#game-time")).toHaveText("0:00");
  await page.locator("#help-overlay .overlay-close").click();
  await expect(page.locator("#help-overlay")).toBeHidden();
  await page.clock.runFor(3_000);
  await expect(page.locator("#game-time")).toHaveText("0:03");

  await page.locator("#game-back-btn").click();
  await h.play(page, "queens", "easy");
  await expect(page.locator("#help-overlay")).toBeHidden(); // only the first time
  await page.locator("#game-help-btn").click(); // still there on the ? button
  await expect(page.locator("#help-title")).toHaveText("How to play Queens");
});

test("a player from before per-puzzle rules doesn't see rules again for puzzles they've played", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("logicPuzzles_helpSeen", "true");
    localStorage.setItem("logicPuzzles_stats", JSON.stringify({ "lights-out": { easy: { solved: 1, bestTime: 1000, bestMoves: 3 } } }));
  });
  await page.goto("index.html");
  await expect(page.locator("body.is-ready")).toBeAttached();
  await h.play(page, "lights-out", "easy");
  await expect(page.locator("#help-overlay")).toBeHidden();
  await page.locator("#game-back-btn").click();
  await h.play(page, "peg-jump", "easy");
  await expect(page.locator("#help-title")).toHaveText("How to play Peg Jump");
});

test("Lights Out: solving it shows the result, and the best time appears on Home", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  const fewest = Number(await page.locator("#game-par").textContent());
  await page.clock.runFor(12_000);
  const taps = solveLights(await h.readLights(page), 4);
  expect(taps.length).toBe(fewest);
  for (const cell of taps) await h.tapCell(page, cell);
  await h.expectSolved(page, "Lights Out solved!");
  await expect(page.locator("#result-stats")).toContainText(`Moves${fewest}`);
  await expect(page.locator("#result-text")).toHaveText("A new best time!");
  await page.locator("#result-secondary").click(); // Home
  await expect(page.locator("#home")).toBeVisible();
  await expect(page.locator('[data-puzzle="lights-out"]')).toHaveAttribute("aria-label", /Easy, Best 0:1\d/);
  await expect(page.locator('[data-puzzle="lights-out"] .tile-stars .is-on')).toHaveCount(1); // Easy solved
  await h.openLevels(page, "lights-out");
  await expect(page.locator('#level-overlay [data-level="easy"] .level-best')).toContainText("1 solved");
  await page.locator("#level-overlay .overlay-close").click();
});

test("the browser is asked to keep saved progress after a solve, not at startup", async ({ page }) => {
  await page.addInitScript(() => {
    window.persistCalls = 0;
    const storage = navigator.storage || {};
    Object.defineProperty(navigator, "storage", {
      configurable: true,
      value: Object.assign(Object.create(Object.getPrototypeOf(storage)), {
        persisted: async () => false,
        persist: async () => { window.persistCalls++; return true; },
      }),
    });
  });
  await h.openApp(page);
  expect(await page.evaluate(() => window.persistCalls)).toBe(0);
  await h.play(page, "lights-out", "easy");
  for (const cell of solveLights(await h.readLights(page), 4)) await h.tapCell(page, cell);
  await h.expectSolved(page, "Lights Out solved!");
  expect(await page.evaluate(() => window.persistCalls)).toBe(1);
});

test("Sliding Tiles: a hint lights up the next tile, and a hinted solve doesn't set a best time", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "sliding-tiles", "easy");
  const board = await h.readTiles(page);
  const taps = solveSmall(board);
  await page.locator("#hint-btn").click();
  await expect(page.locator("#board .is-hint")).toHaveAttribute("data-index", String(taps[0]));
  for (const cell of taps) await h.tapCell(page, cell);
  await h.expectSolved(page, "Sliding Tiles solved!");
  await expect(page.locator("#result-text")).toContainText("hints don't count");
  await page.locator("#result-primary").click(); // New puzzle
  await expect(page.locator("#result-overlay")).toBeHidden();
  await expect(page.locator("#game-moves")).toHaveText("0");
});

test("Minesweeper daily: clearing the board marks it done; finishing all four starts a streak", async ({ page }) => {
  // On a day with Minesweeper in the set, the other three daily puzzles are already done.
  const day = dayWith("minesweeper");
  const done = Object.fromEntries(dailyRotation(day).filter((p) => p.id !== "minesweeper").map((p) => [p.id, { time: 60_000, moves: 30 }]));
  await h.openApp(page, { day, storage: { daily: { [day]: done } } });
  await expect(page.locator("#daily-status")).toContainText("3 of 4 done");
  await page.locator('[data-daily="minesweeper"]').click();
  await expect(page.locator("#game-level")).toContainText("Daily");
  await expect(page.locator("#new-btn")).toBeHidden(); // the daily puzzle is fixed

  // Everyone gets the same board today, so it can be rebuilt here.
  const { mines } = createMinesweeper("medium", day);
  // Flag one mine by pressing and holding.
  const firstMine = mines.indexOf(true);
  const mineCell = page.locator(`#board [data-index="${firstMine}"]`);
  await mineCell.dispatchEvent("pointerdown");
  await page.clock.runFor(500);
  await mineCell.dispatchEvent("pointerup");
  await expect(mineCell).toHaveClass(/is-flag/);
  await expect(page.locator("#game-moves")).toHaveText("19");

  for (let i = 0; i < mines.length; i++) {
    if (mines[i]) continue;
    const cell = page.locator(`#board [data-index="${i}"]`);
    if (await cell.evaluate((el) => el.classList.contains("is-open")).catch(() => true)) continue;
    await cell.click();
    if (await page.locator("#board.is-finished").count()) break;
  }
  await h.expectSolved(page, "Minesweeper solved!");
  await expect(page.locator("#result-text")).toContainText("1-day streak");
  await expect(page.locator("#result-primary")).toHaveText("Home");
  await expect(page.locator("#result-secondary")).toBeHidden();
  await expect(page.locator("#result-overlay")).not.toContainText("Share");
  await page.locator("#result-primary").click();
  await expect(page.locator("#daily-status")).toContainText("All done for today");
  await expect(page.locator("#daily-streak")).toHaveText("🔥 1-day streak");
  await expect(page.locator("#daily-share-btn")).toBeVisible();
  await expect(page.locator('[data-daily="minesweeper"]')).toHaveClass(/is-done/);
});

test("Queens: queen then ✕ on a tap, clashing queens turn red, and placing every queen solves it", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "queens", "easy");
  await expect(h.cells(page)).toHaveCount(36);
  await expect(page.locator("#game-moves-label")).toHaveText("Queens");
  await expect(page.locator("#game-moves")).toHaveText("0/6");

  // Rebuild the same board from the saved seed.
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { answer } = createQueens("easy", seed);
  await h.tapCell(page, 0);
  await expect(page.locator('#board [data-index="0"]')).toHaveText("👑");
  await h.tapCell(page, 0);
  await expect(page.locator('#board [data-index="0"]')).toHaveText("✕");
  await h.tapCell(page, 0);
  await expect(page.locator('#board [data-index="0"]')).toHaveText("");
  await h.tapCell(page, 0);
  await h.tapCell(page, 1); // a queen next door clashes
  await expect(page.locator("#board .is-clash")).toHaveCount(2);
  await page.locator("#undo-btn").click(); // undo takes the second queen back
  await expect(page.locator("#board .is-clash")).toHaveCount(0);
  await page.locator("#undo-btn").click();
  await expect(page.locator('#board [data-index="0"]')).toHaveText("");

  for (const cell of answer) await h.tapCell(page, cell);
  await h.expectSolved(page, "Queens solved!");
  await expect(page.locator("#result-stats")).toContainText("Time");
});

test("an old three-puzzle streak survives the updates, and today needs today's rotating set", async ({ page }) => {
  const three = { "lights-out": { time: 1 }, "sliding-tiles": { time: 1 }, minesweeper: { time: 1 } };
  const daily = { "2026-11-01": three, "2026-11-02": three, [h.TODAY]: three };
  await h.openApp(page, { storage: { daily } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 2-day streak");
  // Today needs today's set; only the ones of the old three that are in it count as done.
  const today = dailyRotation(h.TODAY).map((p) => p.id);
  await expect(page.locator(".daily-item")).toHaveCount(4);
  for (const id of today) await expect(page.locator(`[data-daily="${id}"]`)).toHaveCount(1);
  const doneToday = today.filter((id) => three[id]).length;
  await expect(page.locator("#daily-status")).toContainText(`${doneToday} of 4 done`);
  await expect(page.locator("#daily-share-btn")).toBeHidden();
});

test("Peg Jump: pick up a peg, jump, undo, and follow hints down to one peg", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "peg-jump", "easy");
  await expect(h.cells(page)).toHaveCount(15);
  await expect(page.locator("#game-moves-label")).toHaveText("Pegs left");
  await expect(page.locator("#game-moves")).toHaveText("14");
  await expect(page.locator("#undo-btn")).toBeVisible();
  await expect(page.locator("#undo-btn")).toBeDisabled();

  // The hint lights up a peg and the hole it should land in.
  await page.locator("#hint-btn").click();
  await expect(page.locator("#board .is-hint")).toHaveCount(2);
  const [from, to] = await page.locator("#board .is-hint").evaluateAll((cells) => cells.map((c) => Number(c.dataset.index)));
  const peg = await page.locator(`#board [data-index="${from}"]`).getAttribute("class");
  const hintedFrom = peg.includes("has-peg") ? from : to;
  const hintedTo = hintedFrom === from ? to : from;
  await h.tapCell(page, hintedFrom);
  await expect(page.locator(`#board [data-index="${hintedFrom}"]`)).toHaveClass(/is-selected/);
  await expect(page.locator(`#board [data-index="${hintedTo}"]`)).toHaveClass(/is-target/);
  await h.tapCell(page, hintedTo);
  await expect(page.locator("#game-moves")).toHaveText("13");
  await page.locator("#undo-btn").click();
  await expect(page.locator("#game-moves")).toHaveText("14");

  // Follow hints to the end.
  for (let left = 14; left > 1; left--) {
    await page.locator("#hint-btn").click();
    const cells = await page.locator("#board .is-hint").evaluateAll((list) => list.map((c) => ({ i: Number(c.dataset.index), peg: c.classList.contains("has-peg") })));
    await h.tapCell(page, cells.find((c) => c.peg).i);
    await h.tapCell(page, cells.find((c) => !c.peg).i);
  }
  await h.expectSolved(page, "Peg Jump solved!");
  await expect(page.locator("#result-text")).toContainText("Genius");
});

test("Peg Jump: getting stuck shows a rating, and Undo carries on from there", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "peg-jump", "easy");
  // Jump at random until stuck (or, rarely, solved).
  for (let i = 0; i < 13; i++) {
    const moved = await page.evaluate(() => {
      // The board is redrawn after every tap, so look squares up again each time.
      const cell = (i) => document.querySelector(`#board [data-index="${i}"]`);
      for (let i = 0; i < 15; i++) {
        if (!cell(i).classList.contains("has-peg")) continue;
        cell(i).click();
        const target = document.querySelector("#board .is-target");
        if (target) {
          target.click();
          return true;
        }
        cell(i).click(); // put it back down
      }
      return false;
    });
    if (!moved) break;
  }
  const left = Number(await page.locator("#game-moves").textContent());
  test.skip(left === 1, "random jumps happened to solve it");
  await page.clock.runFor(900); // the result pop-up appears after a moment
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-title")).toContainText(`${left} pegs left`);
  await expect(page.locator("#result-text")).toContainText("Can you get down to one peg?");
  await expect(page.locator("#result-primary")).toHaveText("↶ Undo");
  await page.locator("#result-primary").click();
  await expect(page.locator("#result-overlay")).toBeHidden();
  await expect(page.locator("#game-moves")).toHaveText(String(left + 1));
  await expect(page.locator("#undo-btn")).toBeEnabled();
});

test("after a win the solved board shows first, and the result can be put away and brought back", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  for (const cell of solveLights(await h.readLights(page), 4)) await h.tapCell(page, cell);
  await expect(page.locator("#board")).toHaveClass(/is-finished/);
  await page.clock.runFor(1_000);
  await expect(page.locator("#result-overlay")).toBeHidden(); // still looking at the solved board
  await expect(page.locator("#hint-btn")).toBeHidden();
  await expect(page.locator("#result-btn")).toBeVisible();
  await h.expectSolved(page, "Lights Out solved!");

  await page.locator("#result-view").click(); // See the board
  await expect(page.locator("#result-overlay")).toBeHidden();
  await expect(page.locator("#game")).toBeVisible();
  expect((await h.readLights(page)).every((light) => light === 0)).toBe(true);

  await page.locator("#result-btn").click(); // 🏁 Result
  await expect(page.locator("#result-overlay")).toBeVisible();
  await page.goBack(); // the phone's Back gesture also just closes it
  await expect(page.locator("#result-overlay")).toBeHidden();
  await expect(page.locator("#game")).toBeVisible();

  await page.locator("#result-btn").click();
  await page.locator("#result-primary").click(); // New puzzle
  await expect(page.locator("#result-overlay")).toBeHidden();
  await expect(page.locator("#board")).not.toHaveClass(/is-finished/);
  await expect(page.locator("#result-btn")).toBeHidden();
  await expect(page.locator("#hint-btn")).toBeVisible();
  await page.clock.runFor(2_000);
  await expect(page.locator("#result-overlay")).toBeHidden();
});

test("leaving a solved puzzle before the result appears doesn't bring it up on Home", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  for (const cell of solveLights(await h.readLights(page), 4)) await h.tapCell(page, cell);
  await page.locator("#game-back-btn").click();
  await expect(page.locator("#home")).toBeVisible();
  await page.clock.runFor(2_000);
  await expect(page.locator("#result-overlay")).toBeHidden();
});

test("Minesweeper: digging a mine ends the round, and Try again gives the same board back", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "minesweeper", "easy");
  const startOpen = await h.cells(page).evaluateAll((buttons) => buttons.map((b) => b.classList.contains("is-open")));
  // Find a mine: the hidden squares around the opening include at least one, so dig until one goes off.
  for (let i = 0; i < startOpen.length; i++) {
    if (startOpen[i]) continue;
    await h.tapCell(page, i);
    if (await page.locator(".is-exploded").count()) break;
  }
  await expect(page.locator(".is-exploded")).toHaveCount(1);
  await page.clock.runFor(900);
  await expect(page.locator("#result-title")).toHaveText("Boom!");
  await page.locator("#result-primary").click(); // Try again
  await expect(page.locator("#result-overlay")).toBeHidden();
  const again = await h.cells(page).evaluateAll((buttons) => buttons.map((b) => b.classList.contains("is-open")));
  expect(again).toEqual(startOpen);
});

test("an unfinished puzzle is saved and can be continued after the app closes", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "medium");
  await h.tapCell(page, 0);
  await page.clock.runFor(5_000);
  const board = await h.readLights(page);
  await page.reload();
  await expect(page.locator("#continue-btn")).toBeVisible();
  await expect(page.locator("#continue-btn")).toContainText("Lights Out · Medium");
  await page.locator("#continue-btn").click();
  expect(await h.readLights(page)).toEqual(board);
  await expect(page.locator("#game-moves")).toHaveText("1");
});

test("starting another puzzle asks before replacing one in progress", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  await h.tapCell(page, 0);
  await page.locator("#game-back-btn").click();
  await expect(page.locator("#home")).toBeVisible();
  await h.openLevels(page, "sliding-tiles");
  await page.locator("#level-play").click();
  await expect(page.locator("#confirm-overlay")).toBeVisible();
  await page.locator("#confirm-cancel").click();
  await expect(page.locator("#home")).toBeVisible();
  await expect(page.locator("#continue-btn")).toContainText("Lights Out");
  await h.openLevels(page, "sliding-tiles");
  await page.locator("#level-play").click();
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#game-name")).toContainText("Sliding Tiles");
});

test("the phone's Back gesture closes a pop-up, then leaves the game", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  await page.locator("#game-help-btn").click();
  await expect(page.locator("#help-overlay")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#help-overlay")).toBeHidden();
  await expect(page.locator("#game")).toBeVisible();
  await page.goBack();
  await expect(page.locator("#home")).toBeVisible();
});

test("Restart asks first once moves are made, and puts the board back", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  const start = await h.readLights(page);
  await h.tapCell(page, 5);
  await page.locator("#restart-btn").click();
  await expect(page.locator("#confirm-title")).toHaveText("Start this puzzle over?");
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#confirm-overlay")).toBeHidden();
  expect(await h.readLights(page)).toEqual(start);
  await expect(page.locator("#game-moves")).toHaveText("0");
});

test("the clock pauses while the app is in the background", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "sliding-tiles", "easy");
  await page.clock.runFor(3_000);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.runFor(60_000);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.runFor(1_000);
  await expect(page.locator("#game-time")).toHaveText("0:04");
});

test("Settings switches between light and dark", async ({ page }) => {
  await h.openApp(page);
  await page.locator("#settings-btn").click();
  await page.locator('[data-theme-value="dark"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator('[data-theme-value="light"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test.describe("phone screens", () => {
  for (const [name, width, height] of [["iPhone SE", 375, 667], ["small Android", 360, 640], ["tall phone", 412, 915]]) {
    test(`every puzzle at Hard fits a ${name} without scrolling`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await h.openApp(page);
      for (const id of ["lights-out", "sliding-tiles", "minesweeper", "queens", "peg-jump"]) {
        if (await page.locator("#game").isVisible()) {
          await page.locator("#game-back-btn").click();
          await expect(page.locator("#home")).toBeVisible();
        }
        await h.play(page, id, "hard");
        const overflow = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        expect(overflow, id).toBeLessThanOrEqual(0);
        const size = await h.cells(page).first().evaluate((cell) => cell.getBoundingClientRect().width);
        expect(size, `${id} squares are big enough to tap`).toBeGreaterThanOrEqual(24);
      }
    });
  }
});
