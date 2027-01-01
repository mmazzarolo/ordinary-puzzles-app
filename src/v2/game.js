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
  };
}

export function edit(b, draft, change) {
  const { o, path, revision } = change;
  if (
    (revision !== undefined && revision !== draft.revision + 1) ||
    !legal(b, draft.paths, o, path)
  )
    return draft;
  const before = draft.paths[o];
  if (same(before, path)) return draft;
  return {
    ...draft,
    paths: { ...draft.paths, [o]: path },
    revision: draft.revision + 1,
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
      }
    : d;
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
    paused: remaining,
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
    tutorial: [],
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
    solves: data.solves,
    prints: {},
    previous: ids.length
      ? ids.reduce((sum, id) => sum + byId[id].points, 0)
      : null,
    draft,
    lessons: 0,
    tutorialComplete: false,
    prefs: {
      ...preferences,
      classic: returning,
    },
  };
}

// Validate whole checkpoints before selecting a revision. Recover undo separately.
export function restored(state) {
  if (
    !state ||
    state.version !== 1 ||
    !state.prefs ||
    !state.prints ||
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
      (ids) => Array.isArray(ids) && ids.every(known),
    )
  )
    return null;
  for (const [id, code] of Object.entries(state.prints)) {
    if (
      !known(id) ||
      typeof code !== "string" ||
      code.length !== byId[id].code.length ||
      !/^[a-f\d]+$/.test(code)
    )
      return null;
  }
  const ids = new Set();
  function recover(d) {
    if (!d || ids.has(d.id)) return null;
    ids.add(d.id);
    if (!known(d.id) || !d.paths) return null;
    const b = decode(byId[d.id]),
      paths = initial(b);
    for (const { i } of b.lines) {
      if (!legal(b, paths, i, d.paths[i])) return null;
      paths[i] = d.paths[i];
    }
    const history =
      Array.isArray(d.history) && validUndo(b, paths, d.history)
        ? d.history
        : [];
    return {
      ...d,
      paths,
      history,
      revision: 0,
      resumed: true,
      ms: count(d.ms),
      moves: count(d.moves),
      removals: count(d.removals),
    };
  }
  const draft = state.draft ? recover(state.draft) : null;
  if (state.draft && !draft) return null;
  const paused = state.paused ?? [];
  if (!Array.isArray(paused)) return null;
  const recovered = paused.map(recover);
  if (recovered.includes(null)) return null;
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
  return { ...state, prefs, draft, paused: recovered, tutorialComplete };
}
