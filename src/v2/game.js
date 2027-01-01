import { byId, decode, encode, known, tiers } from "./catalog";
import { initial, legal, solved } from "./rules";
import {
  resolvePuzzleProgress,
  appendSolveRecord,
} from "../op-utils/puzzleHistory";
import { getPackRecords } from "../op-puzzle-pack";

export const preferences = {
  palette: "cobalt",
  appearance: "auto",
  volume: 3,
  musicVolume: 2,
  haptics: true,
  reduce: false,
  classic: false,
};
export const touch = (ids, id) => [...ids.filter((x) => x !== id), id];
const count = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : 0);
const same = (a, b) => a.length === b.length && a.every((v, k) => v === b[k]);

export function fresh(b) {
  return {
    id: b.id,
    paths: initial(b),
    history: [],
    moves: 0,
    removals: 0,
    ms: 0,
    resumed: false,
    revision: 0,
    epoch: 0,
  };
}

export function edit(b, draft, change) {
  const { o, path, revision } = change;
  if (
    (revision !== undefined &&
      (revision !== draft.revision + 1 || change.epoch !== draft.epoch)) ||
    !legal(b, draft.paths, o, path)
  )
    return draft;
  const before = draft.paths[o];
  if (same(before, path)) return draft;
  return {
    ...draft,
    paths: { ...draft.paths, [o]: path },
    revision: draft.revision + 1,
    // Direct edits (erase/keyboard) and Undo invalidate every prediction
    // still travelling from the UI thread, even one with the next revision.
    epoch: revision === undefined ? draft.epoch + 1 : draft.epoch,
    history: [...draft.history.slice(-499), { o, before, after: path }],
    moves: draft.moves + 1,
    removals: draft.removals + Number(before.length > 1 && path.length === 1),
  };
}
export function rewind(d) {
  const last = d.history.at(-1);
  return last
    ? {
        ...d,
        paths: { ...d.paths, [last.o]: last.before },
        history: d.history.slice(0, -1),
        revision: d.revision + 1,
        epoch: d.epoch + 1,
      }
    : d;
}
// A save stores the entire collection in one row. Keep every parked
// position and timer, but give recent boards priority for undo. The active
// board keeps its own 500-edit allowance.
function limitParkedUndo(paused) {
  let left = 2000;
  const kept = paused.slice();
  for (let i = kept.length - 1; i >= 0; i--) {
    const d = kept[i];
    if (d.history.length > left)
      kept[i] = { ...d, history: left ? d.history.slice(-left) : [] };
    left -= kept[i].history.length;
  }
  return kept;
}

// Opening a link is reversible. Keep each interrupted puzzle's moves,
// undo history and clock. Resuming by ID also works after a cold launch.
export function openPuzzle(state, id, keepCurrent = true) {
  if (!known(id) || state.draft?.id === id) return state;
  const paused = state.paused || [];
  const found = paused.find((d) => d.id === id);
  const remaining = paused.filter((d) => d.id !== id);
  const d = state.draft;
  if (
    keepCurrent &&
    d &&
    (d.moves ||
      d.history.length ||
      Object.values(d.paths).some((path) => path.length > 1))
  )
    remaining.push({ ...d, resumed: true });
  return {
    ...state,
    paused: limitParkedUndo(remaining),
    draft: found || fresh(decode(byId[id])),
  };
}

export function finish(state, b, d, at = Date.now()) {
  if (!solved(b, d.paths)) throw Error("Incomplete board");
  const { id, tier: mode } = b;
  const event = {
    id,
    mode,
    at,
    moves: d.moves,
    ms: Math.round(d.ms),
    removals: d.removals,
    resumed: d.resumed,
  };
  return {
    ...state,
    ids: touch(state.ids, id),
    played: touch(state.played, id),
    draft: state.paused?.at(-1) || null,
    paused: state.paused?.slice(0, -1) || [],
    recent: touch(state.recent, id),
    prints: { ...state.prints, [id]: encode(b, d.paths) },
    solves: appendSolveRecord(state.solves, event),
  };
}

