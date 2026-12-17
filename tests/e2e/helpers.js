import { expect } from "@playwright/test";

export const TODAY = "2026-11-03";

const ALL_INTROS = { "lights-out": true, "sliding-tiles": true, minesweeper: true, queens: true, nonogram: true, codebreaker: true, zip: true, binary: true, sudoku: true, bridges: true, "light-up": true, tents: true, kakuro: true, cages: true, loop: true, "peg-jump": true };

/**
 * Opens the app on a fixed date (TODAY, or `day`). `help` acts as a first visit: each puzzle's
 * rules show the first time it's opened.
 */
export async function openApp(page, { help = false, storage = {}, day = TODAY } = {}) {
  await page.addInitScript(({ help, storage, intros }) => {
    if (sessionStorage.getItem("seeded")) return; // only before the first load
    sessionStorage.setItem("seeded", "1");
    if (!help) {
      localStorage.setItem("logicPuzzles_helpSeen", "true");
      localStorage.setItem("logicPuzzles_introSeen", JSON.stringify(intros));
    }
    // Hints show their answer straight away, so tests can follow them one tap each; tests of the
    // two-step hint pass settings of their own.
    const all = { ...storage, settings: { twoStepHints: false, ...storage.settings } };
    for (const [key, value] of Object.entries(all)) localStorage.setItem(`logicPuzzles_${key}`, JSON.stringify(value));
  }, { help, storage, intros: ALL_INTROS });
  await page.clock.install({ time: new Date(`${day}T10:00:00`) });
  await page.goto("index.html");
  await expect(page.locator("body.is-ready")).toBeAttached();
}

export async function play(page, puzzleId, level = "easy") {
  await openLevels(page, puzzleId);
  await page.locator(`#level-overlay [data-level="${level}"]`).click();
  await page.locator("#level-play").click();
  await expect(page.locator("#game")).toBeVisible();
}

export const cells = (page) => page.locator("#board [data-index]");

/** Lights Out board read from the screen (1 = on). */
export async function readLights(page) {
  return cells(page).evaluateAll((buttons) => buttons.map((b) => (b.classList.contains("is-on") ? 1 : 0)));
}

/** Sliding Tiles board read from the screen (0 = gap). */
export async function readTiles(page) {
  return cells(page).evaluateAll((buttons) => buttons.map((b) => Number(b.textContent) || 0));
}

export async function tapCell(page, index) {
  await page.locator(`#board [data-index="${index}"]`).click();
}

export async function expectSolved(page, title) {
  await page.clock.runFor(2_700); // the result pop-up appears after the solve flourish
  await expect(page.locator("#result-overlay")).toBeVisible();
  await expect(page.locator("#result-title")).toHaveText(title);
}

/** Taps a puzzle's tile on Home, which opens its level panel. */
export async function openLevels(page, puzzleId) {
  await page.locator(`#puzzle-list [data-puzzle="${puzzleId}"]`).click();
  await expect(page.locator("#level-overlay")).toBeVisible();
}
