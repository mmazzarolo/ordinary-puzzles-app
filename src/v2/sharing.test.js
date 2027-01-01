import {
  byId,
  records,
  decode,
  sizeProgress,
  findPuzzles,
  deal,
} from "./catalog";
import {
  fresh,
  edit,
  rewind,
  openPuzzle,
  migrate,
  finish,
  restored,
} from "./game";
import { openJournal } from "./journal";
import { linkedPuzzle, invitation, puzzleLink } from "./sharing";

const [a, b, c] = records.slice(0, 3).map((row) => decode(row));
function play(board) {
  const { i: o, cells: path } = board.lines[0];
  return { ...edit(board, fresh(board), { o, path }), ms: 3142 };
}
const blank = migrate();
const old = { ...blank, draft: play(a) };
test("all starting boards round-trip as links, without player or solution data", () => {
  for (const { id, name, tier } of records) {
    const url = "https://ordinarypuzzles.com/p/" + id + "/";
    expect(invitation(id, false)).toBe(name + " · " + tier + "\n" + url);
    expect(linkedPuzzle(url)).toBe(id);
    expect(linkedPuzzle("ordinarypuzzles://p/" + id)).toBe(id);
  }
  expect(puzzleLink("ecf9966f67f3")).not.toBe(puzzleLink("91dda0837710"));
  expect(linkedPuzzle(puzzleLink(a.id) + "?x=3#origin")).toBe(a.id);
});
test("app-only invites open the same puzzle and offer search only for available boards", () => {
  for (const { id, tier, name, retired } of records) {
    const message = invitation(id, true);
    expect(message).not.toContain("https://");
    expect(linkedPuzzle(message.split("\n")[1])).toBe(id);
    const searchable = findPuzzles([], tier, name).matches.includes(id);
    expect(searchable).toBe(!retired);
    expect(message.includes("Progress → " + tier)).toBe(searchable);
  }
});
test("reject lookalike domains, foreign schemes, broken paths and unavailable puzzles", () => {
  for (const url of [
    null,
    undefined,
    1234,
    "ordinarypuzzles://",
    "https://ordinarypuzzles.com/",
    "http://ordinarypuzzles.com/p/",
    "https://ordinarypuzzles.com.bad/p/",
    "https://example.com/p/",
    "https://ordinarypuzzles.com@not.example/p/",
  ])
    expect(linkedPuzzle(url)).toBeNull();
  for (const fragment of [
    "",
    "unknown",
    "ffffffffffff",
    "constructor",
    a.id + "1",
    "other/p/" + a.id,
    a.id + "/extra",
    "%2f" + a.id,
  ]) {
    expect(linkedPuzzle("https://ordinarypuzzles.com/p/" + fragment)).toBe("");
  }
  expect(openPuzzle(old, "bogus")).toBe(old);
  expect(openPuzzle(old, a.id)).toBe(old);
  expect(() => puzzleLink("bogus")).toThrow("Unknown puzzle");
});
test("links keep separate undo histories, timers and active boards across restart", async () => {
  let state = openPuzzle(old, b.id);
  expect(state.draft).toEqual(fresh(b));
  state = openPuzzle({ ...state, draft: play(b) }, c.id);
  const store = new Map();
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  const journal = await openJournal(storage);
  await journal.save(state, (failed) => expect(failed).toBe(false));
  const resumed = (await openJournal(storage)).data;
  expect(resumed.paused.map((d) => d.id)).toEqual([a.id, b.id]);
  expect(restored({ ...resumed, paused: [resumed.draft] })).toBeNull();
  expect(
    restored({ ...resumed, paused: [{ id: a.id, paths: {} }] }),
  ).toBeNull();
  const switched = openPuzzle(resumed, a.id);
  expect(switched.paused.map((d) => d.id)).toEqual([b.id]);
  expect(switched.draft).toMatchObject({
    ms: 3142,
    moves: 1,
    paths: old.draft.paths,
    resumed: true,
  });
  expect(rewind(switched.draft).paths).toEqual(fresh(a).paths);
  let d = switched.draft;
  for (const { i: o, cells: path } of a.lines) d = edit(a, d, { o, path });
  const won = finish(switched, a, d);
  expect(won.ids).toEqual([a.id]);
  expect(won.paused).toEqual([]);
  expect(won.draft.paths).toEqual(play(b).paths);
  expect(won.draft.ms).toEqual(3142);
  expect(rewind(won.draft).paths).toEqual(fresh(b).paths);
});
test("confirmed replacement discards only the focused draft, links never discard it", () => {
  const playing = { ...openPuzzle(old, b.id), draft: play(b), played: [b.id] };
  expect(openPuzzle(playing, c.id, false).paused.map((d) => d.id)).toEqual([
    a.id,
  ]);
  expect(openPuzzle(playing, c.id).paused.map((d) => d.id)).toEqual([
    a.id,
    b.id,
  ]);
  expect(deal(playing, "small", () => 0)).not.toBe(a.id);
  expect(openPuzzle(openPuzzle(blank, a.id), b.id).paused).toEqual([]);
  expect(restored(old).paused).toEqual([]);
});
test("progress separates archived solves and finds unsolved names within the right size", () => {
  const earlier = records.find((r) => r.retired && r.tier === "small");
  const solved = [a.id, earlier.id];
  expect(sizeProgress(solved, "small")).toEqual({
    solved,
    earlier: 1,
    count: 1,
    total: 300,
  });
  expect(findPuzzles(solved, "small", "")).toEqual({ solved, matches: [] });
  expect(findPuzzles(solved, "small", " QUIRE ")).toEqual({
    solved: [a.id],
    matches: [],
  });
  expect(findPuzzles([], "small", "calm circle").matches).toEqual([
    "ecf9966f67f3",
  ]);
  expect(findPuzzles([], "medium", "Calm circle").matches).toEqual([
    "91dda0837710",
  ]);
  expect(findPuzzles([], "small", earlier.name).matches).not.toContain(
    earlier.id,
  );
  expect(byId[a.id].name).toBe("quire");
});

test("many parked puzzles preserve positions while newest moves keep undo priority", () => {
  let s = migrate();
  const positions = new Map();
  for (const row of records.slice(0, 130)) {
    const b = decode(row);
    s = openPuzzle(s, b.id);
    const { i: o, cells } = b.lines[0];
    let d = s.draft;
    for (let n = 0; n < 499; n++)
      d = edit(b, d, { o, path: n % 2 ? [o] : cells });
    positions.set(b.id, d.paths);
    s = { ...s, draft: d };
  }
  expect(s.paused).toHaveLength(129);
  expect(s.paused[0].history).toHaveLength(0);
  expect(s.paused.at(-1).history).toHaveLength(499);
  expect(
    s.paused.reduce((n, d) => n + d.history.length, 0),
  ).toBeLessThanOrEqual(2000);
  const reloaded = restored(JSON.parse(JSON.stringify(s)));
  for (const d of [reloaded.draft, ...reloaded.paused])
    expect(d.paths).toEqual(positions.get(d.id));
  expect(reloaded.draft.history).toHaveLength(499);
});
