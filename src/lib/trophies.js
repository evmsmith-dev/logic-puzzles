// Trophies earned by playing: streak milestones, an all-rounder badge for solving every game,
// a badge per twist, and a badge per game for a Hard puzzle solved without a hint.
// Pure functions over plain objects. Once earned, a trophy is saved with the day it was earned
// (the `trophies` storage key), so it stays even if the progress that earned it is later lost
// (a broken streak, or daily history older than two years).

/** Days in a row that earn a streak milestone. */
export const STREAK_MILESTONES = [7, 30, 100];

/** True once a level has been solved (Peg Jump: finished with one peg). */
export const levelDone = (stats, puzzleId, level) => {
  const entry = stats[puzzleId]?.[level];
  return Boolean(entry?.solved > 0 || entry?.bestScore === 1);
};

/**
 * Every trophy and whether its goal is met now: [{ id, group, met, puzzle?, progress? }].
 * `group` is "streak", "all", "twist" or "hard". Everything comes from progress already saved, so
 * players who did these things before trophies existed get them straight away:
 * - a Hard puzzle solved without a hint is one with a best time (hinted solves never set one);
 * - a twist or game is solved when any of its levels has been.
 */
export function trophyGoals(puzzles, stats, bestStreak) {
  const goals = STREAK_MILESTONES.map((days) => ({
    id: `streak-${days}`, group: "streak", days, met: bestStreak >= days, progress: Math.min(bestStreak, days),
  }));
  const played = puzzles.filter((puzzle) => Object.keys(stats[puzzle.id] || {}).some((level) => levelDone(stats, puzzle.id, level)));
  goals.push({ id: "all-games", group: "all", met: played.length === puzzles.length, progress: played.length, of: puzzles.length });
  for (const puzzle of puzzles.filter((p) => p.twist)) {
    goals.push({ id: `twist-${puzzle.id}`, group: "twist", puzzle, met: levelDone(stats, puzzle.id, "twist") });
  }
  for (const puzzle of puzzles) {
    const best = stats[puzzle.id]?.hard?.bestTime;
    goals.push({ id: `hard-${puzzle.id}`, group: "hard", puzzle, met: best != null, bestTime: best ?? null });
  }
  return goals;
}

/**
 * Saves the trophies whose goals are met. Returns { trophies, fresh }: the saved trophies
 * ({ [id]: day earned }) and the goals earned just now. A saved trophy is never taken away.
 */
export function earnTrophies(trophies, goals, today) {
  const fresh = goals.filter((goal) => goal.met && !trophies?.[goal.id]);
  if (!fresh.length) return { trophies: trophies || {}, fresh };
  const next = { ...trophies };
  for (const goal of fresh) next[goal.id] = today;
  return { trophies: next, fresh };
}

/** A short name for a trophy, for "New trophy: …". */
export function trophyName(goal) {
  if (goal.group === "streak") return `${goal.days}-day streak`;
  if (goal.group === "all") return "All-rounder";
  if (goal.group === "twist") return `${goal.puzzle.name} twist`;
  return `${goal.puzzle.name} Hard, no hints`;
}
