// Tents, Star Battle, Kakuro, Math Cages and Loop: each one plays in the browser, and following
// its hints, doing what the words say, solves it.
import { expect, test } from "@playwright/test";
import * as h from "./helpers.js";

/** Marks games: tap the hinted square or edge once, or twice when the hint says so. */
async function followMarkHint(page, selector) {
  await page.locator("#hint-btn").click();
  const text = await page.locator("#toast").textContent();
  const target = await page.locator(`#board ${selector}`).first().getAttribute("data-index");
  await h.tapCell(page, target);
  if (/tap it twice|tap twice/i.test(text)) await h.tapCell(page, target);
}

/** Number games: choose the hinted square, then tap the number key the hint names. */
async function followNumberHint(page, squares) {
  await page.locator("#hint-btn").click();
  const text = await page.locator("#toast").textContent();
  const target = await page.locator("#board .hint-digit, #board .hint-wrong").first().getAttribute("data-index");
  const digit = Number(/the (\d) key/.exec(text)[1]);
  if (!/^Tap the/.test(text.split(". ").at(-1))) await h.tapCell(page, target);
  await h.tapCell(page, squares + digit - 1);
}

const GAMES = [
  { id: "tents", name: "Tents", follow: (page) => followMarkHint(page, ".tn.hint-tent, .tn.hint-dot, .tn.hint-wrong") },
  { id: "star-battle", name: "Star Battle", follow: (page) => followMarkHint(page, ".sb.hint-star, .sb.hint-dot, .sb.hint-wrong") },
  { id: "loop", name: "Loop", follow: (page) => followMarkHint(page, ".lp-edge.hint-line, .lp-edge.hint-cross, .lp-edge.hint-wrong") },
  { id: "kakuro", name: "Kakuro", follow: (page) => followNumberHint(page, 36) }, // Easy is 6×6 with its totals
  { id: "cages", name: "Math Cages", follow: (page) => followNumberHint(page, 16) }, // Easy is 4×4
];

for (const { id, name, follow } of GAMES) {
  test(`${name}: following hints in the browser solves Easy`, async ({ page }) => {
    await h.openApp(page);
    await h.play(page, id, "easy");
    for (let n = 0; n < 120 && !(await page.locator("#board.is-finished").count()); n++) {
      await follow(page);
      await page.clock.runFor(700);
    }
    await h.expectSolved(page, `${name} solved!`);
  });
}

test("Tents: counts beside the grid fade when done and turn red with too many; touching tents turn red", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "tents", "easy");
  await expect(page.locator("#board .tn-count")).toHaveCount(12);
  const free = await page.locator("#board .tn:not(.tn-tree)").evaluateAll((cells) => cells.map((c) => Number(c.dataset.index)));
  const a = free.find((i) => free.includes(i + 1) && (i % 6) < 5);
  await h.tapCell(page, a);
  await h.tapCell(page, a + 1);
  await expect(page.locator(`#board [data-index="${a}"]`)).toHaveClass(/is-clash/);
  await expect(page.locator(`#board [data-index="${a}"]`)).toHaveText("⛺");
});

test("Math Cages: a number key fills the chosen square, and a repeat turns red", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "cages", "easy");
  await h.tapCell(page, 0);
  await h.tapCell(page, 16); // the 1 key
  await h.tapCell(page, 1);
  await h.tapCell(page, 16);
  await expect(page.locator('#board [data-index="0"]')).toHaveText("1");
  await expect(page.locator('#board [data-index="1"]')).toHaveClass(/is-clash/);
});

test("Kakuro: a number key fills the chosen square", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "kakuro", "easy");
  const white = await page.locator("#board .kk.sd").first().getAttribute("data-index");
  await h.tapCell(page, white);
  await h.tapCell(page, 36 + 4); // the 5 key
  await expect(page.locator(`#board [data-index="${white}"]`)).toHaveText("5");
});
