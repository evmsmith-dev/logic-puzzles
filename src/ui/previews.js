// Home screen tile art: each game's colour and a small picture of its board, drawn as SVG so it
// stays sharp at any size. Pictures only; nothing here is a playable puzzle.

const W = "rgba(255,255,255,0.88)"; // an open square
const DIM = "rgba(255,255,255,0.35)"; // a covered or empty square
const INK = "#1f2350";

const svg = (body, view = "0 0 60 60") =>
  `<svg class="tile-art" viewBox="${view}" aria-hidden="true" focusable="false">${body}</svg>`;

/** A square grid: `fill(i)` gives each square's colour, `text(i)` an optional label. */
function grid(n, fill, { text = () => "", gap = 2, color = () => INK, size = 60 } = {}) {
  const cell = (size - gap * (n - 1)) / n;
  let out = "";
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) * (cell + gap);
    const y = Math.floor(i / n) * (cell + gap);
    out += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="${cell / 5}" fill="${fill(i)}"/>`;
    const label = text(i);
    if (label) out += `<text x="${x + cell / 2}" y="${y + cell / 2}" font-size="${cell * 0.62}" fill="${color(i)}" text-anchor="middle" dominant-baseline="central" font-weight="700">${label}</text>`;
  }
  return out;
}

const ART = {
  "lights-out": {
    color: "#ef8f00",
    art: () => svg(grid(4, (i) => ([0, 3, 5, 6, 9, 12, 15].includes(i) ? "#fff59d" : "rgba(0,0,0,0.25)"))),
  },
  "sliding-tiles": {
    color: "#1e88e5",
    art: () => svg(grid(3, (i) => (i < 8 ? W : "transparent"), { text: (i) => (i < 8 ? i + 1 : ""), gap: 3, color: () => "#0d47a1" })),
  },
  minesweeper: {
    color: "#607d8b",
    art: () => {
      const open = { 0: "", 1: "", 2: "1", 3: "1", 5: "", 6: "1", 7: "2", 10: "", 11: "1", 15: "1", 16: "1" };
      const colors = { 1: "#1e63d6", 2: "#2e7d32" };
      return svg(grid(5, (i) => (i in open ? W : DIM), { text: (i) => open[i] || "", color: (i) => colors[open[i]] })
        + `<path d="M43 38v12M43 38l8 3-8 3" stroke="#d32f2f" stroke-width="2.5" fill="#d32f2f" stroke-linejoin="round"/>`);
    },
  },
  queens: {
    color: "#9c27b0",
    art: () => {
      const tones = ["#f6a9a9", "#fbc98a", "#b2df9d", "#9fd3ef", "#d9cdfb"];
      const region = [0, 0, 1, 1, 1, 0, 2, 2, 1, 3, 0, 2, 4, 3, 3, 4, 4, 4, 4, 3, 4, 4, 4, 3, 3];
      return svg(grid(5, (i) => tones[region[i]], { text: (i) => ([1, 8, 10, 17, 24].includes(i) ? "♛" : ""), color: () => INK }));
    },
  },
  nonogram: {
    color: "#00897b",
    art: () => {
      const heart = [0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0];
      return svg(grid(5, (i) => (heart[i] ? INK : W)));
    },
  },
  codebreaker: {
    color: "#e53935",
    art: () => {
      const pegs = ["#fdd835", "#43a047", "#1e88e5", "#8e24aa", "#fb8c00", "#ffffff"];
      const rows = [[0, 1, 2, 3], [1, 4, 3, 5], [2, 2, -1, -1]];
      let out = "";
      rows.forEach((row, r) => row.forEach((p, c) => {
        out += `<circle cx="${9 + c * 14}" cy="${12 + r * 18}" r="6" fill="${p < 0 ? DIM : pegs[p]}" stroke="rgba(0,0,0,0.15)"/>`;
      }));
      return svg(out);
    },
  },
  zip: {
    color: "#f4511e",
    art: () => {
      const dots = [[10, 10, 1], [50, 23, 2], [10, 37, 3], [30, 50, 4]];
      return svg(`<rect width="60" height="60" rx="9" fill="${W}"/>`
        + `<path d="M10 10H50V23H10V37H50V50H30" fill="none" stroke="#f4511e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
        + dots.map(([x, y, n]) => `<circle cx="${x}" cy="${y}" r="6" fill="${INK}"/><text x="${x}" y="${y}" font-size="8" fill="#fff" text-anchor="middle" dominant-baseline="central" font-weight="700">${n}</text>`).join(""));
    },
  },
  binary: {
    color: "#5c6bc0",
    art: () => {
      const v = "0110100110010110";
      return svg(grid(4, (i) => (v[i] === "1" ? "#283593" : "#dce8fb"), { text: (i) => v[i], color: (i) => (v[i] === "1" ? "#fff" : "#1e4f9c") }));
    },
  },
  sudoku: {
    color: "#43a047",
    art: () => {
      const digits = [5, "", 3, "", 7, "", 9, "", 1];
      return svg(grid(3, () => W, { text: (i) => digits[i], gap: 3, color: () => "#1b5e20" }));
    },
  },
  bridges: {
    color: "#039be5",
    art: () => {
      const isles = [[10, 10, 2], [50, 10, 3], [10, 50, 2], [50, 50, 2], [30, 50, 1]];
      return svg(`<g stroke="#fff" stroke-width="3"><path d="M10 10H50M10 10V50M48 10V50M52 10V50M10 50H30"/></g>`
        + isles.map(([x, y, n]) => `<circle cx="${x}" cy="${y}" r="8" fill="#fff"/><text x="${x}" y="${y}" font-size="10" fill="#01579b" text-anchor="middle" dominant-baseline="central" font-weight="700">${n}</text>`).join(""));
    },
  },
  "light-up": {
    color: "#455a64",
    art: () => {
      const walls = { 6: "1", 13: "", 18: "0" };
      const bulbs = [1, 10, 23];
      const lit = [0, 1, 2, 3, 4, 5, 8, 10, 11, 15, 16, 20, 21, 22, 23, 24];
      const cell = 10.4;
      return svg(grid(5, (i) => (i in walls ? INK : lit.includes(i) ? "#fff1a8" : W), { text: (i) => walls[i] || "", color: () => "#fff" })
        + bulbs.map((i) => `<circle cx="${(i % 5) * (cell + 2) + cell / 2}" cy="${Math.floor(i / 5) * (cell + 2) + cell / 2}" r="3.4" fill="#ffb300" stroke="#8d5a00" stroke-width="1"/>`).join(""));
    },
  },
  tents: {
    color: "#558b2f",
    art: () => {
      const trees = [1, 8, 15];
      const tents = [6, 3, 20];
      const cell = 10.4;
      const at = (i) => [(i % 5) * (cell + 2), Math.floor(i / 5) * (cell + 2)];
      return svg(grid(5, () => W)
        + trees.map((i) => { const [x, y] = at(i); return `<circle cx="${x + cell / 2}" cy="${y + cell / 2 - 0.6}" r="3.8" fill="#2e7d32"/><rect x="${x + cell / 2 - 0.9}" y="${y + cell / 2 + 2}" width="1.8" height="3" fill="#6d4c41"/>`; }).join("")
        + tents.map((i) => { const [x, y] = at(i); return `<path d="M${x + 1.6} ${y + cell - 1.8}L${x + cell / 2} ${y + 1.8}L${x + cell - 1.6} ${y + cell - 1.8}Z" fill="#ef6c00"/>`; }).join(""));
    },
  },
  "star-battle": {
    color: "#3949ab",
    art: () => {
      // A 5×5 corner of a board: regions with thick borders, and a few gold stars.
      const region = [0, 0, 1, 1, 1, 0, 2, 2, 1, 3, 0, 2, 3, 3, 3, 4, 4, 4, 3, 3, 4, 4, 2, 2, 3];
      const tones = ["#ffffff", "#dfe8fb", "#fdebd0", "#e3f2dc", "#f3e5f5"];
      const stars = [1, 9, 15, 23];
      const cell = 12;
      let out = "";
      region.forEach((r, i) => { out += `<rect x="${(i % 5) * cell}" y="${Math.floor(i / 5) * cell}" width="${cell}" height="${cell}" fill="${tones[r]}"/>`; });
      // Region borders.
      region.forEach((r, i) => {
        const x = (i % 5) * cell;
        const y = Math.floor(i / 5) * cell;
        if (i % 5 < 4 && region[i + 1] !== r) out += `<path d="M${x + cell} ${y}v${cell}" stroke="${INK}" stroke-width="2"/>`;
        if (i < 20 && region[i + 5] !== r) out += `<path d="M${x} ${y + cell}h${cell}" stroke="${INK}" stroke-width="2"/>`;
      });
      out += stars.map((i) => `<text x="${(i % 5) * cell + cell / 2}" y="${Math.floor(i / 5) * cell + cell / 2 + 0.5}" font-size="11" fill="#f5a300" text-anchor="middle" dominant-baseline="central">★</text>`).join("");
      return svg(out);
    },
  },
  kakuro: {
    color: "#00838f",
    art: () => {
      // Dark total squares with a diagonal, and white squares with numbers.
      const cells = [["", ""], ["4", ""], ["9", ""], ["", "3"], [1, 0], [2, 0], ["", "16"], [3, 0], [7, 0]]; // [down, across] totals, or a number
      let out = "";
      const cell = 19;
      cells.forEach((v, i) => {
        const x = (i % 3) * (cell + 1.5);
        const y = Math.floor(i / 3) * (cell + 1.5);
        if (typeof v[0] === "number") {
          out += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${W}"/><text x="${x + cell / 2}" y="${y + cell / 2 + 0.5}" font-size="11" fill="#006064" text-anchor="middle" dominant-baseline="central" font-weight="700">${v[0]}</text>`;
        } else {
          out += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${INK}"/>`;
          if (v[0] || v[1]) out += `<path d="M${x + 2} ${y + cell - 2}L${x + cell - 2} ${y + 2}" stroke="rgba(255,255,255,0.5)" stroke-width="1"/>`;
          if (v[1]) out += `<text x="${x + cell - 3}" y="${y + 6}" font-size="6.5" fill="#fff" text-anchor="end" dominant-baseline="central" font-weight="700">${v[1]}</text>`;
          if (v[0]) out += `<text x="${x + 3}" y="${y + cell - 5}" font-size="6.5" fill="#fff" dominant-baseline="central" font-weight="700">${v[0]}</text>`;
        }
      });
      return svg(out);
    },
  },
  cages: {
    color: "#ad1457",
    art: () => {
      // A 3×3 corner: white squares, thick cage outlines, targets in the corners.
      const digits = [3, 1, 2, 1, 2, 3, 2, 3, 1];
      const cell = 20;
      let out = `<rect width="60" height="60" rx="6" fill="${W}"/>`;
      digits.forEach((d, i) => { out += `<text x="${(i % 3) * cell + cell / 2}" y="${Math.floor(i / 3) * cell + cell / 2 + 3}" font-size="10" fill="#880e4f" text-anchor="middle" dominant-baseline="central" font-weight="700">${d}</text>`; });
      out += `<path d="M40 0V20H20V60M0 40H20M40 20V60M40 40H60" stroke="${INK}" stroke-width="2.4" fill="none"/>`;
      for (const [x, y, t] of [[2, 2, "4+"], [42, 2, "2"], [22, 22, "6×"], [2, 42, "2−"], [42, 22, "3+"]]) out += `<text x="${x}" y="${y + 4}" font-size="6" fill="${INK}" font-weight="800">${t}</text>`;
      return svg(out);
    },
  },
  loop: {
    color: "#6d4c41",
    art: () => {
      // Dots, a loop, and a few numbers.
      const step = 13;
      let out = "";
      out += `<path d="M4 4H30V17H43V43H17V30H4Z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/>`;
      for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) out += `<circle cx="${4 + c * step}" cy="${4 + r * step}" r="1.8" fill="rgba(255,255,255,0.75)"/>`;
      for (const [x, y, n] of [[10.5, 10.5, 3], [36.5, 23.5, 2], [10.5, 36.5, 1], [49.5, 49.5, 0]]) out += `<text x="${x}" y="${y + 0.5}" font-size="8" fill="#fff" text-anchor="middle" dominant-baseline="central" font-weight="800">${n}</text>`;
      return svg(out);
    },
  },
  "peg-jump": {
    color: "#bf7130",
    art: () => {
      const holes = [[30, 8], [22, 22], [38, 22], [14, 36], [30, 36], [46, 36], [6, 50], [22, 50], [38, 50], [54, 50]];
      return svg(holes.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="5.6" fill="${[4, 7].includes(k) ? "#7a4f25" : "#e5533d"}" stroke="#fff" stroke-width="1.6"/>`).join(""));
    },
  },
};

/** The tile colour for a game (a fallback for any game without art). */
export const tileColor = (id) => ART[id]?.color || "#5c6bc0";

/** The tile picture for a game, or "" (the tile then shows the game's emoji). */
export const tileArt = (id) => ART[id]?.art() || "";
