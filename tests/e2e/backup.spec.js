import { expect, test } from "@playwright/test";
import * as h from "./helpers.js";

const stats = { sudoku: { easy: { solved: 4, bestTime: 95, bestMoves: null } } };
const trophies = { "streak-7": "2026-10-20" };

/** Opens Settings, then Back up or restore. */
async function openBackup(page) {
  await page.locator("#settings-btn").click();
  await page.locator("#backup-setting").click();
  await expect(page.locator("#backup-overlay")).toBeVisible();
}

test("a backup code copied on one device restores the progress on another", async ({ page, browser }) => {
  await h.openApp(page, { storage: { stats, trophies } });
  await page.evaluate(() => {
    navigator.clipboard.writeText = async (text) => { window.copied = text; };
  });
  await openBackup(page);
  await page.locator("#backup-copy").click();
  await expect(page.locator("#backup-status")).toHaveText(/Copied/);
  const code = await page.evaluate(() => window.copied);
  expect(code).toMatch(/^LP1:/);

  // A fresh device with nothing saved.
  const other = await browser.newPage();
  await h.openApp(other);
  await expect(other.locator("#star-total")).toHaveText(/^0 of/);
  await openBackup(other);
  await other.locator("#backup-input").fill("not a code");
  await other.locator("#backup-restore").click();
  await expect(other.locator("#backup-restore-status")).toHaveText(/isn't a Logic Puzzles backup/);
  await other.locator("#backup-input").fill(code);
  await other.locator("#backup-restore").click();
  await expect(other.locator("#confirm-overlay")).toContainText("4 puzzles solved, 1 trophy");
  await other.locator("#confirm-ok").click();
  await expect(other.locator("body.is-ready")).toBeAttached();
  await expect(other.locator("#star-total")).toHaveText(/^1 of/);
  expect(await other.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_trophies")))).toEqual(trophies);
  await other.close();
});

test("without a clipboard the code is put in the box to copy by hand", async ({ page }) => {
  await h.openApp(page, { storage: { stats } });
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error("blocked"); };
  });
  await openBackup(page);
  await page.locator("#backup-copy").click();
  await expect(page.locator("#backup-status")).toHaveText(/Copy the code from the box/);
  await expect(page.locator("#backup-input")).toHaveValue(/^LP1:/);
});
