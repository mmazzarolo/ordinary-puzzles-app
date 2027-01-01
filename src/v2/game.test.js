import {
  byId,
  decode,
  encode,
  deal,
  records,
  tiers,
  lessons,
  searchPrints,
} from "./catalog";
import {
  hasImportedScore,
  migrate,
  restored,
  fresh,
  edit,
  rewind,
  finish,
} from "./game";
import { start, stroke, lift, solved, at, update } from "./rules";
import { openJournal, slots } from "./journal";
import { getPackRecords } from "../op-puzzle-pack";

const blank = migrate(),
  b = decode(records[0]);
const legacy = {
  mode: "small",
  puzzleId: b.id,
  lines: [{ origin: "0:1", cells: ["0:1", "0:0"] }],
  history: [{ lineId: "0:1", before: ["0:1"], after: ["0:1", "0:0"] }],
  commitCount: 1,
  elapsedMs: 3115,
  savedAt: 30,
};
const old = {
  version: 4,
  played: { small: [b.id] },
  completed: { small: [b.id, b.id] },
  solves: [{ id: b.id, at: 1, ms: 82, moves: 5 }],
};

function draw(b, d, o, p) {
  const g = start(d.paths, o, b.raw);
  const move = lift(d.paths, b.w, { down: o, g }, null, p, false).edit;
  if (!move) throw Error(b.id + " cannot extend " + o + " to " + p);
  return edit(b, d, move);
}
function solve(b) {
  let d = fresh(b);
  for (const l of b.lines) {
    for (const p of [l.cells[0], l.cells.at(-1)])
      if (l.i !== p) d = draw(b, d, l.i, p);
  }
  if (!solved(b, d.paths) || encode(b, d.paths) !== b.code)
    throw Error("Unsound print " + b.id);
  return d;
}

test("all active and archive layouts are playable through B and round trip their actual ink", () => {
  expect(new Set(records.map((r) => r.id)).size).toBe(1414);
  for (const tier of tiers) {
    const pool = records.filter((r) => r.tier === tier && !r.retired);
    expect(pool).toHaveLength(300);
    expect(new Set(pool.map((r) => r.name)).size).toBe(300);
  }
  for (const r of records) solve(decode(r));
});
test("all 297 originals keep indices, scores, names and availability", () => {
  const vintage = { small: [], medium: [], large: [] };
  for (const t of Object.keys(vintage))
    vintage[t] = Array.from({ length: 99 }, (_, i) => i);
  const state = migrate(null, vintage, vintage);
  expect(state.ids).toHaveLength(297);
  expect(state.previous).toBe(10450);
  expect(state.ids.every((id) => !byId[id].retired)).toBe(true);
  expect(state.recent).toEqual([]);
  expect(state.prefs).toMatchObject({ palette: "cobalt", classic: true });
  expect(state.ids).toEqual(
    tiers.flatMap((t) =>
      getPackRecords(t)
        .filter((r) => r.curated)
        .map((r) => r.id),
    ),
  );
});

test("the legacy tutorial marker carries over without earning points or a solve", () => {
  const firstLesson = require("../op-core/puzzles.json").tutorial[0].id;
  for (const state of [
    migrate(null, null, { tutorial: [0] }),
    migrate({ version: 4, completed: { tutorial: [firstLesson] } }),
  ]) {
    expect(restored(state).tutorialComplete).toBe(true);
    expect(state.ids).toEqual([]);
    expect(state.solves).toEqual([]);
    expect(hasImportedScore(state)).toBe(false);
  }
  expect(migrate(null, { tutorial: [0] }).tutorialComplete).toBe(false);
  expect(migrate(null, null, { tutorial: [88] }).tutorialComplete).toBe(false);
  expect(
    migrate({ version: 4 }, null, { tutorial: [0] }).tutorialComplete,
  ).toBe(false);
});
test("Cobalt is the starting palette and saved 2.0 choices survive relaunch", () => {
  expect(blank.prefs).toMatchObject({ palette: "cobalt", classic: false });
  for (const palette of ["ordinary", "poppy", "grove", "cobalt"]) {
    const prefs = { ...blank.prefs, palette, appearance: "night" };
    expect(restored({ ...blank, prefs }).prefs).toEqual(prefs);
  }
});
test("a full journey through every tier deals 300 distinct eligible games and cycles", () => {
  for (const t of tiers) {
    const ids = [];
    for (let j = 0; j < 300; j++) {
      const id = deal({ ...blank, ids, played: ids }, t, () => 0.29);
      if (!id || ids.includes(id) || byId[id].retired)
        throw Error("Bad pick " + id);
      ids.push(id);
    }
    expect(deal({ ...blank, ids, played: ids }, t)).toBe(ids[0]);
  }
});
test("the seven original tutorials are playable with no free completion", () => {
  const original = require("../op-core/puzzles.json").tutorial.filter(
    (t) => t.data,
  );
  expect(lessons).toHaveLength(7);
  expect(lessons.map(({ b }) => b.raw)).toEqual(
    original.map((t) => t.data.join("")),
  );
  const plans = [
    [[7, 4]],
    [
      [0, 3],
      [4, 5],
    ],
    [
      [2, 14],
      [3, 11],
      [12, 0],
    ],
    [[9, 1]],
    [
      [5, 4],
      [5, 6],
    ],
    [
      [0, 1],
      [4, 12],
      [7, 3],
      [7, 15],
    ],
    [
      [1, 0],
      [1, 3],
      [4, 5],
      [10, 9],
      [21, 19],
      [23, 11],
    ],
  ];
  lessons.forEach(({ b }, i) => {
    let d = fresh(b);
    for (const [o, p] of plans[i]) {
      expect(solved(b, d.paths)).toBe(false);
      d = draw(b, d, o, p);
    }
    expect(solved(b, d.paths)).toBe(true);
    expect(d.paths).toEqual(solve(b).paths);
  });
});

