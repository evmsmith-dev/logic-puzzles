// Back up and restore progress as a short text code, so streaks, medals, badges and best times
// survive a new phone or cleared browser data. Everything the app saves under its prefix goes
// in (stats, dailies, weekly, events, trophies, settings, the puzzle in progress), as the raw
// saved text, so new keys added later are carried too. No server: the player keeps the code.
const PREFIX = "logicPuzzles_";
const TAG = "LP1:";

const toBase64 = (text) => {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};
const fromBase64 = (code) => {
  const binary = atob(code);
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
};

/** Every saved key (without the prefix) and its raw text, from a Storage-like object. */
export function savedEntries(storage) {
  const data = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(PREFIX)) data[key.slice(PREFIX.length)] = storage.getItem(key);
  }
  return data;
}

/** The backup code for everything saved. `day` is a "YYYY-MM-DD" label shown when restoring. */
export function makeBackup(storage, day) {
  return TAG + toBase64(JSON.stringify({ v: 1, day, data: savedEntries(storage) }));
}

/**
 * Reads a backup code (spaces and line breaks ignored, as a pasted code may wrap).
 * Returns { day, data } or null if it isn't a backup from this app.
 */
export function readBackup(code) {
  const clean = String(code ?? "").replace(/\s+/g, "");
  if (!clean.startsWith(TAG)) return null;
  try {
    const backup = JSON.parse(fromBase64(clean.slice(TAG.length)));
    if (backup?.v !== 1 || typeof backup.data !== "object" || backup.data === null) return null;
    const data = {};
    for (const [key, value] of Object.entries(backup.data)) {
      if (typeof value !== "string") return null;
      JSON.parse(value); // every saved value is JSON; anything else means the code was damaged
      data[key] = value;
    }
    return { day: typeof backup.day === "string" ? backup.day : null, data };
  } catch {
    return null;
  }
}

/** Replaces everything saved with a backup's data. */
export function restoreBackup(storage, { data }) {
  for (const key of Object.keys(savedEntries(storage))) storage.removeItem(PREFIX + key);
  for (const [key, value] of Object.entries(data)) storage.setItem(PREFIX + key, value);
}

/** A rough summary for the restore question: how much the backup holds. */
export function backupSummary({ data }) {
  const read = (key, fallback) => {
    try {
      return data[key] == null ? fallback : JSON.parse(data[key]);
    } catch {
      return fallback;
    }
  };
  const stats = read("stats", {});
  let solved = 0;
  for (const levels of Object.values(stats)) for (const level of Object.values(levels ?? {})) solved += level?.solved ?? 0;
  return { solved, trophies: Object.keys(read("trophies", {})).length, medals: Object.keys(read("weekly", {})).length };
}
