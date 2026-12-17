import { expect, test } from "@playwright/test";
import { createQueens } from "../../src/puzzles/queens.js";
import { createNonogram } from "../../src/puzzles/nonogram.js";
import { createCode } from "../../src/puzzles/codebreaker.js";
import { createMinesweeper } from "../../src/puzzles/minesweeper.js";
import { createZip } from "../../src/puzzles/zip.js";
import { PUZZLES, dailyRotation, fifthDailyRotation, firstDailyRotation, fourthDailyRotation, secondDailyRotation, sudokuKeys, thirdDailyRotation } from "../../src/puzzles/index.js";
import { createBridges } from "../../src/puzzles/bridges.js";
import { createSudoku } from "../../src/puzzles/sudoku.js";
import { createBinary } from "../../src/puzzles/binary.js";
import { createLightUp } from "../../src/puzzles/light-up.js";
import { solve as solveLights } from "../../src/puzzles/lights-out.js";
import * as h from "./helpers.js";

/** Records vibration patterns and sound activity in window.feel. */
async function recordFeel(page) {
  await page.addInitScript(() => {
    window.feel = { vibrations: [], oscillators: 0, contexts: 0 };
    Object.defineProperty(navigator, "vibrate", { value: (pattern) => { window.feel.vibrations.push(pattern); return true; }, configurable: true });
    const Real = window.AudioContext;
    if (Real) {
      window.AudioContext = class extends Real {
        constructor(...args) {
          super(...args);
          window.feel.contexts++;
        }
        createOscillator() {
          window.feel.oscillators++;
          return super.createOscillator();
        }
      };
    }
  });
}
const feel = (page) => page.evaluate(() => window.feel);

async function openSettings(page) {
  await page.locator("#settings-btn").click();
  await expect(page.locator("#settings-overlay")).toBeVisible();
}

async function closeSettings(page) {
  await page.locator("#settings-overlay .overlay-close").click();
  await expect(page.locator("#settings-overlay")).toBeHidden();
}

test("moves vibrate and make sounds; a win has its own feel; Vibration off stops it", async ({ page }) => {
  await recordFeel(page);
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  const taps = solveLights(await h.readLights(page), 4);
  await h.tapCell(page, taps[0]);
  let f = await feel(page);
  expect(f.vibrations).toEqual([8]);
  expect(f.contexts).toBe(1);
  expect(f.oscillators).toBeGreaterThan(0);
  for (const cell of taps.slice(1)) await h.tapCell(page, cell);
  f = await feel(page);
  expect(f.vibrations.at(-1)).toEqual([20, 60, 40]);

  await page.locator("#result-secondary").click(); // Home
  await openSettings(page);
  await page.locator("#set-vibration").uncheck();
  await closeSettings(page);
  const before = (await feel(page)).vibrations.length;
  await h.play(page, "lights-out", "easy");
  await h.tapCell(page, 0);
  expect((await feel(page)).vibrations.length).toBe(before);
});

test("with sound effects and music both off, no audio starts", async ({ page }) => {
  await recordFeel(page);
  await h.openApp(page, { storage: { settings: { sound: false, music: false } } });
  await h.play(page, "lights-out", "easy");
  await h.tapCell(page, 0);
  expect((await feel(page)).contexts).toBe(0);
});

test("music plays during a game when switched on, with its own volume", async ({ page }) => {
  await recordFeel(page);
  await h.openApp(page);
  await openSettings(page);
  await expect(page.locator("#set-music")).not.toBeChecked(); // off by default
  await expect(page.locator("#music-volume-row")).toBeHidden();
  await expect(page.locator("#music-style-row")).toBeHidden();
  await page.locator("#set-music").check();
  await expect(page.locator("#music-volume-row")).toBeVisible();
  await expect(page.locator('[data-music-style="mix"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-music-style="marimba"]').click();
  await expect(page.locator('[data-music-style="marimba"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#set-music-volume").fill("60");
  await closeSettings(page);
  await h.play(page, "queens", "easy");
  await page.clock.runFor(1_000);
  expect((await feel(page)).oscillators).toBeGreaterThan(2); // the first chord
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_settings")));
  expect(saved).toMatchObject({ music: true, musicVolume: 0.6, musicStyle: "marimba" });
});

test("Peg Jump ending with pegs left feels neutral, not like losing", async ({ page }) => {
  await recordFeel(page);
  await h.openApp(page);
  await h.play(page, "peg-jump", "easy");
  for (let i = 0; i < 13; i++) {
    const moved = await page.evaluate(() => {
      const cell = (i) => document.querySelector(`#board [data-index="${i}"]`);
      for (let i = 0; i < 15; i++) {
        if (!cell(i).classList.contains("has-peg")) continue;
        cell(i).click();
        const target = document.querySelector("#board .is-target");
        if (target) {
          target.click();
          return true;
        }
        cell(i).click();
      }
      return false;
    });
    if (!moved) break;
  }
  const left = Number(await page.locator("#game-moves").textContent());
  test.skip(left === 1, "random jumps happened to solve it");
  const f = await feel(page);
  expect(f.vibrations).toContain(12); // pegs landing
  expect(f.vibrations.at(-1)).toBe(20);
  expect(f.vibrations).not.toContainEqual([60, 40, 60]);
  await page.clock.runFor(900);
  await page.locator("#result-secondary").click(); // Start over
  await page.locator("#game-back-btn").click();
  await expect(page.locator('[data-puzzle="peg-jump"]')).toHaveAttribute("aria-label", new RegExp(`Best finish: ${left} pegs`));
  await expect(page.locator('[data-puzzle="peg-jump"] .tile-stars .is-on')).toHaveCount(0); // pegs left over isn't a solve
});

test("a jumping peg hops and the jumped peg pops off when motion is allowed", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    window.animations = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      window.animations++;
      return animate.apply(this, args);
    };
  });
  await h.openApp(page);
  await h.play(page, "peg-jump", "easy");
  await page.locator("#hint-btn").click();
  const cells = await page.locator("#board .is-hint").evaluateAll((list) => list.map((c) => ({ i: Number(c.dataset.index), peg: c.classList.contains("has-peg") })));
  await h.tapCell(page, cells.find((c) => c.peg).i);
  await h.tapCell(page, cells.find((c) => !c.peg).i);
  expect(await page.evaluate(() => window.animations)).toBe(2); // the hop and the jumped peg popping off
});

test("the board is updated in place, so squares keep their focus", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  await page.locator('#board [data-index="5"]').focus();
  await page.evaluate(() => { window.cell5 = document.querySelector('#board [data-index="5"]'); });
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.cell5 === document.querySelector('#board [data-index="5"]'))).toBe(true);
  expect(await page.evaluate(() => document.activeElement === window.cell5)).toBe(true);
  await expect(page.locator("#game-moves")).toHaveText("1");
});

test("a hint is outlined and its message stays until the next move; Queens hints explain why", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" }); // tests normally turn motion off
  await h.openApp(page);
  await h.play(page, "queens", "easy");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#board .is-hint")).toHaveCount(1);
  // A steady orange outline, like every other game's, so it never fades out on a yellow region.
  await expect(page.locator("#board .is-hint")).toHaveCSS("outline-color", "rgb(255, 109, 0)");
  await expect(page.locator("#board .is-hint")).toHaveCSS("animation-name", "none");
  await expect(page.locator("#toast")).toContainText("has only one place left");
  await page.clock.runFor(6_000);
  await expect(page.locator("#toast")).toHaveClass(/is-visible/);
  const hinted = Number(await page.locator("#board .is-hint").getAttribute("data-index"));
  await h.tapCell(page, hinted);
  await expect(page.locator("#toast")).not.toHaveClass(/is-visible/);
});

test("Queens: dragging marks ✕ on every square passed, and one undo takes the drag back", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "queens", "easy");
  const center = async (i) => {
    const box = await page.locator(`#board [data-index="${i}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await center(0)));
  await page.mouse.down();
  for (const i of [1, 2, 3]) await page.mouse.move(...(await center(i)), { steps: 4 });
  await page.mouse.up();
  for (const i of [0, 1, 2, 3]) await expect(page.locator(`#board [data-index="${i}"]`)).toHaveText("✕");
  await expect(page.locator('#board [data-index="4"]')).toHaveText("");
  await page.locator("#undo-btn").click();
  for (const i of [0, 1, 2, 3]) await expect(page.locator(`#board [data-index="${i}"]`)).toHaveText("");
});

test("Queens: letting go of the mouse off the board ends the drag", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "queens", "easy");
  const center = async (i) => {
    const box = await page.locator(`#board [data-index="${i}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await center(0)));
  await page.mouse.down();
  await page.mouse.move(...(await center(1)), { steps: 4 });
  await page.mouse.move(5, 5, { steps: 4 }); // off the board
  await page.mouse.up();
  for (const i of [20, 21]) await page.mouse.move(...(await center(i)), { steps: 4 }); // just hovering
  await expect(page.locator('#board [data-index="1"]')).toHaveText("✕");
  await expect(page.locator('#board [data-index="20"]')).toHaveText("");
  await expect(page.locator('#board [data-index="21"]')).toHaveText("");
});

test("a hint message goes away on Restart and New puzzle", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "queens", "easy");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#toast")).toHaveClass(/is-visible/);
  await page.locator("#restart-btn").click();
  await expect(page.locator("#toast")).not.toHaveClass(/is-visible/);
  await page.locator("#hint-btn").click();
  await page.locator("#new-btn").click();
  await expect(page.locator("#toast")).not.toHaveClass(/is-visible/);
});

test("the clock stays stopped while a puzzle's first-time rules are open, even after switching apps", async ({ page }) => {
  await h.openApp(page, { help: true });
  await h.play(page, "lights-out", "easy");
  await expect(page.locator("#help-overlay")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.runFor(5_000);
  await expect(page.locator("#game-time")).toHaveText("0:00");
});

test("Queens settings: auto-✕ and region letters", async ({ page }) => {
  await h.openApp(page);
  await openSettings(page);
  await page.locator("#set-auto-cross").check();
  await page.locator("#set-region-letters").check();
  await closeSettings(page);
  await h.play(page, "queens", "easy");
  await expect(page.locator("#board [data-letter]")).toHaveCount(6);
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { answer } = createQueens("easy", seed);
  await h.tapCell(page, answer[0]);
  expect(await page.locator("#board .is-auto").count()).toBeGreaterThan(5);
  await expect(page.locator(`#board [data-index="${answer[0]}"]`)).toHaveAttribute("aria-label", /region [A-F]/);
});

test("relaxed mode hides the timer, and larger text makes text bigger", async ({ page }) => {
  await h.openApp(page);
  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const normal = await size();
  await openSettings(page);
  await page.locator("#set-relaxed").check();
  await page.locator("#set-large-text").check();
  await closeSettings(page);
  expect(await size()).toBeGreaterThan(normal);
  await h.play(page, "lights-out", "easy");
  await expect(page.locator("#game-time-item")).toBeHidden();
  const taps = solveLights(await h.readLights(page), 4);
  for (const cell of taps) await h.tapCell(page, cell);
  await h.expectSolved(page, "Lights Out solved!");
  await expect(page.locator("#result-stats")).not.toContainText("Time");
});