test("finishing the old tutorial stays complete, new players need all seven", () => {
  const old = { ...blank, lessons: 4 };
  delete old.tutorialComplete;
  expect(restored(old).tutorialComplete).toBe(true);
  expect(restored({ ...old, lessons: 3 }).tutorialComplete).toBe(false);
  expect(restored({ ...blank, lessons: 4 }).tutorialComplete).toBe(false);
  expect(
    restored({ ...blank, lessons: 7, tutorialComplete: true }).tutorialComplete,
  ).toBe(true);
});

test("two ends, taps, release outside, line collision, classic erase and undo", () => {
  const d = draw(b, fresh(b), 1, 3),
    paths = d.paths;
  const tap = (i, selected, classic = false) =>
    lift(
      paths,
      b.w,
      { down: i, g: start(paths, i, b.raw) },
      selected,
      i,
      classic,
    );
  const selected = tap(1).selected;
  expect(tap(0, selected).edit.path).toEqual([0, 1, 2, 3]);
  expect(tap(1, selected).edit.path).toEqual([1]);
  expect(tap(1, null, true).edit.path).toEqual([1]);
  expect(tap(4, selected).selected.o).toBe(4);
  expect(stroke(paths, b.w, 1, 5, 1)).toBe(null);
  expect(stroke(paths, b.w, 1, 8, 1)).toBe(null);
  expect(update(paths, b.w, selected, 8).invalid).toBe(true);
  expect(at(-0.01, 2, 40, b.w, b.h)).toBe(-1);
  expect(
    lift(paths, b.w, { down: 1, g: selected }, null, -1, false).edit,
  ).toBeUndefined();
  expect(edit(b, d, { o: 1, path: [0, 1], revision: 1 })).toBe(d);
  expect(edit(b, d, { o: 1, path: [1, 3] })).toBe(d);
  expect(rewind(d).paths).toEqual(fresh(b).paths);
});
test("a replay records a second event but still owns only one print", () => {
  const one = finish(blank, b, solve(b), 1);
  const two = finish(one, b, solve(b), 2);
  expect(two.ids).toEqual([b.id]);
  expect(two.recent).toEqual([b.id]);
  expect(two.prints[b.id]).toBe(b.code);
  expect(two.solves).toHaveLength(2);
  expect(two.draft).toBeNull();
});
test("legacy drafts restore unsorted cells, valid history and elapsed time, excluding stale drafts", () => {
  const state = migrate(old, null, null, legacy);
  expect(state.draft.ms).toBe(3115);
  expect(state.draft.paths[1]).toEqual([0, 1]);
  expect(rewind(state.draft).paths[1]).toEqual([1]);
  expect(state.ids).toEqual([b.id]);
  expect(migrate(old, null, null, { ...legacy, savedAt: 0 }).draft).toBeNull();
  const damaged = migrate(old, null, null, {
    ...legacy,
    history: [{ ...legacy.history[0], before: ["0:1", "0:4"] }],
  });
  expect(damaged.draft.history).toEqual([]);
  expect(damaged.draft.paths[1]).toEqual([0, 1]);
  expect(
    restored({ ...state, draft: { ...state.draft, paths: {} } }),
  ).toBeNull();
});
test("retired saves remain playable and never reenter the deal", () => {
  const row = records.find((r) => r.retired);
  const state = migrate(
    { version: 3, played: {}, completed: { [row.tier]: [row.id] } },
    null,
    null,
    { puzzleId: row.id, mode: row.tier, lines: [] },
  );
  expect(state.draft.id).toBe(row.id);
  expect(state.ids).toEqual([row.id]);
  expect(deal(state, row.tier)).not.toBe(row.id);
});

