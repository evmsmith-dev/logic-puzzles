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
