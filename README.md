# Logic Puzzles

Eight classic logic puzzles as an installable web app that works offline:

- **💡 Lights Out:** tap a light to flip it and its four neighbors, and turn every light off. Easy 4×4, Medium 5×5, Hard 6×6. Shows the fewest taps possible.
- **🔢 Sliding Tiles:** slide the numbers into order. Easy 3×3, Medium 4×4, Hard 5×5. Easy shows the fewest moves possible and its hints follow the shortest solution; on Medium and Hard, hints work the way people solve it, row by row and then column by column, naming the tile being placed.
- **💣 Minesweeper:** clear the field. Easy 8×8 with 10 mines, Medium 9×12 with 20, Hard 10×14 with 30. Every board starts with an open area and **can be solved by logic alone, with no guessing**. Hints first point out a wrong flag, then only show squares the open numbers prove safe, glowing with the number(s) that prove it.
- **👑 Queens:** place one queen in every row, column and colored region, with no two queens touching. Easy 6×6, Medium 7×7, Hard 8×8. Tap once for a queen, twice for ✕, or drag across squares to mark ✕; queens that break a rule turn red, and Undo takes moves back. Optional auto-✕ and region letters. Every puzzle has exactly one answer, reachable by logic alone, and hints explain which row, column or region forces the next queen; when a queen takes harder reasoning, hints walk through it one step at a time, glowing the squares to ✕. Hard puzzles always need the hardest kind of reasoning.
- **🖼️ Nonogram:** the clues beside each row and column give the lengths of its filled blocks; fill the right squares to reveal a picture. Easy 5×5, Medium 8×8, Hard 10×10, with 42 hand-drawn pictures (and generated patterns for variety). Tap to fill, again for ✕, or drag across a line; clues fade as their lines match, and the finished picture shows in the result. Every puzzle can be solved one line at a time by logic, and hints show which row or column to look at, light up its clue, and preview the squares that must be filled or empty.
- **🔐 Code Breaker:** work out a secret code of colored pegs. After each guess, ● means a peg is the right color in the right spot and ○ a right color in the wrong spot. Easy: 4 pegs from 6 colors, no repeats; Medium: repeats allowed; Hard: 5 pegs from 8 colors. Every color also has a symbol (♥ ▲ ★ …) for color-blind players. Hints say what your clues prove (a color that can't be in a spot, a spot that's certain, a color that's out) or suggest a next guess that fits every clue and rules out the most; following them always cracks the code in time.
- **〰️ Zip:** draw one line through every square, up, down, left or right, passing the numbers in order. Easy 5×5, Medium 6×6, Hard 7×7. Drag to draw (back over the line to undo part of it), or tap next to the end. Every puzzle has exactly one answer (numbers are added until only one path fits, then any not needed are taken away), and hints show the next square and why the other ways fail, or where to back up to after a wrong turn.
- **🔺 Peg Jump:** the triangle peg game. Jump a peg over a neighbor into an empty hole; the jumped peg comes off. Leave one peg to win; ending with more is a ranked finish (2 is Pretty smart, 3 Not bad), and the best finish per level is kept. Easy and Medium use the classic 15-hole board (Easy starts from the empty holes that are easiest to win from), Hard uses a 21-hole board. Undo takes back jumps, and a hint always shows a jump that can still finish with one peg. Not part of the daily set.

There's also a **daily set**: four Medium puzzles that rotate: Lights Out, Sliding Tiles, Minesweeper, Queens, Nonogram, Code Breaker and Zip take turns, each coming up 4 days in every 7 (Peg Jump isn't in the daily set), the same for everyone that day. Finishing all four keeps a streak going (days from before Queens or the rotation keep the set they had, so older streaks aren't broken). The app saves best times and moves on the device, resumes an unfinished puzzle after it closes, and pauses the clock while it's in the background. A hint is available when you're stuck, but a puzzle solved with a hint doesn't set a best time.

## How it's built

- Plain HTML, CSS and JavaScript (ES modules), with no framework.
- **`src/puzzles/`** holds the puzzle logic as pure functions:
  - Puzzle generation is seeded, so a seed always produces the same puzzle. That's how the daily puzzles match on every device, and how a game in progress is restored.
  - **Lights Out** is solved exactly with linear algebra over GF(2), for the hint and the fewest taps.
  - **Sliding Tiles** only produces solvable shuffles. The 3×3 board is solved with IDA\*.
  - **Minesweeper** boards are redrawn until a solver using safe deductions alone (single-number rules, comparing overlapping numbers, and the mine count) can finish them.
  - **Queens** boards grow one region around each queen of a planned answer, then move squares between regions until no other answer exists. A step-by-step solver that reasons like a player then checks the board can be finished by logic, and that Medium and Hard need the harder kinds of reasoning (regions boxed into the same rows or columns, and one-step "what if" checks). Hints come from the same solver.
  - **Peg Jump** works out, for every position, whether one peg can still be reached (at most 2²¹ positions on the big board, remembered as they're found). Every starting hole offered can be won. On the 15-hole board, the starting holes are split into Easy and Medium by how often random jumping still wins from them.
- **Home** shows a Continue card, today's four daily puzzles in one row, and every puzzle as a tile in a 2-column grid (4 columns on tablets), so it fits on about one phone screen. Tapping a tile opens a panel from the bottom with the three levels (each with its best result) and a big Play button; the chosen level is remembered.
- **`src/main.js`** runs the screens, the clock, saving, the result pop-ups and the phone's Back gesture. Each puzzle's rules show the first time it's opened.
- **`src/ui/board.js`** makes a board's buttons once and updates them in place, so moves animate (tiles slide, pegs hop, queens pop in, all off with the system's reduce-motion setting) and screen-reader and keyboard focus stays put. Boards grow to fill the screen (up to about 720 px on big screens). Held sideways, the header, timer and buttons move into a column beside the board so it gets the full height, and a tall Minesweeper board turns on its side to fit. Boards too big for a narrow phone scroll rather than shrink squares below a comfortable tap size.
- **Sound and vibration:** `src/ui/audio.js` makes every sound in code with Web Audio — sound effects for each puzzle and optional background music (`src/ui/music.js`) with a light beat, bass, chords and a changing tune. There are two styles: Lo-fi groove (88 bpm, swung) for the thinking puzzles and Marimba (120 bpm) for the hands-on ones, each puzzle in its own key, or one style everywhere from Settings — so there are no audio files to download. It respects the iPhone silent switch, mixes with the player's own music, and pauses in the background. `src/ui/haptics.js` vibrates on moves, wins and mistakes on Android; on iPhone (iOS 18+) it uses the only web option, a light system tick.
- **Settings** (`src/lib/settings.js`): sound effects (on), music (off) with its style and volume, vibration, relaxed mode (hides the timer), Queens auto-✕ and region letters, and larger text.
- **Daily streaks** earn a 🧊 freeze every 7 days in a row (up to 2); a freeze saves the streak on a missed day. The share text includes a link to the game.
- **`npm run build`** bundles everything into `dist/` with esbuild and writes a service worker that caches every file for offline play. A new version installs in the background and is offered with an Update button, so a puzzle in progress is never interrupted. The app also looks for a new version whenever it comes back on screen and every hour while open, since phones often resume an installed app instead of reopening it.
- **Installing:** Home shows an Install card when the browser can install the app (Android, desktop Chrome and Edge). On iPhone and iPad it shows the Add to Home Screen steps instead. It hides once installed or after "Not now", and Settings keeps an Install button.

## Development

```sh
npm install
npm start          # play the source at http://localhost:8080
npm test           # unit tests, then build and run the browser tests
npm run preview    # build and serve dist/ at http://localhost:8080
```

Pushes to `main` are tested and deployed to GitHub Pages by `.github/workflows/deploy.yml`. One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

The Fredoka font (SIL Open Font License) and canvas-confetti (ISC license) are bundled in `vendor/`.