test("the old score link requires imported points, even after new solves", () => {
  for (const previous of [undefined, null, 0, -1, "42"]) {
    expect(hasImportedScore({ previous })).toBe(false);
  }
  expect(hasImportedScore(finish(blank, b, solve(b)))).toBe(false);
  expect(hasImportedScore(migrate(null, { small: [b.id] }))).toBe(false);
  const imported = migrate(old, null, null, null);
  expect(hasImportedScore(imported)).toBe(true);
  expect(hasImportedScore(restored(finish(imported, b, solve(b))))).toBe(true);
});

function memory(values = {}) {
  return {
    values,
    getItem: async (k) => values[k] ?? null,
    setItem: async (k, v) => {
      values[k] = v;
    },
  };
}
test("a torn latest save recovers from its predecessor, legacy keys stay byte identical", async () => {
  const original = {
    boardState: JSON.stringify(legacy),
    puzzleProgress: JSON.stringify(old),
  };
  const device = memory({ ...original });
  const j = await openJournal(device);
  await j.save(j.data, () => {});
  await j.save(finish(j.data, b, solve(b)), () => {});
  expect((await openJournal(device)).data.draft).toBeNull();
  device.values[slots[0]] = "{";
  expect((await openJournal(device)).data.draft.paths[1]).toEqual([0, 1]);
  expect(device.values).toMatchObject(original);
});

test("a completed legacy board is not resumed or counted as a new solve", () => {
  const cell = (i) => Math.floor(i / b.w) + ":" + (i % b.w);
  const state = migrate(
    null,
    null,
    { medium: [0] },
    {
      ...legacy,
      lines: b.lines.map(({ i, cells }) => ({
        origin: cell(i),
        cells: cells.map(cell),
      })),
    },
  );
  expect(state.draft).toBeNull();
  expect(state.ids).toEqual([getPackRecords("medium")[0].id]);
  expect(state.solves).toEqual([]);
});

test("completed snapshots leave valid progress and the other interrupted boards intact", async () => {
  const active = draw(b, fresh(b), 1, 3);
  const other = decode(records[1]);
  const parked = fresh(other);
  const complete = solve(decode(records[2]));
  const state = finish(blank, b, solve(b), 100);
  const load = async (draft, paused) => {
    const saved = { ...state, draft, paused };
    const j = await openJournal(
      memory({
        [slots[0]]: JSON.stringify({ generation: 2, data: saved }),
        [slots[1]]: JSON.stringify({ generation: 1, data: blank }),
      }),
    );
    expect(j.data.ids).toEqual(state.ids);
    expect(j.data.solves).toEqual(state.solves);
    expect(j.data.prints).toEqual(state.prints);
    return j.data;
  };
  expect((await load(complete, [])).draft).toBeNull();
  for (const restored of [
    await load(complete, [parked, active]),
    await load(active, [complete, parked]),
  ]) {
    expect(restored.draft.id).toBe(active.id);
    expect(restored.draft.paths).toEqual(active.paths);
    expect(rewind(restored.draft).paths).toEqual(fresh(b).paths);
    expect(restored.paused.map((p) => p.id)).toEqual([parked.id]);
  }
});

test("a newer catalog cannot be overwritten by falling back to an older checkpoint", async () => {
  const id = "deadbeef0113";
  expect(byId[id]).toBeUndefined();
  const previous = JSON.stringify({ generation: 1, data: blank });
  for (const value of [
    { ids: [b.id, id] },
    { played: [id] },
    { recent: [id] },
    { prints: { [id]: "123" } },
    { solves: [{ id, at: 2 }] },
    { draft: { ...fresh(b), id } },
    { paused: [{ ...fresh(b), id }] },
  ]) {
    const newest = JSON.stringify({
      generation: 2,
      data: { ...blank, ...value },
    });
    const original = { [slots[0]]: newest, [slots[1]]: previous };
    const device = memory({ ...original });
    await expect(openJournal(device)).rejects.toThrow(/newer/i);
    expect(device.values).toEqual(original);
  }
});
test("failed, newer and malformed reads cannot initialize a destructive writer", async () => {
  for (const raw of ["{", JSON.stringify({ version: 10 })]) {
    await expect(openJournal(memory({ puzzleProgress: raw }))).rejects.toThrow(
      /newer|JSON|Unexpected|progress|offline/i,
    );
  }
  await expect(
    openJournal(
      memory({ [slots[0]]: '{"generation":7,"data":{"version":2}}' }),
    ),
  ).rejects.toThrow(/newer|JSON|Unexpected|progress|offline/i);
  await expect(
    openJournal({
      getItem: async () => {
        throw Error("offline");
      },
    }),
  ).rejects.toThrow(/newer|JSON|Unexpected|progress|offline/i);
});
test("a failed write does not advance the safe slot, and rapid edits coalesce", async () => {
  const device = memory(),
    j = await openJournal(device),
    events = [];
  const report = (e) => events.push(e);
  await j.save(blank, report);
  const write = device.setItem;
  device.setItem = async () => {
    throw Error("disk full");
  };
  await j.save({ ...blank, lessons: 1 }, report);
  device.setItem = write;
  const pending = j.save({ ...blank, lessons: 2 }, report);
  j.save({ ...blank, lessons: 3 }, report);
  j.save({ ...blank, lessons: 4 }, report);
  await pending;
  expect(events).toEqual([false, true, false, false]);
  expect((await openJournal(device)).data.lessons).toBe(4);
});