test("the daily share includes a link to the game", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.share = async ({ text }) => { window.shared = text; };
  });
  const done = { time: 60_000, moves: 10 };
  const daily = { [h.TODAY]: Object.fromEntries(dailyRotation(h.TODAY).map((p) => [p.id, done])) };
  await h.openApp(page, { storage: { daily } });
  await page.locator("#daily-share-btn").click();
  const text = await page.evaluate(() => window.shared);
  expect(text).toContain("Play free: http");
  expect(text).not.toContain("index.html");
});

test("a streak freeze saves a missed day and shows on Home", async ({ page }) => {
  const done = { time: 1 };
  const all = { "lights-out": done, "sliding-tiles": done, minesweeper: done, queens: done };
  // Oct 24–30: 7 days earn a freeze; Oct 31 missed; Nov 1–2 done. Today is Nov 3.
  const days = ["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-11-01", "2026-11-02"];
  await h.openApp(page, { storage: { daily: Object.fromEntries(days.map((day) => [day, all])), firstSeen: { queens: "2026-10-01" } } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 9-day streak");
  // With the missed day done too, the freeze is still in hand.
  await page.evaluate(() => {
    const daily = JSON.parse(localStorage.getItem("logicPuzzles_daily"));
    daily["2026-10-31"] = daily["2026-10-30"];
    localStorage.setItem("logicPuzzles_daily", JSON.stringify(daily));
  });
  await page.reload();
  await expect(page.locator("#daily-streak")).toHaveText("🔥 10-day streak · 🧊 1 freeze");
});

test.describe("on a narrow phone", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test("Minesweeper Hard keeps squares big enough to tap and scrolls instead", async ({ page }) => {
    await h.openApp(page);
    await h.play(page, "minesweeper", "hard");
    const width = await page.locator('#board [data-index="0"]').evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeGreaterThanOrEqual(34);
    await expect(page.locator("#board-area")).toHaveClass(/is-scrolling/);
  });
});

test("Hard hints: Sliding Tiles has one, and a hint's message never covers its glowing squares", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "sliding-tiles", "hard");
  await expect(page.locator("#hint-btn")).toBeVisible();
  await page.locator("#hint-btn").click();
  await expect(page.locator("#board .is-hint")).toHaveCount(1);
  await expect(page.locator("#toast")).toContainText("into place");

  await page.locator("#game-back-btn").click();
  await h.openLevels(page, "minesweeper");
  await page.locator('#level-overlay [data-level="hard"]').click();
  await page.locator("#level-play").click();
  await expect(page.locator("#game")).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.locator("#hint-btn").click();
    await page.clock.runFor(400);
    const toast = await page.locator("#toast").evaluate((el) => el.getBoundingClientRect().toJSON());
    const cells = await page.locator("#board .is-hint").evaluateAll((list) => list.map((el) => el.getBoundingClientRect().toJSON()));
    expect(cells.length).toBeGreaterThan(0);
    for (const box of cells) {
      const overlap = box.bottom > toast.top && box.top < toast.bottom && box.right > toast.left && box.left < toast.right;
      expect(overlap, "message covers a glowing square").toBe(false);
    }
    // Dig the hinted square and go again.
    await page.locator("#board .is-hint").first().click();
  }
});

test("Lights Out: the hint shows on a lit square too, not just a dark one", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await h.openApp(page);
  await h.play(page, "lights-out", "hard");
  for (const wantLit of [true, false]) {
    for (let i = 0; i < 30; i++) {
      await page.locator("#hint-btn").click();
      if ((await page.locator("#board .is-hint").evaluate((el) => el.classList.contains("is-on"))) === wantLit) break;
      await page.locator("#board .is-hint").click();
    }
    const look = await page.locator("#board .is-hint").evaluate((el) => {
      const cell = getComputedStyle(el);
      const ring = getComputedStyle(el, "::after");
      return { lit: el.classList.contains("is-on"), outline: cell.outlineColor, background: cell.backgroundColor, ring: ring.borderTopColor, ringShown: ring.content !== "none" };
    });
    expect(look.lit).toBe(wantLit);
    expect(look.ringShown).toBe(true);
    expect(look.outline).not.toBe(look.background);
    expect(look.ring).not.toBe(look.background);
    await page.locator("#board .is-hint").click();
  }
});

// ---------- Nonogram ----------

/** The Nonogram being played, rebuilt from its saved seed. */
async function currentNonogram(page) {
  const { level, seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  return createNonogram(level, seed);
}

test("Nonogram: clues show, lines fade when they match, and filling the picture solves it", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "nonogram", "easy");
  await expect(h.cells(page)).toHaveCount(25);
  await expect(page.locator("#board .clue")).toHaveCount(10);
  const puzzle = await currentNonogram(page);
  await expect(page.locator("#board .clue-row").first()).toHaveText(puzzle.clues.rows[0].join("") || "0");
  // Fill row 1 and its clue fades.
  const row1 = [0, 1, 2, 3, 4].filter((c) => puzzle.solution[c]);
  for (const cell of row1) await h.tapCell(page, cell);
  if (row1.length) await expect(page.locator("#board .clue-row").first()).toHaveClass(/is-done/);
  // A tap cycles: filled → ✕ → empty.
  const empty = puzzle.solution.findIndex((v, i) => !v && i >= 5);
  await h.tapCell(page, empty);
  await expect(page.locator(`#board [data-index="${empty}"]`)).toHaveClass(/is-filled/);
  await h.tapCell(page, empty);
  await expect(page.locator(`#board [data-index="${empty}"]`)).toHaveText("✕");
  for (const [i, v] of puzzle.solution.entries()) if (v && i >= 5) await h.tapCell(page, i);
  await h.expectSolved(page, "Nonogram solved!");
  if (puzzle.name) await expect(page.locator("#result-text")).toContainText(`You drew ${puzzle.name}`);
});

test("Nonogram: dragging fills a line of squares in one undo step", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "nonogram", "medium");
  const center = async (i) => {
    const box = await page.locator(`#board [data-index="${i}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await center(8)));
  await page.mouse.down();
  for (const i of [9, 10, 11]) await page.mouse.move(...(await center(i)), { steps: 3 });
  await page.mouse.up();
  for (const i of [8, 9, 10, 11]) await expect(page.locator(`#board [data-index="${i}"]`)).toHaveClass(/is-filled/);
  await page.locator("#undo-btn").click();
  for (const i of [8, 9, 10, 11]) await expect(page.locator(`#board [data-index="${i}"]`)).not.toHaveClass(/is-filled/);
});

for (const theme of ["light", "dark"]) test(`Nonogram (${theme} theme): hints are easy to see on empty and filled squares, and light up their clue`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  {
    await h.openApp(page, { storage: { theme } });
    await h.play(page, "nonogram", "hard");
    // On a fresh board the hint shows squares to fill, in one row or column, and its clue.
    await page.locator("#hint-btn").click();
    const hinted = page.locator("#board .nono.is-hint"); // the squares (the clue lights up separately)
    expect(await hinted.count()).toBeGreaterThan(0);
    await expect(page.locator("#board .clue.is-hint")).toHaveCount(1);
    await expect(page.locator("#toast")).toContainText(/Look at (row|column) \d+/);
    const looks = await hinted.evaluateAll((list) => list.map((el) => {
      const cell = getComputedStyle(el);
      const mark = getComputedStyle(el, "::after");
      return { outline: cell.outlineColor, width: cell.outlineWidth, background: cell.backgroundColor, mark: mark.content };
    }));
    for (const look of looks) {
      expect(look.outline).toBe("rgb(255, 109, 0)"); // orange, not the yellow used elsewhere
      expect(look.outline).not.toBe(look.background);
      expect(look.width).toBe("3px");
      expect(look.mark).not.toBe("none"); // a preview of what goes there
    }
    const clue = await page.locator("#board .clue.is-hint").evaluate((el) => {
      const style = getComputedStyle(el);
      return { background: style.backgroundColor, color: style.color };
    });
    expect(clue.background).not.toBe(clue.color);
    expect(clue.background).not.toBe("rgba(0, 0, 0, 0)");
    // A wrongly filled square is pointed out, and its outline shows against the dark fill.
    const puzzle = await currentNonogram(page);
    await page.locator("#game-back-btn").click();
    await page.evaluate((solution) => {
      const saved = JSON.parse(localStorage.getItem("logicPuzzles_current"));
      saved.state.marks[solution.findIndex((v) => !v)] = 1;
      localStorage.setItem("logicPuzzles_current", JSON.stringify(saved));
    }, puzzle.solution);
    await page.reload();
    await page.locator("#continue-btn").click();
    await page.locator("#hint-btn").click();
    await expect(page.locator("#toast")).toContainText("shouldn't be filled");
    const wrong = await page.locator("#board .nono.is-hint").evaluate((el) => ({
      filled: el.classList.contains("is-filled"), outline: getComputedStyle(el).outlineColor, background: getComputedStyle(el).backgroundColor,
    }));
    expect(wrong.filled).toBe(true);
    expect(wrong.outline).not.toBe(wrong.background);
  }
});