export function importDraft(saved, solves) {
  if (!known(saved?.puzzleId)) return null;
  const b = decode(byId[saved.puzzleId]),
    last = solves.at(-1);
  if (saved.mode !== b.tier || (last?.id === b.id && saved.savedAt <= last.at))
    return null;
  const d = fresh(b);
  function index(id) {
    if (typeof id !== "string" || !/^(\d+):(\d+)$/.test(id)) return -1;
    const [r, c] = id.split(":").map(Number);
    return r < b.h && c < b.w ? r * b.w + c : -1;
  }
  const list = (ids) =>
    Array.isArray(ids) ? ids.map(index).sort((a, b) => a - b) : [];
  if (Array.isArray(saved.lines))
    for (const l of saved.lines) {
      const o = index(l?.origin),
        p = list(l?.cells);
      if (d.paths[o]?.length === 1 && legal(b, d.paths, o, p)) d.paths[o] = p;
    }
  // Only the progress document can establish completion. A finished
  // snapshot would otherwise open a locked board with no result screen.
  if (solved(b, d.paths)) return null;
  if (Array.isArray(saved.history)) {
    const h = saved.history.slice(-500).map((l) => ({
      o: index(l?.lineId),
      before: list(l?.before),
      after: list(l?.after),
    }));
    if (validUndo(b, d.paths, h)) d.history = h;
  }
  return {
    ...d,
    moves: Math.max(count(saved.commitCount), d.history.length),
    removals: count(saved.removalCount),
    ms: count(saved.elapsedMs),
    resumed: true,
  };
}

function validUndo(b, paths, h) {
  const test = { ...paths };
  for (let j = h.length - 1; j >= 0; j--) {
    const item = h[j];
    if (
      !item ||
      !Array.isArray(item.after) ||
      !test[item.o] ||
      !same(item.after, test[item.o]) ||
      !legal(b, test, item.o, item.before)
    )
      return false;
    test[item.o] = item.before;
  }
  return true;
}

// Only old saves carry points. Solving new boards never earns them.
export function hasImportedScore({ previous }) {
  return Number.isSafeInteger(previous) && previous > 0;
}

export function migrate(stored, legacyPlayed, legacyCompleted, board) {
  const puzzleIds = {
    // The old final message saved index zero in 1.4 and its ID in 1.5.
    tutorial: ["c59272a8a41f"],
    ...Object.fromEntries(
      tiers.map((t) => [t, getPackRecords(t).map((r) => r.id)]),
    ),
  };
  if (
    stored != null &&
    (!Number.isInteger(stored.version) || stored.version < 2)
  )
    throw Error("Unreadable progress");
  const data = resolvePuzzleProgress({
    stored,
    legacyPlayed,
    legacyCompleted,
    puzzleIds,
  });
  if (data.readOnly) throw Error("Newer progress");
  const ids = tiers.flatMap((t) => data.completed[t]);
  const played = tiers.flatMap((t) => data.played[t]);
  const done = new Set(ids);
  const recent = [
    ...new Set(
      data.solves
        .map((s) => s.id)
        .reverse()
        .filter((id) => done.has(id)),
    ),
  ].reverse();
  const draft = importDraft(board, data.solves);
  const returning = !!(stored || legacyPlayed || legacyCompleted || draft);
  return {
    version: 1,
    ids,
    played,
    recent,
    solves: data.solves.filter((event) => known(event.id)),
    prints: {},
    previous: ids.length
      ? ids.reduce((sum, id) => sum + byId[id].points, 0)
      : null,
    draft,
    lessons: 0,
    tutorialComplete: data.completed.tutorial.length > 0,
    prefs: {
      ...preferences,
      classic: returning,
    },
  };
}

// Most solutions match the verified catalog. Archived boards can also
// have valid alternative finishes, so validate those against the rules.
function validPrint(id, code) {
  const row = byId[id];
  if (code === row.code) return true;
  if (
    typeof code !== "string" ||
    code.length !== row.code.length ||
    !/^[a-f\d]+$/.test(code)
  )
    return false;
  const board = decode(row, code);
  const paths = initial(board);
  for (const { i, cells } of board.lines) {
    if (!legal(board, paths, i, cells)) return false;
    paths[i] = cells;
  }
  return solved(board, paths);
}

