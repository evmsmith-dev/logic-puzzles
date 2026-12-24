// Details that make the app feel finished: icons, switches, pop-ups, the top bar and movement.
import { expect, test } from "@playwright/test";
import { openApp, play, tapCell } from "./helpers.js";

test("a hint stays behind the rules when they're opened over it, and is back when they close", async ({ page }) => {
  await openApp(page, { storage: { settings: { twoStepHints: true } } });
  await play(page, "sudoku", "medium");
  await page.locator("#hint-btn").click();
  await expect(page.locator("#toast")).toHaveClass(/is-visible/);
  await page.locator("#game-help-btn").click();
  const layers = await page.evaluate(() => ["#toast", "#help-overlay"].map((id) => Number(getComputedStyle(document.querySelector(id)).zIndex)));
  expect(layers[0]).toBeLessThan(layers[1]);
  await page.locator("#help-overlay .overlay-close").click();
  await expect(page.locator("#toast")).toHaveClass(/is-visible/);
});

test("Continue shows only once something has been done in the puzzle", async ({ page }) => {
  await openApp(page);
  await play(page, "lights-out");
  await page.locator("#game-back-btn").click();
  await expect(page.locator("#home")).toBeVisible();
  await expect(page.locator("#continue-btn")).toBeHidden();
  await play(page, "lights-out");
  await tapCell(page, 0);
  await page.locator("#game-back-btn").click();
  await expect(page.locator("#continue-btn")).toContainText("Lights Out");
});

test("a puzzle saved before this update still shows Continue", async ({ page }) => {
  await openApp(page);
  await play(page, "lights-out");
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("logicPuzzles_current"));
    delete saved.touched;
    window.savedOld = JSON.stringify(saved);
  });
  await page.locator("#game-back-btn").click();
  await expect(page.locator("#home")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("logicPuzzles_current", window.savedOld));
  await page.reload();
  await expect(page.locator("#continue-btn")).toBeVisible();
});

for (const [width, height] of [[384, 832], [360, 780], [832, 384], [780, 360], [667, 375], [568, 320]]) {
  test(`no game name or button label is cut off at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    await page.evaluate(() => document.fonts.ready);
    const cut = (selector) => page.locator(selector).evaluateAll((els) => els.filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim()));
    expect(await cut(".puzzle-name, .foot-button")).toEqual([]);
    await play(page, "sudoku", "medium");
    expect(await cut(".control, .sd-key")).toEqual([]);
  });
}

test("Sudoku's number keys are at least 44 px tall on a Galaxy S26", async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 832 });
  await openApp(page);
  await play(page, "sudoku", "medium");
  expect((await page.locator(".sd-digit").first().boundingBox()).height).toBeGreaterThanOrEqual(44);
});

test("the phone's top bar matches the page, in light and dark", async ({ page }) => {
  await openApp(page);
  const bar = () => page.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await bar()).toBe(await background());
  const light = await bar();
  await page.locator("#settings-btn").click();
  await page.locator('[data-theme-value="dark"]').click();
  expect(await bar()).toBe(await background());
  expect(await bar()).not.toBe(light);
});

test("a long pop-up fades at the bottom until it's scrolled to the end", async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 700 });
  await openApp(page);
  await page.locator("#settings-btn").click();
  const body = page.locator("#settings-overlay .help-body");
  await expect(body).toHaveClass(/has-more/);
  await body.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(body).not.toHaveClass(/has-more/);
});

test("with motion on, a closing pop-up fades out and lets taps through", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openApp(page);
  await page.locator("#settings-btn").click();
  await page.locator("#settings-overlay .overlay-close").click();
  expect(await page.locator("#settings-overlay").evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await expect(page.locator("#settings-overlay")).toBeHidden();
});

test("a game's tile on Home visibly pushes in while it's pressed", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openApp(page);
  const tile = page.locator('[data-puzzle="sudoku"].puzzle-tile');
  const width = async () => (await tile.boundingBox()).width;
  const before = await width();
  await tile.hover();
  await page.mouse.down();
  expect(await width()).toBeLessThan(before * 0.95);
  await page.mouse.up();
  await expect(page.locator("#level-overlay")).toBeVisible();
  await expect.poll(width).toBeCloseTo(before, 0);
});