test("updating on a day the old four were already finished keeps that day (and the streak)", async ({ page }) => {
  // Before this update: no Nonogram yet, and today's old set (with Queens) already done.
  const four = { "lights-out": { time: 1 }, "sliding-tiles": { time: 1 }, minesweeper: { time: 1 }, queens: { time: 1 } };
  const daily = { "2026-10-31": four, "2026-11-01": four, "2026-11-02": four, [h.TODAY]: four };
  await h.openApp(page, { storage: { daily, firstSeen: { queens: "2026-10-01" } } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 4-day streak");
  await expect(page.locator("#daily-status")).toContainText("All done for today");
  await expect(page.locator("#daily-share-btn")).toBeVisible();
});

test("Nonogram: dragging from a ✕ marks empty squares ✕", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "nonogram", "medium");
  await h.tapCell(page, 8);
  await h.tapCell(page, 8); // filled → ✕
  await expect(page.locator('#board [data-index="8"]')).toHaveText("✕");
  const center = async (i) => {
    const box = await page.locator(`#board [data-index="${i}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await page.mouse.move(...(await center(8)));
  await page.mouse.down();
  for (const i of [9, 10]) await page.mouse.move(...(await center(i)), { steps: 3 });
  await page.mouse.up();
  for (const i of [8, 9, 10]) await expect(page.locator(`#board [data-index="${i}"]`)).toHaveText("✕");
});

test("Nonogram rules explain clues with examples, including that 1 1 isn't eleven", async ({ page }) => {
  await h.openApp(page, { help: true });
  await h.play(page, "nonogram", "easy");
  const rules = page.locator("#help-body");
  await expect(rules).toContainText("not eleven");
  await expect(rules.locator(".rule-clue")).toHaveCount(4);
  await expect(rules.locator(".rule-strip")).toHaveCount(4);
  // The two numbers of "1 1" are drawn apart, not run together.
  const gap = await rules.locator(".rule-clue").nth(1).evaluate((el) => {
    const [a, b] = el.querySelectorAll("b");
    return b.getBoundingClientRect().left - a.getBoundingClientRect().right;
  });
  expect(gap).toBeGreaterThan(5);
});

// ---------- Fitting the screen ----------

const SCREENS = { "small phone": [320, 568], phone: [412, 915], "phone sideways": [800, 360], "small phone sideways": [568, 320], "tablet sideways": [1024, 768] };
for (const [name, [width, height]] of Object.entries(SCREENS)) {
  test(`every puzzle fits a ${name} (${width}×${height}) with nothing cut off`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await h.openApp(page);
    for (const id of ["lights-out", "sliding-tiles", "minesweeper", "queens", "nonogram", "binary", "sudoku", "bridges", "peg-jump"]) {
      await h.play(page, id, "hard");
      const fit = await page.evaluate(() => {
        const off = [...document.querySelectorAll("#game .control:not([hidden]), #game .game-header, #game .game-status")]
          .some((el) => { const r = el.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < -1 || r.left < -1; });
        const area = document.getElementById("board-area").getBoundingClientRect();
        const board = document.getElementById("board").getBoundingClientRect();
        const cell = document.querySelector("#board [data-index]").getBoundingClientRect().width;
        // Peg Jump keeps a margin (--pad) around the holes for its wooden triangle.
        const pad = 2 * (parseFloat(getComputedStyle(document.getElementById("board")).getPropertyValue("--pad")) || 0);
        return { off, cell, fills: Math.max((board.width + pad) / area.width, (board.height + pad) / area.height) };
      });
      expect(fit.off, `${id}: controls on screen`).toBe(false);
      expect(fit.cell, `${id}: squares big enough to tap`).toBeGreaterThanOrEqual(22);
      expect(fit.fills, `${id}: board fills its space`).toBeGreaterThan(0.85);
      await page.locator("#game-back-btn").click();
    }
  });
}

test("held sideways, the controls sit beside the board and a tall Minesweeper board turns to fit", async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await h.openApp(page);
  await h.play(page, "minesweeper", "medium");
  const layout = await page.evaluate(() => ({
    controlsRight: document.querySelector(".game-controls").getBoundingClientRect().right,
    boardLeft: document.getElementById("board").getBoundingClientRect().left,
    turned: document.getElementById("board").dataset.turned,
    scrolling: document.getElementById("board-area").classList.contains("is-scrolling"),
  }));
  expect(layout.controlsRight).toBeLessThan(layout.boardLeft);
  expect(layout.turned).toBe("true");
  expect(layout.scrolling).toBe(false);
  // Turned back upright, it's 9 wide again.
  await page.setViewportSize({ width: 412, height: 915 });
  await expect(page.locator("#board")).not.toHaveAttribute("data-turned", "true");
});

// ---------- Code Breaker and Zip ----------

test("Code Breaker: tap colors, check, see the answer pegs, and crack the code", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "codebreaker", "easy");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const code = createCode("easy", seed);
  const palette = 8 * 4;
  const check = palette + 6;
  await expect(page.locator("#game-moves")).toHaveText("1/8");
  // A first guess with the code backwards: every color right, so 4 ○ (or some ● where it matches).
  for (const color of [...code].reverse()) await h.tapCell(page, palette + color);
  await h.tapCell(page, check);
  const exact = code.filter((c, i) => c === [...code].reverse()[i]).length;
  await expect(page.locator("#board .code-answer").first().locator("i.exact")).toHaveCount(exact);
  await expect(page.locator("#board .code-answer").first().locator("i.near")).toHaveCount(4 - exact);
  await expect(page.locator("#game-moves")).toHaveText("2/8");
  for (const color of code) await h.tapCell(page, palette + color);
  await h.tapCell(page, check);
  await h.expectSolved(page, "Code Breaker solved!");
  await expect(page.locator("#result-text")).toContainText("Cracked in 2 guesses");
});

for (const theme of ["light", "dark"]) test(`Code Breaker (${theme}): a hint previews pegs with an outline that shows on every color`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await h.openApp(page, { storage: { theme } });
  await h.play(page, "codebreaker", "medium");
  await page.locator("#hint-btn").click();
  // The hint's words sit in the empty rows under the guess, where they cover nothing.
  await expect(page.locator("#board .code-hint-text.is-visible")).toContainText("guess");
  await expect(page.locator("#toast")).not.toHaveClass(/is-visible/);
  const pegs = page.locator("#board .peg-slot.is-hint");
  await expect(pegs).toHaveCount(4);
  for (const look of await pegs.evaluateAll((list) => list.map((el) => ({ ghost: el.classList.contains("is-ghost"), outline: getComputedStyle(el).outlineColor, background: getComputedStyle(el).backgroundColor, symbol: el.textContent })))) {
    expect(look.ghost).toBe(true);
    expect(look.outline).toBe("rgb(255, 109, 0)");
    expect(look.outline).not.toBe(look.background);
    expect(look.symbol.length).toBeGreaterThan(0); // the color's symbol shows too
  }
});

test("Zip: drag the line through every square in order to solve it; tapping the line backs up", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "zip", "easy");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { solution, numbers } = createZip("easy", seed);
  await expect(page.locator("#board .zipc.has-num")).toHaveCount(Object.keys(numbers).length);
  await expect(page.locator("#game-moves")).toHaveText("1/25");
  const center = async (i) => {
    const box = await page.locator(`#board [data-index="${i}"]`).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  // Draw the first ten squares, then tap back on the fifth.
  await page.mouse.move(...(await center(solution[0])));
  await page.mouse.down();
  for (const cell of solution.slice(1, 10)) await page.mouse.move(...(await center(cell)), { steps: 3 });
  await page.mouse.up();
  await expect(page.locator("#game-moves")).toHaveText("10/25");
  await h.tapCell(page, solution[4]);
  await expect(page.locator("#game-moves")).toHaveText("5/25");
  await page.mouse.move(...(await center(solution[4])));
  await page.mouse.down();
  for (const cell of solution.slice(5)) await page.mouse.move(...(await center(cell)), { steps: 3 });
  await page.mouse.up();
  await h.expectSolved(page, "Zip solved!");
});

for (const theme of ["light", "dark"]) test(`Zip (${theme}): a hint shows the next square clearly, and a wrong turn says where to back up to`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await h.openApp(page, { storage: { theme } });
  await h.play(page, "zip", "medium");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { solution, size, numbers } = createZip("medium", seed);
  await page.locator("#hint-btn").click();
  await expect(page.locator("#toast")).toContainText("Go to the glowing square next.");
  const hinted = page.locator("#board .zipc.is-hint");
  await expect(hinted).toHaveAttribute("data-index", String(solution[1]));
  const look = await hinted.evaluate((el) => ({ outline: getComputedStyle(el).outlineColor, width: getComputedStyle(el).outlineWidth, dot: getComputedStyle(el, "::after").content }));
  expect(look.outline).toBe("rgb(255, 109, 0)");
  expect(look.width).toBe("3px");
  expect(look.dot).not.toBe("none");
  // Take a wrong first step, if there is one, and the hint says to back up.
  const start = solution[0];
  const wrong = [start - size, start + size, start - 1, start + 1].find((c) => c >= 0 && c < size * size && c !== solution[1] && Math.abs((c % size) - (start % size)) <= 1 && numbers[c] === undefined);
  if (wrong !== undefined) {
    await h.tapCell(page, wrong);
    await page.locator("#hint-btn").click();
    await expect(page.locator("#toast")).toContainText("wrong way");
    await expect(page.locator("#board .zipc.is-hint")).toHaveAttribute("data-index", String(start));
  }
});