// Catalog additions can use the current save schema. Treat an unfamiliar
// puzzle ID as a downgrade, never as permission to overwrite that slot
// with an older checkpoint. Malformed fields still use ordinary recovery.
function readableId(id) {
  if (known(id)) return true;
  if (typeof id === "string" && /^[0-9a-f]{12}$/i.test(id))
    throw Error("A newer puzzle catalog saved this game.");
  return false;
}

export function restored(state) {
  if (
    !state ||
    state.version !== 1 ||
    !state.prefs ||
    !state.prints ||
    typeof state.prints !== "object" ||
    Array.isArray(state.prints) ||
    !Array.isArray(state.solves)
  )
    return null;
  if (
    !["cobalt", "poppy", "ordinary", "grove"].includes(state.prefs.palette) ||
    !["night", "day", "auto"].includes(state.prefs.appearance)
  )
    return null;
  if (
    ![state.ids, state.played, state.recent].every(
      (ids) => Array.isArray(ids) && ids.every(readableId),
    )
  )
    return null;
  const prints = {};
  for (const [id, code] of Object.entries(state.prints)) {
    if (!readableId(id)) return null;
    if (validPrint(id, code)) prints[id] = code;
  }
  const solves = state.solves
    .filter(
      (event) =>
        readableId(event?.id) &&
        Number.isFinite(event.at) &&
        ["moves", "ms", "removals"].every(
          (key) => event[key] == null || Number.isFinite(event[key]),
        ),
    )
    .slice(-5000);
  const ids = new Set();
  const recovered = [];
  function recover(d) {
    if (!d || !readableId(d.id) || !d.paths) return false;
    const b = decode(byId[d.id]),
      paths = initial(b);
    for (const { i } of b.lines) {
      if (!legal(b, paths, i, d.paths[i])) return false;
      paths[i] = d.paths[i];
    }
    if (solved(b, paths)) return true;
    if (ids.has(d.id)) return false;
    ids.add(d.id);
    const history =
      Array.isArray(d.history) && validUndo(b, paths, d.history)
        ? d.history.slice(-500)
        : [];
    recovered.push({
      ...d,
      paths,
      history,
      revision: 0,
      epoch: 0,
      resumed: true,
      ms: count(d.ms),
      moves: count(d.moves),
      removals: count(d.removals),
    });
    return true;
  }
  // Keep the stack in resume order. If a solved draft was left behind,
  // resume the last valid parked board just as finish() would.
  const paused = state.paused ?? [];
  if (!Array.isArray(paused) || !paused.every(recover)) return null;
  if (state.draft && !recover(state.draft)) return null;
  const draft = recovered.pop() ?? null;
  const prefs = { ...state.prefs };
  if (!Number.isInteger(prefs.volume) || prefs.volume < 0 || prefs.volume > 5)
    prefs.volume = 0;
  for (const key of ["unmutedVolume", "unmutedMusicVolume"]) {
    if (!Number.isInteger(prefs[key]) || prefs[key] < 1 || prefs[key] > 5)
      delete prefs[key];
  }
  // Only the music switch stores a level to restore. The first audio
  // beta also wrote zero on upgrade, but without that remembered level.
  const explicitlyMuted =
    prefs.musicVolume === 0 && prefs.unmutedMusicVolume !== undefined;
  if (
    !explicitlyMuted &&
    (!Number.isInteger(prefs.musicVolume) ||
      prefs.musicVolume < 1 ||
      prefs.musicVolume > 5)
  )
    prefs.musicVolume = preferences.musicVolume;
  // Earlier versions ended after four lessons. Keep the home screen
  // of a returning player even if the tutorial changes length.
  const tutorialComplete = state.tutorialComplete ?? state.lessons >= 4;
  return {
    ...state,
    solves,
    prints,
    prefs,
    draft,
    paused: limitParkedUndo(recovered),
    tutorialComplete,
  };
}
