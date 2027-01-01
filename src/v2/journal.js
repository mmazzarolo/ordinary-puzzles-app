import { migrate, restored } from "./game";

export const slots = ["@ordinary-puzzles/2/a", "@ordinary-puzzles/2/b"];
const legacy = [
  "puzzleProgress",
  "playedPuzzles",
  "completedPuzzles",
  "boardState",
];
function readSlot(raw) {
  if (raw == null) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (parsed?.data?.version > 1)
    throw Error("A newer version saved this game.");
  if (!Number.isSafeInteger(parsed?.generation) || parsed.generation < 1)
    return null;
  const data = restored(parsed.data);
  return data ? { data, generation: parsed.generation } : null;
}
export async function openJournal(storage) {
  const values = await Promise.all(slots.map((key) => storage.getItem(key)));
  const best = values
    .map(readSlot)
    .filter(Boolean)
    .sort((a, b) => b.generation - a.generation)[0];
  let data = best?.data,
    generation = best?.generation ?? 0;
  if (!data) {
    if (values.some((s) => s !== null))
      throw Error("Couldn’t read either saved copy.");
    const old = await Promise.all(legacy.map((key) => storage.getItem(key)));
    // The versioned document is authoritative. Never write past an
    // unreadable or newer schema. Pre-document lists and the draft are
    // independent. A torn optional value must not hide the other keys.
    // No migration writes back into any of the original keys.
    const decoded = old.map((raw, i) => {
      if (raw == null) return null;
      if (i === 0) return JSON.parse(raw);
      try {
        return JSON.parse(raw);
      } catch {
        return null;
      }
    });
    data = migrate(...decoded);
  }
  // Serialize writes. Keep the last good slot intact even after a failed write.
  // While busy we only need the newest complete snapshot.
  let queued = null,
    busy = false;
  async function save(next, report) {
    queued = next;
    if (busy) return;
    busy = true;
    while (queued) {
      const snapshot = queued;
      queued = null;
      const n = generation + 1;
      try {
        await storage.setItem(
          slots[n % 2],
          JSON.stringify({ generation: n, data: snapshot }),
        );
        generation = n;
        report(false);
      } catch {
        report(true);
      }
    }
    busy = false;
  }
  return { data, save };
}