test("after Light Up arrives, days from the four-of-ten rotation still count for the streak", async ({ page }) => {
  const done = { time: 1 };
  const setOn = (rotation, day) => Object.fromEntries(rotation(day).map((p) => [p.id, done]));
  const daily = { "2026-11-01": setOn(fifthDailyRotation, "2026-11-01"), "2026-11-02": setOn(fifthDailyRotation, "2026-11-02") };
  const firstSeen = { queens: "2026-10-01", nonogram: "2026-10-10", codebreaker: "2026-10-20", zip: "2026-10-20", binary: "2026-10-25", sudoku: "2026-10-28", bridges: "2026-10-30" };
  await h.openApp(page, { storage: { daily, firstSeen } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 2-day streak");
  for (const { id } of dailyRotation(h.TODAY)) await expect(page.locator(`[data-daily="${id}"]`)).toHaveCount(1);
});

test("after Bridges arrives, days from the four-of-nine rotation still count for the streak", async ({ page }) => {
  const done = { time: 1 };
  const setOn = (rotation, day) => Object.fromEntries(rotation(day).map((p) => [p.id, done]));
  const daily = { "2026-11-01": setOn(fourthDailyRotation, "2026-11-01"), "2026-11-02": setOn(fourthDailyRotation, "2026-11-02") };
  const firstSeen = { queens: "2026-10-01", nonogram: "2026-10-10", codebreaker: "2026-10-20", zip: "2026-10-20", binary: "2026-10-25", sudoku: "2026-10-28" };
  await h.openApp(page, { storage: { daily, firstSeen } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 2-day streak");
  for (const { id } of dailyRotation(h.TODAY)) await expect(page.locator(`[data-daily="${id}"]`)).toHaveCount(1);
});

test("after Sudoku arrives, days from the four-of-eight rotation still count for the streak", async ({ page }) => {
  const done = { time: 1 };
  const setOn = (rotation, day) => Object.fromEntries(rotation(day).map((p) => [p.id, done]));
  const daily = { "2026-11-01": setOn(thirdDailyRotation, "2026-11-01"), "2026-11-02": setOn(thirdDailyRotation, "2026-11-02") };
  const firstSeen = { queens: "2026-10-01", nonogram: "2026-10-10", codebreaker: "2026-10-20", zip: "2026-10-20", binary: "2026-10-25" };
  await h.openApp(page, { storage: { daily, firstSeen } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 2-day streak");
  for (const { id } of dailyRotation(h.TODAY)) await expect(page.locator(`[data-daily="${id}"]`)).toHaveCount(1);
});

test("after Binary Grid arrives, days from the four-of-seven rotation still count for the streak", async ({ page }) => {
  const done = { time: 1 };
  const setOn = (rotation, day) => Object.fromEntries(rotation(day).map((p) => [p.id, done]));
  const daily = { "2026-11-01": setOn(secondDailyRotation, "2026-11-01"), "2026-11-02": setOn(secondDailyRotation, "2026-11-02") };
  const firstSeen = { queens: "2026-10-01", nonogram: "2026-10-10", codebreaker: "2026-10-20", zip: "2026-10-20" };
  await h.openApp(page, { storage: { daily, firstSeen } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 2-day streak");
  // Today (the day Binary Grid first shows up) uses the new rotation.
  for (const { id } of dailyRotation(h.TODAY)) await expect(page.locator(`[data-daily="${id}"]`)).toHaveCount(1);
});

test("the daily set is today's four of seven, and days from the first rotation still count for the streak", async ({ page }) => {
  const done = { time: 1 };
  const setOn = (rotation, day) => Object.fromEntries(rotation(day).map((p) => [p.id, done]));
  const daily = { "2026-11-01": setOn(firstDailyRotation, "2026-11-01"), "2026-11-02": setOn(firstDailyRotation, "2026-11-02") };
  await h.openApp(page, { storage: { daily, firstSeen: { queens: "2026-10-01", nonogram: "2026-10-20" } } });
  await expect(page.locator("#daily-streak")).toHaveText("🔥 2-day streak");
  const today = dailyRotation(h.TODAY).map((p) => p.id);
  await expect(page.locator(".daily-item")).toHaveCount(4);
  for (const id of today) await expect(page.locator(`[data-daily="${id}"]`)).toHaveCount(1);
});

for (const [width, height] of [[568, 320], [740, 360]]) for (const id of ["minesweeper", "queens", "zip", "binary", "sudoku", "bridges", "light-up", "tents", "kakuro", "cages", "loop"]) test(`held sideways (${width}×${height}), ${id} hint messages never cover the buttons, the timer or a glowing square`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  {
    await h.openApp(page);
    await h.play(page, id, "hard");
    for (let k = 0; k < 3; k++) {
      await page.locator("#hint-btn").click();
      await page.clock.runFor(400);
      const covers = await page.evaluate(() => {
        const t = document.getElementById("toast").getBoundingClientRect();
        return [...document.querySelectorAll("#game .control:not([hidden]), #game .status-item, #board .is-hint")]
          .some((el) => { const r = el.getBoundingClientRect(); return r.bottom > t.top + 1 && r.top < t.bottom - 1 && r.right > t.left && r.left < t.right; });
      });
      expect(covers, `${id}: message covers something`).toBe(false);
      await page.locator("#board .cell.is-hint").first().click();
    }
  }
});

// The longest hint messages (a Bridges hint with a note in brackets) only just fit between the
// timer and the buttons on a small phone held sideways, and drawn before the font has loaded the
// text runs wider and taller. The message then gets smaller text instead of covering the buttons.
test("held sideways (568×320), a long Bridges hint drawn before the font loads still doesn't cover the buttons", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.route(/\.(woff2?|ttf|otf)$/, (route) => route.abort());
  const bridges = PUZZLES.find((p) => p.id === "bridges");
  const state = bridges.create("hard", "x1488");
  expect(bridges.hintText(state).length).toBeGreaterThan(140);
  const current = { puzzleId: "bridges", level: "hard", seed: "x1488", state, moves: 0, elapsed: 1000, hinted: false, daily: null, finished: false };
  await h.openApp(page, { storage: { current } });
  await page.locator("#continue-btn").click();
  // A wide stand-in font, the same on every machine (CI's fallback is wider than this machine's).
  await page.addStyleTag({ content: '.toast { font-family: "DejaVu Sans", sans-serif !important; }' });
  await page.locator("#hint-btn").click();
  await page.clock.runFor(400);
  const layout = await page.evaluate(() => {
    const t = document.getElementById("toast").getBoundingClientRect();
    const covered = [...document.querySelectorAll("#game .control:not([hidden]), #game .status-item")]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > t.top + 1 && r.top < t.bottom - 1 && r.right > t.left && r.left < t.right; })
      .map((el) => el.id || el.textContent);
    return { covered, fontSize: parseFloat(getComputedStyle(document.getElementById("toast")).fontSize) };
  });
  expect(layout.covered).toEqual([]);
  expect(layout.fontSize).toBeGreaterThanOrEqual(10); // still readable
});

// ---------- Home ----------

// The dots under the challenge cards push "How to play" just below the fold; every puzzle stays on the first screen.
for (const [width, height, maxScreens] of [[384, 832, 1.04], [360, 780, 1.08]]) test(`Home fits on one screen on a ${width}×${height} phone, with all 16 puzzles in a grid`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page, { storage: { stats: { "lights-out": { easy: { solved: 2, bestTime: 42_000, bestMoves: 5 } } } } });
  const layout = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll(".puzzle-tile")].map((t) => t.getBoundingClientRect());
    const daily = [...document.querySelectorAll(".daily-item")].map((t) => t.getBoundingClientRect());
    return {
      pageHeight: document.documentElement.scrollHeight / innerHeight,
      columns: new Set(tiles.map((t) => Math.round(t.left))).size,
      dailyRows: new Set(daily.map((t) => Math.round(t.top))).size,
      smallest: Math.min(...tiles.map((t) => t.height), ...daily.map((t) => t.height), document.querySelector("#daily-next-btn").getBoundingClientRect().height),
      firstTileTop: tiles[0].top / innerHeight,
      lastTileBottom: tiles.at(-1).bottom / innerHeight,
      helpBottom: document.querySelector("#help-btn").getBoundingClientRect().bottom / innerHeight,
    };
  });
  expect(layout.columns).toBe(4);
  expect(layout.dailyRows).toBe(1);
  expect(layout.smallest).toBeGreaterThanOrEqual(44); // big enough to tap
  expect(layout.firstTileTop).toBeLessThan(0.75); // puzzles start on the first screen
  expect(layout.lastTileBottom).toBeLessThanOrEqual(1); // and all of them fit on it
  expect(layout.pageHeight).toBeLessThan(maxScreens);
  await expect(page.locator('[data-puzzle="lights-out"]')).toHaveAttribute("aria-label", "Lights Out: 1 of 3 levels solved; Easy, Best 0:42");
});

// The smallest phone (568×320) scrolls a little to reach the last row of puzzles.
for (const [width, height, maxScreens] of [[832, 384, 1.01], [780, 360, 1.01], [568, 320, 1.6]]) test(`Home sideways on a ${width}×${height} phone puts Today beside the puzzles`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  const layout = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll(".puzzle-tile")].map((t) => t.getBoundingClientRect());
    const daily = [...document.querySelectorAll(".daily-item")].map((t) => t.getBoundingClientRect());
    const card = document.querySelector(".daily-card").getBoundingClientRect();
    return {
      pageHeight: document.documentElement.scrollHeight / innerHeight,
      dailyRows: new Set(daily.map((t) => Math.round(t.top))).size,
      smallest: Math.min(...tiles.map((t) => t.height), ...daily.map((t) => t.height)),
      beside: tiles.every((t) => t.left >= card.right),
      firstTileTop: tiles[0].top / innerHeight,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  expect(layout.overflow).toBeLessThanOrEqual(0); // nothing sticks out sideways (that would zoom the page out)
  expect(layout.dailyRows).toBe(1);
  expect(layout.beside).toBe(true);
  expect(layout.smallest).toBeGreaterThanOrEqual(48); // big enough to tap
  expect(layout.firstTileTop).toBeLessThan(0.5); // puzzles start at the top
  expect(layout.pageHeight).toBeLessThan(maxScreens);
});

test("Home's Today panel: a ring for progress, Play goes to the next unsolved daily, and the week shows finished days", async ({ page }) => {
  const [first, second] = dailyRotation(h.TODAY);
  const yesterday = "2026-11-02";
  const done = { time: 61_000, moves: 9 };
  const daily = {
    [yesterday]: Object.fromEntries(dailyRotation(yesterday).map((p) => [p.id, done])),
    [h.TODAY]: { [first.id]: done },
  };
  const firstSeen = Object.fromEntries(PUZZLES.filter((p) => p.addedLater).map((p) => [p.id, "2026-01-01"]));
  await h.openApp(page, { storage: { daily, firstSeen } });
  await expect(page.locator("#daily-count")).toContainText("1/4");
  await expect(page.locator("#daily-next-name")).toContainText(second.name);
  await expect(page.locator("#daily-next-name .game-icon svg")).toHaveCount(1);
  await expect(page.locator(`.daily-item[data-daily="${first.id}"]`)).toContainText("✓ 1:01");
  await expect(page.locator(`.daily-item[data-daily="${second.id}"]`)).toHaveClass(/is-next/);
  // Nov 3, 2026 is a Tuesday: Monday finished, Tuesday is today, the rest to come.
  await expect(page.locator("#daily-week .week-day")).toHaveCount(7);
  await expect(page.locator("#daily-week .week-day").nth(0)).toHaveClass(/is-done/);
  await expect(page.locator("#daily-week .week-day").nth(1)).toHaveClass(/is-today/);
  await expect(page.locator("#daily-week .week-day").nth(2)).toHaveClass(/is-future/);
  await expect(page.locator("#daily-streak")).toHaveText("🔥 1-day streak");
  await expect(page.locator("#daily-share-btn")).toBeHidden();
  await page.locator("#daily-next-btn").click();
  await expect(page.locator("#game")).toBeVisible();
  await expect(page.locator("#game-name")).toContainText(second.name);
  await expect(page.locator("#game-level")).toContainText("Daily");
});

test("Home tiles show a star per level solved, the total, and NEW on a recently added game until it's played", async ({ page }) => {
  const win = { solved: 1, bestTime: 30_000, bestMoves: 5 };
  const stats = { queens: { easy: win, hard: win }, sudoku: { medium: win } };
  await h.openApp(page, { storage: { stats }, day: "2026-12-12" });
  await expect(page.locator(".puzzle-tile")).toHaveCount(16);
  await expect(page.locator('[data-puzzle="queens"] .tile-stars .is-on')).toHaveCount(2);
  await expect(page.locator('[data-puzzle="queens"]')).toHaveAttribute("aria-label", /2 of 3 levels solved/);
  await expect(page.locator("#star-total")).toHaveText("3 of 48 ★");
  // Every tile has a picture of its board.
  await expect(page.locator(".puzzle-tile svg.tile-art")).toHaveCount(16);
  await expect(page.locator(".tile-new")).toHaveCount(1);
  await expect(page.locator('[data-puzzle="light-up"] .tile-new')).toHaveText("NEW");
});

test("the NEW mark goes once the game is played, and after a few weeks", async ({ page }) => {
  await h.openApp(page, { storage: { stats: { "light-up": { easy: { solved: 1, bestTime: 1, bestMoves: 1 } } } }, day: "2026-12-12" });
  await expect(page.locator(".tile-new")).toHaveCount(0);
  await page.evaluate(() => localStorage.removeItem("logicPuzzles_stats"));
  await page.clock.setSystemTime(new Date("2027-02-01T10:00:00"));
  await page.reload();
  await expect(page.locator(".tile-new")).toHaveCount(0); // weeks later it's no longer new
});

