// Marks a button as pressed the moment a finger lands on it. Phones hold back :active for about a
// tenth of a second, in case the touch turns into a scroll, so on a quick tap it shows late or not
// at all. styles.css draws the press (see Movement).
const SHOW_MS = 90; // even the quickest tap shows for this long

export function initPress() {
  let pressed = null;
  let since = 0;
  const release = () => {
    const button = pressed;
    pressed = null;
    if (button) setTimeout(() => { if (button !== pressed) button.classList.remove("is-pressed"); }, Math.max(0, SHOW_MS - (performance.now() - since)));
  };
  document.addEventListener("pointerdown", (event) => {
    release();
    const button = event.target.closest?.("button:not(.cell):not(:disabled)");
    if (!button) return;
    pressed = button;
    since = performance.now();
    button.classList.add("is-pressed");
  }, { passive: true });
  // pointercancel: the touch became a scroll or a swipe.
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, release, { passive: true });
}
