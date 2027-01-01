import { openJournal, slots } from "./journal";
import { known, decode, byId } from "./catalog";
import { edit, openPuzzle } from "./game";
import { legal, solved } from "./rules";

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
  let watched = slots;
  let stale = false;
  const journal = await openJournal({
    getItem(key) {
      const value = store.getItem(key);
      seen.set(key, value);
      return value;
    },
    setItem(key, value) {
      if (watched.some((k) => seen.get(k) !== store.getItem(k))) stale = true;
      if (stale) throw Error("Game changed in another tab");
      store.setItem(key, value);
      seen.set(key, value);
      watched = slots;
    },
  });
  const first = slots.every((key) => seen.get(key) === null);
  if (first) {
    // A still-open classic game may save after migration but before our
    // first checkpoint. After that checkpoint only the journal is used.
    watched = [...seen.keys()];
    const prefs = journal.data.prefs;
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

// Shared pages store only the previous path for each move. Walk backwards
// to reconstruct the actual Undo order, falling back to the validated
// positions if the history is missing or damaged.
function withHistory(board, draft, source) {
  if (!Array.isArray(source) || !source.length) return draft;
  const paths = { ...draft.paths };
  const history = [];
  let removals = 0;
  for (const move of source.slice(-500).reverse()) {
    const { o, before } = move || {};
    if (
      !Number.isInteger(o) ||
      !legal(board, paths, o, before) ||
      before.length > +board.raw[o]
    )
      return draft;
    const after = paths[o];
    if (
      before.length === after.length &&
      before.every((v, i) => v === after[i])
    )
      return draft;
    paths[o] = before;
    // No earlier move on an unfinished shared board can already have won.
    if (solved(board, paths)) return draft;
    if (before.length > 1 && after.length === 1) removals++;
    history.push({ o, before, after });
  }
  return {
    ...draft,
    history: history.reverse(),
    moves: history.length,
    removals,
  };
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
      if (
        !Array.isArray(path) ||
        !path.includes(i) ||
        path.length > +board.raw[i]
      )
        return next;
      if (path.length > 1) {
        const updated = edit(board, draft, { o: i, path });
        if (updated === draft) return next;
        draft = updated;
      }
    }
    if (!solved(board, draft.paths))
      return { ...next, draft: withHistory(board, draft, source.history) };
  } catch {
    /* A broken invitation never blocks starting the clean board. */
  }
  return next;
}