test("How to play and the level panel use each game's tile colour and board picture", async ({ page }) => {
  await h.openApp(page);
  await page.locator("#help-btn").click();
  await expect(page.locator("#guide-body .guide-row .game-icon svg.tile-art")).toHaveCount(16);
  // Every game name stays on one line beside its icon on an S26.
  await page.setViewportSize({ width: 384, height: 832 });
  const tallest = await page.evaluate(() => Math.max(...[...document.querySelectorAll("#guide-body .guide-text strong")].map((n) => n.getBoundingClientRect().height)));
  expect(tallest).toBeLessThan(30);
  await page.locator("#guide-overlay .overlay-close").click();
  await h.openLevels(page, "queens");
  await expect(page.locator("#level-emoji svg.tile-art")).toHaveCount(1);
  await page.locator("#level-rules").click();
  await expect(page.locator("#help-body .help-lead .game-icon svg.tile-art")).toHaveCount(1);
  await page.goBack();
  await h.openLevels(page, "queens");
  const [tile, icon] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('[data-puzzle="queens"]')).backgroundColor,
    getComputedStyle(document.querySelector("#level-emoji")).backgroundColor,
  ]);
  expect(icon).toBe(tile);
});

test("the level panel shows each level's best, remembers the choice, and plays it", async ({ page }) => {
  await h.openApp(page, { storage: { stats: { queens: { medium: { solved: 3, bestTime: 95_000, bestMoves: 20 } } } } });
  await h.openLevels(page, "queens");
  await expect(page.locator("#level-title")).toHaveText("Queens");
  await expect(page.locator("#level-overlay .level-choice")).toHaveCount(3);
  await expect(page.locator('#level-overlay [data-level="easy"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#level-overlay [data-level="medium"] .level-best')).toHaveText("Best 1:35 · 3 solved");
  await page.locator('#level-overlay [data-level="medium"]').click();
  await expect(page.locator("#level-play")).toHaveText("Play Medium");
  await expect(page.locator('[data-puzzle="queens"]')).toHaveAttribute("aria-label", /Medium, Best 1:35/);
  await page.locator("#level-play").click();
  await expect(page.locator("#game")).toBeVisible();
  await expect(page.locator("#game-level")).toContainText("Medium");
  // Back closes nothing extra: one Back from the game returns Home.
  await page.goBack();
  await expect(page.locator("#home")).toBeVisible();
  await expect(page.locator("#level-overlay")).toBeHidden();
});

test("the level panel closes with ✕, the backdrop, or the phone's Back, and How to play opens the rules", async ({ page }) => {
  await h.openApp(page);
  await h.openLevels(page, "zip");
  await page.locator("#level-overlay .overlay-close").click();
  await expect(page.locator("#level-overlay")).toBeHidden();
  await h.openLevels(page, "zip");
  await page.goBack();
  await expect(page.locator("#level-overlay")).toBeHidden();
  await expect(page.locator("#home")).toBeVisible();
  await h.openLevels(page, "zip");
  await page.locator("#level-rules").click();
  await expect(page.locator("#help-overlay")).toBeVisible();
  await expect(page.locator("#level-overlay")).toBeHidden();
  await expect(page.locator("#help-title")).toHaveText("How to play Zip");
});

test("Zip: reaching the last number with squares left marks the empty squares and says so", async ({ page }) => {
  const numbers = { 16: 1, 5: 2, 24: 3, 13: 4, 18: 5, 7: 6, 9: 7, 4: 8 };
  const solution = [16, 11, 6, 1, 0, 5, 10, 15, 20, 21, 22, 23, 24, 19, 14, 13, 18, 17, 12, 7, 2, 3, 8, 9, 4];
  const path = [16, 11, 6, 5, 10, 15, 20, 21, 22, 23, 24, 19, 14, 13, 18, 17, 12, 7, 8, 9];
  const current = { puzzleId: "zip", level: "easy", seed: "x", state: { size: 5, numbers, solution, path, history: [] }, moves: 5, elapsed: 1000, hinted: false, daily: null, finished: false };
  await h.openApp(page, { storage: { current } });
  await page.locator("#continue-btn").click();
  await expect(page.locator("#board .zipc.is-missed")).toHaveCount(0);
  await h.tapCell(page, 4); // onto 8
  await expect(page.locator("#board .zipc.is-missed")).toHaveCount(4);
  await expect(page.locator("#toast")).toContainText("4 are still empty");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#toast")).toContainText("missed 4 squares");
  await expect(page.locator("#board .zipc.is-hint")).toHaveAttribute("data-index", "6");
  // Backing up clears the marks.
  await h.tapCell(page, 6);
  await expect(page.locator("#board .zipc.is-missed")).toHaveCount(0);
});

for (const [width, height] of [[667, 375], [568, 320], [844, 390]]) for (const level of ["easy", "hard"]) test(`Code Breaker ${level} held sideways (${width}×${height}) fits: colors and Check sit beside the guesses, no scrolling`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await h.play(page, "codebreaker", level);
  await expect(page.locator("#board")).toHaveAttribute("data-wide", "true");
  const fit = await page.evaluate(() => {
    const area = document.getElementById("board-area");
    const inView = [...document.querySelectorAll("#board .peg-pick, #board .code-check")].every((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
    });
    const guesses = document.querySelector("#board .peg-slot").getBoundingClientRect();
    const colors = document.querySelector("#board .peg-pick").getBoundingClientRect();
    return { scrolls: area.classList.contains("is-scrolling"), inView, beside: colors.left > guesses.right, cell: parseFloat(getComputedStyle(document.getElementById("board")).getPropertyValue("--cell")) };
  });
  expect(fit.scrolls).toBe(false);
  expect(fit.inView).toBe(true);
  expect(fit.beside).toBe(true);
  expect(fit.cell).toBeGreaterThanOrEqual(24);
  // Turning back upright puts the colors under the guesses again.
  await page.setViewportSize({ width: height, height: width });
  await expect(page.locator("#board")).not.toHaveAttribute("data-wide", "true");
});

test("Code Breaker: a hint's words never block taps on the colors", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await h.openApp(page);
  await h.play(page, "codebreaker", "easy");
  const pegs = 4;
  const palette = 8 * pegs;
  // Make guesses until the hint has to share the board with only a few empty rows.
  for (let g = 0; g < 5; g++) {
    for (let c = 0; c < pegs; c++) await h.tapCell(page, palette + ((g + c) % 6));
    await h.tapCell(page, palette + 6);
    if (await page.locator("#board.is-finished").count()) return; // cracked by luck
  }
  await page.locator("#hint-btn").click();
  await page.clock.runFor(400);
  const blocked = await page.evaluate((palette) => [...document.querySelectorAll("#board .peg-pick")].filter((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !el.contains(hit);
  }).length, palette);
  expect(blocked).toBe(0);
});

// ---------- How to play ----------

for (const [width, height, screens] of [[384, 832, 1.0], [360, 780, 1.15]]) test(`How to play for every game fits about one screen on a ${width}×${height} phone`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await page.locator("#help-btn").click();
  await expect(page.locator("#guide-overlay")).toBeVisible();
  await expect(page.locator("#guide-body .guide-row")).toHaveCount(16);
  await expect(page.locator("#guide-body")).toContainText("streak");
  await expect(page.locator("#guide-body .guide-list ul")).toHaveCount(0); // no rules until a game is picked
  const [scroll, view] = await page.locator("#guide-body").evaluate((el) => [el.scrollHeight, el.clientHeight]);
  expect(scroll / view).toBeLessThanOrEqual(screens + 0.01);
});

test("How to play: a game opens its rules; Back returns to the list, ✕ closes everything, and the ✕ stays in view", async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 832 });
  await h.openApp(page);
  await page.locator("#help-btn").click();
  await page.locator('[data-rules="nonogram"]').click();
  await expect(page.locator("#help-title")).toHaveText("How to play Nonogram");
  await expect(page.locator("#help-back")).toBeVisible();
  await expect(page.locator("#guide-overlay .overlay-card")).toBeHidden(); // the list is out of sight underneath
  // Scrolling the long rules leaves the title and ✕ in place.
  await page.locator("#help-body").evaluate((el) => (el.scrollTop = el.scrollHeight));
  const close = await page.locator("#help-overlay .overlay-close").boundingBox();
  expect(close.y).toBeGreaterThanOrEqual(0);
  await expect(page.locator("#help-title")).toBeInViewport();
  // The phone's Back goes back to the list, with the game it came from focused.
  await page.goBack();
  await expect(page.locator("#help-overlay")).toBeHidden();
  await expect(page.locator("#guide-overlay .overlay-card")).toBeVisible();
  await expect(page.locator('[data-rules="nonogram"]')).toBeFocused();
  // "‹ All games" does the same.
  await page.locator('[data-rules="zip"]').click();
  await page.locator("#help-back").click();
  await expect(page.locator("#guide-overlay .overlay-card")).toBeVisible();
  // ✕ on a game's rules closes the list too.
  await page.locator('[data-rules="queens"]').click();
  await page.locator("#help-overlay .overlay-close").click();
  await expect(page.locator("#help-overlay")).toBeHidden();
  await expect(page.locator("#guide-overlay")).toBeHidden();
  await expect(page.locator("#home")).toBeVisible();
  // Back again stays on Home (nothing left open), and the list opens fresh.
  await page.locator("#help-btn").click();
  await page.goBack();
  await expect(page.locator("#guide-overlay")).toBeHidden();
  await expect(page.locator("#home")).toBeVisible();
});

test("a game's own rules (the ? button) have no back button and close straight back to the game", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "queens");
  await page.locator("#game-help-btn").click();
  await expect(page.locator("#help-title")).toHaveText("How to play Queens");
  await expect(page.locator("#help-back")).toBeHidden();
  await page.locator("#help-overlay .overlay-close").click();
  await expect(page.locator("#help-overlay")).toBeHidden();
  await expect(page.locator("#game")).toBeVisible();
});

test("Nonogram row clues take only the room their numbers need, and never spill past it", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await h.openApp(page);
  for (const level of ["easy", "medium", "hard"]) {
    await h.play(page, "nonogram", level);
    for (let i = 0; i < 10; i++) {
      const { spill, spare } = await page.evaluate(() => {
        const rows = [...document.querySelectorAll("#board .clue-row")];
        const used = (c) => c.lastElementChild.getBoundingClientRect().right - c.firstElementChild.getBoundingClientRect().left;
        return {
          spill: rows.filter((c) => c.firstElementChild.getBoundingClientRect().left < c.getBoundingClientRect().left - 0.5).map((c) => c.textContent),
          spare: Math.min(...rows.map((c) => c.getBoundingClientRect().width - used(c))) / parseFloat(getComputedStyle(document.getElementById("board")).getPropertyValue("--cell")),
        };
      });
      expect(spill, level).toEqual([]);
      expect(spare, `${level}: the widest clue has little room to spare`).toBeLessThan(0.5);
      await page.locator("#new-btn").click();
      if (await page.locator("#confirm-ok").isVisible()) await page.locator("#confirm-ok").click();
    }
    await page.goBack();
  }
});

// ---------- Binary Grid ----------

