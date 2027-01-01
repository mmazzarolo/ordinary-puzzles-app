import { openJournal, slots } from "./journal";
import { known, decode, byId } from "./catalog";
import { edit, openPuzzle } from "./game";
import { solved } from "./rules";

// Old keys are read-only. Detect another tab saving even if its storage
// event hasn't arrived yet, and never write an older snapshot over it.
export async function load() {
  const journal = await read();
  const link = new URLSearchParams(location.search).get("p");
  if (link !== null) {
    if (known(link)) {
      journal.data = fromLink(journal.data, link);
      journal.linked = true;
    } else journal.missing = true;
    const url = new URL(location.href);
    url.searchParams.delete("p");
    history.replaceState(null, "", url);
  }
  return journal;
}

async function read() {
  let store;
  try {
    store = window.localStorage;
    store.getItem(slots[0]);
  } catch {
    return {
      ...(await openJournal({ getItem: () => null })),
      temporary: true,
      save() {},
    };
  }
  const seen = new Map();
  let stale = false;
  const journal = await openJournal({
    getItem(key) {
      const value = store.getItem(key);
      seen.set(key, value);
      return value;
    },
    setItem(key, value) {
      if (slots.some((k) => seen.get(k) !== store.getItem(k))) stale = true;
      if (stale) throw Error("Game changed in another tab");
      store.setItem(key, value);
      seen.set(key, value);
    },
  });
  const first = slots.every((key) => seen.get(key) === null);
  if (first) {
    const prefs = journal.data.prefs;
    try {
      const previous = JSON.parse(seen.get("completedPuzzles"));
      if (previous?.tutorial?.length) journal.data.tutorialComplete = true;
    } catch {
      /* Optional, independent tutorial flag. */
    }
    try {
      const home = JSON.parse(store.getItem("ordinary/home/theme"));
      if (["cobalt", "poppy", "grove", "ordinary"].includes(home?.palette))
        prefs.palette = home.palette;
      if (home?.mode === "dark" || home?.mode === "light")
        prefs.appearance = home.mode === "dark" ? "night" : "day";
    } catch {
      /* Keep the default theme. */
    }
  }
  return { ...journal, changed: () => stale };
}

// A shared puzzle can be continued in the full game. Never import over an
// existing draft or record a solve on the strength of external storage.
export function fromLink(data, id) {
  const existing =
    data.draft?.id === id || data.paused?.some((d) => d.id === id);
  const next = openPuzzle(data, id);
  if (existing || data.ids.includes(id)) return next;
  try {
    const source = JSON.parse(localStorage.getItem("ordinary/shared/1/" + id));
    if (!source?.paths) return next;
    const board = decode(byId[id]);
    let draft = next.draft;
    for (const { i } of board.lines) {
      const path = source.paths[i];
      if (!Array.isArray(path) || path.length > +board.raw[i]) return next;
      if (path.length > 1) {
        const updated = edit(board, draft, { o: i, path });
        if (updated === draft) return next;
        draft = updated;
      }
    }
    if (!solved(board, draft.paths)) return { ...next, draft };
  } catch {
    /* A broken invitation never blocks starting the clean board. */
  }
  return next;
}