test("an alternative archived solution is preserved even after resuming", () => {
  const row = byId["614fcf26fb3f"];
  const alt = "537317310";
  expect(row.retired).toBe(true);
  expect(alt).not.toBe(row.code);
  const board = decode({ ...row, code: alt });
  const restoredGame = restored(finish(blank, board, solve(board)));
  expect(restoredGame.prints[row.id]).toBe(alt);
  expect(decode(row, restoredGame.prints[row.id]).lines).toEqual(board.lines);
});
test("undo and played lines survive a maximum collection checkpoint", () => {
  const ids = records.map((r) => r.id);
  const full = {
    ...blank,
    ids,
    played: ids,
    recent: ids,
    prints: Object.fromEntries(records.map((r) => [r.id, r.code])),
    draft: draw(b, fresh(b), 1, 3),
  };
  const saved = restored(JSON.parse(JSON.stringify(full)));
  expect(saved.recent).toHaveLength(1414);
  expect(rewind(saved.draft).paths).toEqual(fresh(b).paths);
});
test("searching the duplicate 1.4 name returns both distinct solved originals", () => {
  const state = migrate(null, null, { small: [24, 37] });
  expect(searchPrints(state.ids, " Lollygag ")).toEqual([
    "332e2c0938fb",
    "edf8926413a7",
  ]);
  expect(searchPrints(state.ids, "gongoozle")).toEqual(["edf8926413a7"]);
  expect(searchPrints([state.ids[0]], "lolly")).toEqual([state.ids[0]]);
});

test.each(["playedPuzzles", "boardState"])(
  "a torn legacy %s does not hide intact completions",
  async (key) => {
    const data = {
      completedPuzzles: JSON.stringify({ small: [0, 1] }),
      [key]: "{",
    };
    const device = memory({ ...data });
    const game = await openJournal(device);
    expect(game.data.ids).toEqual(records.slice(0, 2).map((x) => x.id));
    await game.save(game.data, () => {});
    expect(device.values).toMatchObject(data);
    expect((await openJournal(device)).data.ids).toEqual(game.data.ids);
  },
);

test("a valid primary document wins over malformed legacy completion data", async () => {
  const game = await openJournal(
    memory({ puzzleProgress: JSON.stringify(old), completedPuzzles: "{" }),
  );
  expect(game.data.ids).toEqual([b.id]);
});

test("bad solve events and impossible solution codes do not hide good moves or badges", async () => {
  const good = finish(blank, b, solve(b)),
    draft = draw(b, fresh(b), 1, 3);
  const broken = {
    ...good,
    draft,
    solves: [
      null,
      { id: b.id, at: "oops" },
      { id: "missing", at: 1 },
      ...good.solves,
    ],
    prints: { [b.id]: "f".repeat(b.code.length) },
  };
  const j = await openJournal(
    memory({
      [slots[0]]: JSON.stringify({ generation: 2, data: broken }),
      [slots[1]]: JSON.stringify({ generation: 1, data: blank }),
    }),
  );
  expect(j.data.solves).toEqual(good.solves);
  expect(j.data.prints[b.id]).toBeUndefined();
  expect(j.data.ids).toEqual([b.id]);
  expect(j.data.draft.paths).toEqual(draft.paths);
  expect(rewind(j.data.draft).paths).toEqual(fresh(b).paths);
});

test("malformed collection keys cannot masquerade as real puzzle IDs", () => {
  expect(restored({ ...blank, ids: [[b.id]] })).toBeNull();
  expect(restored({ ...blank, prints: true })).toBeNull();
});