test("Binary Grid: taps cycle 0 → 1 → empty, givens are fixed, breaking a rule turns red, and hints solve it", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "binary", "easy");
  await expect(h.cells(page)).toHaveCount(36);
  await expect(page.locator("#game-moves-label")).toHaveText("Filled");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { givens, solution } = createBinary("easy", seed);
  await expect(page.locator("#board .is-given")).toHaveCount(givens.filter((v) => v !== null).length);
  const given = givens.findIndex((v) => v !== null);
  await h.tapCell(page, given);
  await expect(page.locator(`#board [data-index="${given}"]`)).toHaveText(String(givens[given]));
  const free = givens.findIndex((v) => v === null);
  const cell = page.locator(`#board [data-index="${free}"]`);
  await h.tapCell(page, free);
  await expect(cell).toHaveText("0");
  await h.tapCell(page, free);
  await expect(cell).toHaveText("1");
  await h.tapCell(page, free);
  await expect(cell).toHaveText("");
  // Three 1s side by side turn red.
  const row = [0, 1, 2, 3, 4, 5].find((r) => [0, 1, 2].every((c) => givens[r * 6 + c] === null || givens[r * 6 + c] === 1));
  if (row !== undefined) {
    for (const c of [0, 1, 2]) {
      const i = row * 6 + c;
      if (givens[i] === null) { await h.tapCell(page, i); await h.tapCell(page, i); }
    }
    for (const c of [0, 1, 2]) await expect(page.locator(`#board [data-index="${row * 6 + c}"]`)).toHaveClass(/is-clash/);
  }
  // Hints catch the mistake first, then lead to the answer; follow each as its words say.
  for (let n = 0; n < 80 && (await page.locator("#game-moves").textContent()) !== "36/36"; n++) {
    await page.locator("#hint-btn").click();
    const text = await page.locator("#toast").textContent();
    const target = Number(await page.locator("#board .is-hint.hint-v0, #board .is-hint.hint-v1, #board .is-hint.hint-wrong").first().getAttribute("data-index"));
    const taps = /tap it twice/.test(text) ? 2 : 1;
    for (let t = 0; t < taps; t++) await h.tapCell(page, target);
  }
  await h.expectSolved(page, "Binary Grid solved!");
  expect(solution.length).toBe(36);
});

for (const theme of ["light", "dark"]) test(`Binary Grid (${theme}): a hint's orange outline and preview show on empty, 0 and 1 squares`, async ({ page }) => {
  await h.openApp(page, { storage: { theme } });
  await h.play(page, "binary", "medium");
  await page.locator("#hint-btn").click();
  const hinted = page.locator("#board .is-hint");
  expect(await hinted.count()).toBeGreaterThanOrEqual(2); // the square, and the squares that explain it
  const looks = await hinted.evaluateAll((list) => list.map((el) => {
    const style = getComputedStyle(el);
    return { outline: style.outlineColor, width: parseFloat(style.outlineWidth), bg: style.backgroundColor };
  }));
  for (const look of looks) {
    expect(look.outline).toBe("rgb(255, 109, 0)");
    expect(look.width).toBeGreaterThanOrEqual(3);
    expect(look.outline).not.toBe(look.bg);
  }
  const preview = await page.locator("#board .hint-v0, #board .hint-v1").evaluate((el) => {
    const after = getComputedStyle(el, "::after");
    return { content: after.content, color: after.color };
  });
  expect(preview.content).toMatch(/"[01]"/);
  expect(preview.color).toBe("rgb(255, 109, 0)");
});

for (const [width, height] of [[384, 832], [360, 780], [832, 384], [780, 360]]) test(`Binary Grid Hard fits a ${width}×${height} screen with big squares`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await h.play(page, "binary", "hard");
  const fit = await page.evaluate(() => {
    const cell = document.querySelector("#board [data-index]").getBoundingClientRect();
    const board = document.getElementById("board").getBoundingClientRect();
    const scrolling = document.getElementById("board-area").classList.contains("is-scrolling");
    return { cell: cell.width, right: board.right, bottom: board.bottom, scrolling };
  });
  expect(fit.scrolling).toBe(false);
  expect(fit.right).toBeLessThanOrEqual(width + 1);
  expect(fit.bottom).toBeLessThanOrEqual(height + 1);
  expect(fit.cell).toBeGreaterThanOrEqual(width > height ? 26 : 33);
});

// ---------- Sudoku ----------

test("Sudoku: pick a square and a number, notes, repeats turn red, and hints solve it", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "sudoku", "easy");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { givens, solution, size } = createSudoku("easy", seed);
  const keys = sudokuKeys({ size });
  await expect(h.cells(page)).toHaveCount(36 + 6 + 2);
  await expect(page.locator("#board .sd.is-given")).toHaveCount(givens.filter(Boolean).length);
  const free = givens.findIndex((v) => !v);
  const square = page.locator(`#board [data-index="${free}"]`);
  await h.tapCell(page, free);
  await expect(square).toHaveClass(/is-selected/);
  await h.tapCell(page, keys.digit(3));
  await expect(square).toHaveText("3");
  await h.tapCell(page, keys.erase);
  await expect(square).toHaveText("");
  // Notes.
  await h.tapCell(page, keys.notes);
  await expect(page.locator(`#board [data-index="${keys.notes}"]`)).toHaveClass(/is-on/);
  await expect(page.locator(`#board [data-index="${keys.notes}"]`)).toHaveAttribute("aria-label", "Notes on");
  await h.tapCell(page, keys.digit(1));
  await h.tapCell(page, keys.digit(5));
  await expect(square).toHaveClass(/has-notes/);
  await expect(square).toHaveAttribute("aria-label", /notes 1 5/);
  await h.tapCell(page, keys.notes);
  // A number its row already has turns red.
  const row = Math.floor(free / size);
  const there = givens.slice(row * size, row * size + size).find(Boolean);
  if (there) {
    await h.tapCell(page, keys.digit(there));
    await expect(square).toHaveClass(/is-clash/);
  }
  // Hints catch that first, then lead to the answer; follow each as its words say.
  for (let n = 0; n < 60 && (await page.locator("#game-moves").textContent()) !== "36/36"; n++) {
    await page.locator("#hint-btn").click();
    const text = await page.locator("#toast").textContent();
    const target = Number(await page.locator("#board .sd.hint-digit, #board .sd.hint-wrong").first().getAttribute("data-index"));
    const digit = Number(/the (\d) key/.exec(text)[1]);
    expect(digit).toBe(solution[target]);
    if (/Tap it, then/.test(text)) await h.tapCell(page, target);
    await h.tapCell(page, keys.digit(digit));
  }
  await h.expectSolved(page, "Sudoku solved!");
});

for (const theme of ["light", "dark"]) test(`Sudoku (${theme}): a hint's outline and number show on empty, given and selected squares`, async ({ page }) => {
  await h.openApp(page, { storage: { theme } });
  await h.play(page, "sudoku", "medium");
  await h.tapCell(page, 0);
  await page.locator("#hint-btn").click();
  const looks = await page.locator("#board .is-hint").evaluateAll((list) => list.map((el) => {
    const style = getComputedStyle(el);
    return { outline: style.outlineColor, width: parseFloat(style.outlineWidth) };
  }));
  expect(looks.length).toBeGreaterThanOrEqual(1);
  for (const look of looks) {
    expect(look.outline).toBe("rgb(255, 109, 0)");
    expect(look.width).toBeGreaterThanOrEqual(3);
  }
  const preview = await page.locator("#board .sd.hint-digit").evaluate((el) => {
    const after = getComputedStyle(el, "::after");
    return { content: after.content, color: after.color };
  });
  expect(preview.content).toMatch(/"[1-9]"/);
  expect(preview.color).toBe("rgb(255, 109, 0)");
});

for (const [width, height] of [[384, 832], [360, 780], [832, 384], [780, 360], [568, 320]]) test(`Sudoku 9×9 and its number keys fit a ${width}×${height} screen`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await h.play(page, "sudoku", "hard");
  const fit = await page.evaluate(() => {
    const squares = [...document.querySelectorAll("#board [data-index]")].map((el) => el.getBoundingClientRect());
    const all = squares.every((r) => r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.top >= -1);
    const controls = [...document.querySelectorAll("#game .control:not([hidden])")].map((el) => el.getBoundingClientRect());
    const overlap = squares.some((s) => controls.some((c) => s.right > c.left && s.left < c.right && s.bottom > c.top && s.top < c.bottom));
    return { all, overlap, cell: squares[0].width, key: squares[81].height, scrolling: document.getElementById("board-area").classList.contains("is-scrolling") };
  });
  expect(fit.scrolling).toBe(false);
  expect(fit.all).toBe(true);
  expect(fit.overlap).toBe(false);
  // A small old phone held sideways (568×320) has room for about 21 px; the S26 gets 30 or more.
  expect(fit.cell).toBeGreaterThanOrEqual(width > height ? (height < 360 ? 20 : 29) : 36);
  expect(fit.key).toBeGreaterThanOrEqual(width > height && height < 360 ? 20 : 26);
});

for (const [width, height] of [[384, 832], [360, 780]]) test(`Sudoku (${width}×${height}): hint messages sit above the board, never over the number keys or a glowing square`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await h.play(page, "sudoku", "hard");
  const keys = sudokuKeys({ size: 9 });
  for (let k = 0; k < 12; k++) {
    await page.locator("#hint-btn").click();
    const covers = await page.evaluate((first) => {
      const t = document.getElementById("toast").getBoundingClientRect();
      const keyEls = [...document.querySelectorAll("#board [data-index]")].filter((el) => Number(el.dataset.index) >= first);
      return [...keyEls, ...document.querySelectorAll("#game .control:not([hidden]), #board .is-hint.hint-digit")]
        .some((el) => { const r = el.getBoundingClientRect(); return r.bottom > t.top + 1 && r.top < t.bottom - 1 && r.right > t.left && r.left < t.right; });
    }, keys.squares);
    expect(covers, "the message covers a key or the glowing square").toBe(false);
    const text = await page.locator("#toast").textContent();
    const target = Number(await page.locator("#board .sd.hint-digit, #board .sd.hint-wrong").first().getAttribute("data-index"));
    if (/Tap it, then/.test(text)) await h.tapCell(page, target);
    await h.tapCell(page, keys.digit(Number(/the (\d) key/.exec(text)[1])));
  }
});

// ---------- Bridges ----------

