// Everything is saved in this browser's localStorage. Reads never throw: private browsing or
// blocked storage just means progress isn't kept.
const PREFIX = "logicPuzzles_";

export const KEYS = {
  stats: "stats",
  daily: "daily",
  weekly: "weekly",
  events: "events",
  archive: "archive",
  trophies: "trophies",
  current: "current",
  theme: "theme",
  helpSeen: "helpSeen",
};

export function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the game still works, it just isn't saved.
  }
}

// Asks the browser to keep this site's storage, so streaks and medals aren't cleared to free up
// space. Chrome and Edge decide quietly (usually yes for an installed app or a site played
// often); Firefox may ask the player, so this runs after a solve rather than at startup. Asked at
// most once per visit, and skipped once granted or where the browser has no such request.
let persistAsked = false;
export async function requestPersistentStorage() {
  if (persistAsked) return;
  persistAsked = true;
  try {
    const storage = navigator.storage;
    if (!storage?.persist) return;
    if (storage.persisted && (await storage.persisted())) return;
    await storage.persist();
  } catch {
    // Not available here (old browser, private window): progress is still saved as usual.
  }
}