test("Bridges: tap islands to add bridges, crossing is refused, and following hints solves it", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "bridges", "easy");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { islands, links, solution } = createBridges("easy", seed);
  await expect(page.locator("#board .br-island")).toHaveCount(islands.length);
  await expect(page.locator("#game-moves-label")).toHaveText("Done");
  const k = solution.findIndex((c) => c > 0);
  const [a, b] = [islands[links[k].a].cell, islands[links[k].b].cell];
  await h.tapCell(page, a);
  await expect(page.locator(`#board [data-index="${a}"]`)).toHaveClass(/is-selected/);
  await h.tapCell(page, b);
  await expect(page.locator("#board .br-bridge")).toHaveCount(1);
  await h.tapCell(page, links[k].path[0]);
  await expect(page.locator("#board .br-bridge")).toHaveCount(2); // a double bridge is two lines
  await h.tapCell(page, links[k].path[0]);
  await expect(page.locator("#board .br-bridge")).toHaveCount(0);
  // Follow hints to the end.
  for (let n = 0; n < 80 && !(await page.locator("#game-moves").textContent()).startsWith(`${islands.length}/`); n++) {
    await page.locator("#hint-btn").click();
    const text = await page.locator("#toast").textContent();
    const hinted = await page.locator("#board .is-hint").evaluateAll((list) => list.map((el) => ({ i: Number(el.dataset.index), island: el.classList.contains("br-island") })));
    const ends = hinted.filter((x) => x.island).map((x) => x.i);
    const water = hinted.find((x) => !x.island).i;
    if (/Tap it once/.test(text)) await h.tapCell(page, water);
    else if (/Tap it twice/.test(text)) { await h.tapCell(page, water); await h.tapCell(page, water); }
    else { await h.tapCell(page, ends[0]); await h.tapCell(page, ends[1]); }
  }
  await h.expectSolved(page, "Bridges solved!");
});

test("Bridges: dragging from one island to another adds a bridge", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "bridges", "easy");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { islands, links } = createBridges("easy", seed);
  const { a, b } = links[0];
  const box = async (cell) => page.locator(`#board [data-index="${cell}"]`).boundingBox();
  const [p, q] = [await box(islands[a].cell), await box(islands[b].cell)];
  await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
  await page.mouse.down();
  await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator("#board .br-bridge")).toHaveCount(1);
  await page.locator("#undo-btn").click();
  await expect(page.locator("#board .br-bridge")).toHaveCount(0);
});

for (const [width, height] of [[384, 832], [832, 384]]) test(`Bridges: dragging with a finger on a ${width}×${height} phone adds a bridge`, async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "touch drags are sent through Chrome's DevTools protocol");
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await h.play(page, "bridges", "easy");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { islands, links } = createBridges("easy", seed);
  const { a, b } = links[0];
  const centre = async (cell) => {
    const r = await page.locator(`#board [data-index="${cell}"]`).boundingBox();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const [p, q] = [await centre(islands[a].cell), await centre(islands[b].cell)];
  // A real finger drag: touch down, slide in small steps, lift. If the browser takes the slide as a
  // scroll, it cancels the pointer and no bridge is drawn.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pt) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pt ? [{ x: pt.x, y: pt.y, id: 1 }] : [] });
  await touch("touchStart", p);
  for (let i = 1; i <= 10; i++) await touch("touchMove", { x: p.x + ((q.x - p.x) * i) / 10, y: p.y + ((q.y - p.y) * i) / 10 });
  await touch("touchEnd");
  await expect(page.locator("#board .br-bridge")).toHaveCount(1);
});

for (const theme of ["light", "dark"]) test(`Bridges (${theme}): a hint outlines both islands and the water between, and previews the bridge`, async ({ page }) => {
  await h.openApp(page, { storage: { theme } });
  await h.play(page, "bridges", "medium");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#board .br-island.is-hint")).toHaveCount(2);
  expect(await page.locator("#board .brc.is-hint:not(.br-island)").count()).toBeGreaterThanOrEqual(1);
  const ring = await page.locator("#board .br-island.is-hint").first().evaluate((el) => getComputedStyle(el, "::after").borderTopColor);
  expect(ring).toBe("rgb(255, 109, 0)");
  const water = await page.locator("#board .brc.is-hint:not(.br-island)").first().evaluate((el) => getComputedStyle(el).outlineColor);
  expect(water).toBe("rgb(255, 109, 0)");
  await expect(page.locator("#board .br-preview")).toHaveCount(1);
});

for (const [width, height] of [[384, 832], [360, 780], [832, 384], [780, 360]]) test(`Bridges Hard (11×11) fits a ${width}×${height} screen`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await h.play(page, "bridges", "hard");
  const fit = await page.evaluate(() => {
    const cell = document.querySelector("#board [data-index]").getBoundingClientRect();
    const board = document.getElementById("board").getBoundingClientRect();
    return { cell: cell.width, right: board.right, bottom: board.bottom, scrolling: document.getElementById("board-area").classList.contains("is-scrolling") };
  });
  expect(fit.scrolling).toBe(false);
  expect(fit.right).toBeLessThanOrEqual(width + 1);
  expect(fit.bottom).toBeLessThanOrEqual(height + 1);
  expect(fit.cell).toBeGreaterThanOrEqual(width > height ? 26 : 30);
});

// ---------- Light Up ----------

/** Taps the hinted square as the hint's words say: once, or twice for a ✕. */
async function followLightUpHint(page) {
  await page.locator("#hint-btn").click();
  const text = await page.locator("#toast").textContent();
  const target = Number(await page.locator("#board .lu.hint-bulb, #board .lu.hint-dot, #board .lu.hint-wrong").first().getAttribute("data-index"));
  await h.tapCell(page, target);
  if (/tap it twice|tap twice/i.test(text)) await h.tapCell(page, target);
}

test("Light Up: taps cycle bulb → ✕ → empty, bulbs light their lines, and following hints solves it", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "light-up", "easy");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { walls, solution } = createLightUp("easy", seed);
  await expect(page.locator("#board .lu-wall")).toHaveCount(walls.filter((v) => v !== null).length);
  await expect(page.locator("#game-moves-label")).toHaveText("Lit");
  const free = walls.findIndex((v, i) => v === null && i % 7 < 6 && walls[i + 1] === null); // has an open square beside it
  const square = page.locator(`#board [data-index="${free}"]`);
  await square.click();
  await expect(square).toHaveClass(/is-bulb/);
  await expect(square).toHaveClass(/is-lit/);
  expect(await page.locator("#board .lu.is-lit").count()).toBeGreaterThan(1); // it shines along its row and column
  await square.click();
  await expect(square).toHaveClass(/is-dot/);
  await expect(square).toHaveText("✕");
  await square.click();
  await expect(square).not.toHaveClass(/is-bulb|is-dot/);
  // Two bulbs that see each other turn red.
  const seen = walls.findIndex((v, i) => v === null && i !== free && Math.floor(i / 7) === Math.floor(free / 7) && walls.slice(Math.min(i, free), Math.max(i, free)).every((w) => w === null));
  if (seen !== -1) {
    await square.click();
    await h.tapCell(page, seen);
    await expect(square).toHaveClass(/is-clash/);
    await page.locator("#undo-btn").click();
    await page.locator("#undo-btn").click();
  }
  for (let n = 0; n < 80 && !(await page.locator("#board.is-finished").count()); n++) {
    await followLightUpHint(page);
    await page.clock.runFor(700);
  }
  await h.expectSolved(page, "Light Up solved!");
  expect(solution.filter(Boolean).length).toBeGreaterThan(0);
});

for (const theme of ["light", "dark"]) test(`Light Up (${theme}): hints outline the square and its reason, including numbered walls`, async ({ page }) => {
  await h.openApp(page, { storage: { theme } });
  await h.play(page, "light-up", "medium");
  // Read the seed now: a puzzle that needs 14 moves or fewer is solved (and its save cleared) by the loop below.
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { walls, solution } = createLightUp("medium", seed);
  const moves = solution.filter(Boolean).length;
  let sawWall = false;
  for (let k = 0; k < Math.min(14, moves - 1); k++) {
    await page.locator("#hint-btn").click();
    const hinted = page.locator("#board .lu.is-hint");
    expect(await hinted.count()).toBeGreaterThanOrEqual(1);
    for (const el of await hinted.all()) {
      const style = await el.evaluate((node) => ({ outline: getComputedStyle(node).outlineColor, width: getComputedStyle(node).outlineWidth, wall: node.classList.contains("lu-wall") }));
      expect(style.outline).toBe("rgb(255, 109, 0)");
      expect(style.width).toBe("3px");
      sawWall ||= style.wall;
    }
    await expect(page.locator("#board .lu.hint-bulb, #board .lu.hint-dot, #board .lu.hint-wrong")).toHaveCount(1);
    await followLightUpHint(page);
  }
  expect(sawWall, "a numbered wall was outlined").toBe(true);
  // A wrong bulb is pointed out with an orange ✕.
  const marks = await page.locator("#board [data-index]").evaluateAll((list) => list.map((el) => el.classList.contains("is-bulb") || el.classList.contains("is-dot")));
  const wrong = walls.findIndex((v, i) => v === null && !solution[i] && !marks[i]);
  await h.tapCell(page, wrong);
  await page.locator("#hint-btn").click();
  await expect(page.locator(`#board [data-index="${wrong}"]`)).toHaveClass(/hint-wrong/);
  await expect(page.locator("#toast")).toContainText("doesn't belong");
});

for (const [width, height] of [[384, 832], [360, 780], [320, 568], [832, 384], [780, 360]]) test(`Light Up Hard (10×10) fits a ${width}×${height} screen`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await h.openApp(page);
  await h.play(page, "light-up", "hard");
  const fit = await page.evaluate(() => {
    const cell = document.querySelector("#board [data-index]").getBoundingClientRect();
    const board = document.getElementById("board").getBoundingClientRect();
    return { cell: cell.width, right: board.right, bottom: board.bottom, scrolling: document.getElementById("board-area").classList.contains("is-scrolling") };
  });
  expect(fit.scrolling).toBe(false);
  expect(fit.right).toBeLessThanOrEqual(width + 1);
  expect(fit.bottom).toBeLessThanOrEqual(height + 1);
  expect(fit.cell).toBeGreaterThanOrEqual(width > height ? 26 : 28);
});

// ---------- Twists ----------

test("Twist: games without one (Queens) don't offer it; Sudoku's has its own rules the first time, its own best, and no star", async ({ page }) => {
  await h.openApp(page);
  await h.openLevels(page, "queens");
  await expect(page.locator('#level-overlay [data-level="twist"]')).toHaveCount(0);
  await page.locator("#level-overlay .overlay-close").click();
  await h.openLevels(page, "sudoku");
  const twist = page.locator('#level-overlay [data-level="twist"]');
  await expect(twist).toContainText("Twist: Diagonals");
  await twist.click();
  await expect(page.locator("#level-play")).toHaveText("Play Twist");
  await page.locator("#level-play").click();
  // The twist's rules show first, even though Sudoku's own were seen before.
  await expect(page.locator("#help-overlay")).toBeVisible();
  await expect(page.locator("#help-body .help-twist")).toContainText("diagonals");
  await page.locator("#help-overlay .overlay-close").click();
  await expect(page.locator("#game-level")).toHaveText("🌀 Twist: Diagonals");
  await expect(page.locator("#board .sd.is-diag")).toHaveCount(17);
  await page.locator("#game-back-btn").click();
  await expect(page.locator("#star-total")).toHaveText("0 of 48 ★");
});

test("Binary Grid Twist: signs show on the board, a broken sign turns red, and following hints solves it", async ({ page }) => {
  await h.openApp(page, { storage: { introSeen: { binary: true, "binary:twist": true, sudoku: true, queens: true } } });
  await h.play(page, "binary", "twist");
  await expect(page.locator("#game-level")).toHaveText("🌀 Twist: Signs");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { givens, signs } = createBinary("twist", seed);
  await expect(page.locator("#board .bin-signs g")).toHaveCount(signs.length);
  // Taps go through the signs to the squares under them.
  const sign = signs.find(({ a, b }) => givens[a] === null && givens[b] === null);
  if (sign) {
    await h.tapCell(page, sign.a);
    await h.tapCell(page, sign.b);
    if (sign.same) await h.tapCell(page, sign.b); // = needs the same number, so make it 1 next to the 0; × needs different, so leave it 0
    await expect(page.locator(`#board [data-index="${sign.a}"]`)).toHaveClass(/is-clash/);
    for (const i of [sign.a, sign.b]) while ((await page.locator(`#board [data-index="${i}"]`).textContent()) !== "") await h.tapCell(page, i);
  }
  let saidSign = false;
  for (let n = 0; n < 90 && (await page.locator("#game-moves").textContent()) !== "64/64"; n++) {
    await page.locator("#hint-btn").click();
    const text = await page.locator("#toast").textContent();
    if (/sign says/.test(text)) saidSign = true;
    const target = Number(await page.locator("#board .is-hint.hint-v0, #board .is-hint.hint-v1, #board .is-hint.hint-wrong").first().getAttribute("data-index"));
    const taps = /tap it twice/.test(text) ? 2 : 1;
    for (let t = 0; t < taps; t++) await h.tapCell(page, target);
  }
  expect(saidSign).toBe(true);
  await h.expectSolved(page, "Binary Grid solved!");
});

test("Lights Out Twist: dashed edges show the wrap, an edge tap flips the far side, and hints solve it", async ({ page }) => {
  await h.openApp(page, { storage: { introSeen: { "lights-out": true, "lights-out:twist": true } } });
  await h.play(page, "lights-out", "twist");
  await expect(page.locator("#game-level")).toHaveText("🌀 Twist: Wraparound");
  await expect(page.locator('#board .light[class*="wrap-"]')).toHaveCount(16);
  // Tapping the top-left light flips the bottom-left and top-right ones too.
  const before = await h.readLights(page);
  await h.tapCell(page, 0);
  const after = await h.readLights(page);
  expect([0, 1, 4, 5, 20].every((i) => after[i] !== before[i])).toBe(true);
  expect(after.filter((v, i) => v !== before[i]).length).toBe(5);
  await h.tapCell(page, 0);
  for (let n = 0; n < 30 && (await h.readLights(page)).some(Boolean); n++) {
    await page.locator("#hint-btn").click();
    await h.tapCell(page, Number(await page.locator("#board .is-hint").first().getAttribute("data-index")));
  }
  await h.expectSolved(page, "Lights Out solved!");
});

test("Zip Twist: walls show on the board, the line can't cross one, and following hints solves it", async ({ page }) => {
  await h.openApp(page, { storage: { introSeen: { zip: true, "zip:twist": true } } });
  await h.play(page, "zip", "twist");
  await expect(page.locator("#game-level")).toHaveText("🌀 Twist: Walls");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { walls, solution } = createZip("twist", seed);
  await expect(page.locator("#board .zip-walls line")).toHaveCount(walls.length);
  // A wall next to the start blocks a tap through it.
  const start = solution[0];
  const wall = walls.find(([a, b]) => a === start || b === start);
  if (wall) {
    await h.tapCell(page, wall[0] === start ? wall[1] : wall[0]);
    await expect(page.locator("#game-moves")).toHaveText("1/36");
  }
  for (let n = 0; n < 40 && (await page.locator("#game-moves").textContent()) !== "36/36"; n++) {
    await page.locator("#hint-btn").click();
    await h.tapCell(page, Number(await page.locator("#board .is-hint").first().getAttribute("data-index")));
  }
  await h.expectSolved(page, "Zip solved!");
});

test("Code Breaker Twist: a guess with every color right but in the wrong spots shows no ○, then cracking it wins", async ({ page }) => {
  await h.openApp(page, { storage: { introSeen: { codebreaker: true, "codebreaker:twist": true } } });
  await h.play(page, "codebreaker", "twist");
  await expect(page.locator("#game-level")).toHaveText("🌀 Twist: Right spots only");
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const code = createCode("twist", seed);
  const palette = 10 * 4;
  const check = palette + 6;
  await expect(page.locator("#game-moves")).toHaveText("1/10");
  const reversed = [...code].reverse();
  for (const color of reversed) await h.tapCell(page, palette + color);
  await h.tapCell(page, check);
  const exact = code.filter((c, i) => c === reversed[i]).length;
  await expect(page.locator("#board .code-answer").first().locator("i.exact")).toHaveCount(exact);
  await expect(page.locator("#board .code-answer i.near")).toHaveCount(0);
  for (const color of code) await h.tapCell(page, palette + color);
  await h.tapCell(page, check);
  await h.expectSolved(page, "Code Breaker solved!");
});

test("Minesweeper Twist: dashed edges show the wrap, and following hints clears it without touching a mine", async ({ page }) => {
  await h.openApp(page, { storage: { introSeen: { minesweeper: true, "minesweeper:twist": true } } });
  await h.play(page, "minesweeper", "twist");
  await expect(page.locator("#game-level")).toHaveText("🌀 Twist: Wraparound");
  await expect(page.locator('#board .mine[class*="wrap-"]')).toHaveCount(32);
  const { seed } = await page.evaluate(() => JSON.parse(localStorage.getItem("logicPuzzles_current")));
  const { mines } = createMinesweeper("twist", seed);
  const mineCount = mines.filter(Boolean).length;
  for (let n = 0; n < 81 && (await page.locator("#board .mine:not(.is-open)").count()) > mineCount; n++) {
    await page.locator("#hint-btn").click();
    // The hidden square to dig glows along with the open numbers that prove it.
    const target = Number(await page.locator("#board .is-hint:not(.is-open)").first().getAttribute("data-index"));
    expect(mines[target]).toBe(false);
    await h.tapCell(page, target);
  }
  await h.expectSolved(page, "Minesweeper solved!");
});

// Held sideways the header sits in a narrow column: a long twist name moves down a line whole
// ("🌀 Twist:" over "Right spots only") instead of being cut off with "…".
for (const [width, height] of [[832, 384], [780, 360]]) test(`held sideways (${width}×${height}), every twist's name shows in full in the header`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  const ids = ["sudoku", "binary", "zip", "lights-out", "codebreaker", "minesweeper", "tents", "kakuro", "cages", "loop"];
  await h.openApp(page, { storage: { introSeen: Object.fromEntries(ids.flatMap((id) => [[id, true], [`${id}:twist`, true]])) } });
  for (const id of ids) {
    await h.play(page, id, "twist");
    const fit = await page.evaluate(() => {
      const level = document.getElementById("game-level");
      const off = [...document.querySelectorAll("#game .control:not([hidden]), #game .game-header, #game .game-status")]
        .some((el) => el.getBoundingClientRect().bottom > innerHeight + 1);
      return { text: level.textContent, cut: level.scrollWidth > level.clientWidth + 1, off };
    });
    expect(fit.text, id).toMatch(/^🌀 Twist: /);
    expect(fit.cut, `${id}: "${fit.text}" is cut off`).toBe(false);
    expect(fit.off, `${id}: controls on screen`).toBe(false);
    await page.locator("#game-back-btn").click();
  }
});

test("Share with a friend on Home and in Settings shares the app's link", async ({ page }) => {
  await page.addInitScript(() => {
    window.shared = [];
    navigator.share = async (data) => { window.shared.push(data); };
  });
  await h.openApp(page);
  await page.locator("#share-app-btn").click();
  await page.locator("#settings-btn").click();
  await page.locator("#share-app-setting").click();
  const shared = await page.evaluate(() => window.shared);
  expect(shared).toHaveLength(2);
  expect(shared[0].title).toBe("Logic Puzzles");
  expect(shared[0].text).toContain("Try it: http");
  expect(shared[0].text).not.toContain("index.html");
});

test("without a share sheet, sharing copies the text and says so", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => { delete Navigator.prototype.share; });
  await h.openApp(page);
  await page.locator("#share-app-btn").click();
  await expect(page.locator("#toast")).toHaveText("Copied — paste it to share.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Logic Puzzles");
});

test("the result pop-up after a solve has no Share button", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "lights-out", "easy");
  for (const cell of solveLights(await h.readLights(page), 4)) await h.tapCell(page, cell);
  await h.expectSolved(page, "Lights Out solved!");
  await expect(page.locator("#result-overlay button", { hasText: "Share" })).toHaveCount(0);
});

// ---------- Board looks ----------

test("Each game screen takes its Home tile colour, and the board sits on a tray in it", async ({ page }) => {
  await h.openApp(page);
  for (const [id, color] of [["bridges", "#039be5"], ["sudoku", "#43a047"]]) {
    await h.play(page, id, "easy");
    const look = await page.evaluate(() => ({
      game: getComputedStyle(document.documentElement).getPropertyValue("--game").trim(),
      tray: getComputedStyle(document.getElementById("board")).boxShadow,
      glow: getComputedStyle(document.body).backgroundImage,
    }));
    expect(look.game).toBe(color);
    expect(look.tray).toContain("0px 0px 0px 8px"); // the tray's ring
    expect(look.glow).toContain("radial-gradient");
    await page.goBack();
  }
  // Home keeps its own plain background.
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toBe("none");
});

test("Math Cages keeps its thick dark cage lines on the puzzle-book paper", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "cages", "easy");
  const edge = await page.locator("#board .cg.et").first().evaluate((el) => ({ width: getComputedStyle(el).borderTopWidth, color: getComputedStyle(el).borderTopColor }));
  expect(edge.width).toBe("3px");
  expect(edge.color).toBe("rgb(43, 47, 90)");
});

test("Loop draws its lines as one road, so corners join instead of overlapping", async ({ page }) => {
  await h.openApp(page);
  await h.play(page, "loop", "easy");
  await expect(page.locator("#board .lp-road")).toHaveCount(0);
  const edges = page.locator("#board .lp-edge");
  await edges.nth(0).click(); // the top edge of the first square
  const down = await page.evaluate(() => [...document.querySelectorAll("#board .lp-edge")].findIndex((el) => el.classList.contains("lp-d")));
  await edges.nth(down).click(); // the left edge of the first square: a corner
  const road = page.locator("#board .lp-road");
  await expect(road).toHaveCount(1); // one path for every line
  expect((await road.getAttribute("d")).match(/M/g)).toHaveLength(2);
  expect(await page.locator("#board .lp-edge.is-line").first().evaluate((el) => getComputedStyle(el, "::after").display)).toBe("none");
});
