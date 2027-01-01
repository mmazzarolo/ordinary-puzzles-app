import { fromLink, load } from "./storage.web";
import { byId, decode } from "./catalog";
import { fresh, migrate, openPuzzle, rewind } from "./game";
import { slots } from "./journal";

const id = "e9c2882a25e2";
const board = decode(byId[id]);
const blank = fresh(board);
const invite = "ordinary/shared/1/" + id;

// Each test gets its own origin, shared only by its simulated tabs.
let rows;
beforeEach(() => {
  rows = new Map();
  Object.defineProperties(window, {
    location: { configurable: true, value: { search: "" } },
    localStorage: {
      configurable: true,
      value: {
        getItem: (key) => rows.get(key) ?? null,
        setItem: (key, value) => rows.set(key, value),
      },
    },
  });
});

test("the web tutorial marker follows the same migration rules as mobile", async () => {
  rows.set("completedPuzzles", JSON.stringify({ tutorial: [88] }));
  expect((await load()).data.tutorialComplete).toBe(false);
  rows.set("completedPuzzles", JSON.stringify({ tutorial: [0] }));
  expect((await load()).data.tutorialComplete).toBe(true);
  rows.set("puzzleProgress", JSON.stringify({ version: 4 }));
  expect((await load()).data.tutorialComplete).toBe(false);
});

test("a classic tab saving mid-migration cannot have its progress hidden by a stale first checkpoint", async () => {
  const first = await load();
  const report = jest.fn();
  rows.set("completedPuzzles", JSON.stringify({ small: [0] }));
  await first.save(first.data, report);
  expect(report).toHaveBeenLastCalledWith(true);
  expect(first.changed()).toBe(true);
  expect(rows.size).toBe(1);
  const current = await load();
  expect(current.data.ids).toHaveLength(1);
  await current.save(current.data, report);
  expect(report).toHaveBeenLastCalledWith(false);
  rows.delete("completedPuzzles");
  await current.save(current.data, report);
  expect(report).toHaveBeenLastCalledWith(false);
  expect((await load()).data.ids).toEqual(current.data.ids);
});

test("storage errors can be retried but a newer tab must never be overwritten", async () => {
  const tab = await load();
  const other = await load();
  const report = jest.fn();
  jest.spyOn(localStorage, "setItem").mockImplementationOnce(() => {
    throw Error("Storage full");
  });
  await tab.save(tab.data, report);
  expect(report).toHaveBeenLastCalledWith(true);
  expect(tab.changed()).toBe(false);
  await tab.save(openPuzzle(tab.data, id), report);
  expect(report).toHaveBeenLastCalledWith(false);
  const written = rows.get(slots[1]);
  expect(JSON.parse(written).data.draft.id).toBe(id);
  await other.save(other.data, report);
  expect(report).toHaveBeenLastCalledWith(true);
  expect(other.changed()).toBe(true);
  expect(rows.get(slots[1])).toBe(written);
});

test("Undo after a shared puzzle handoff follows the player's moves, even after reload", async () => {
  rows.set(
    invite,
    JSON.stringify({
      paths: { ...blank.paths, 4: [4, 5], 1: [1, 2, 3] },
      history: [
        { o: 4, before: [4] },
        { o: 1, before: [1] },
        { o: 1, before: [1, 2] },
      ],
    }),
  );
  const tab = await load();
  const state = fromLink(tab.data, id);
  await tab.save(state, jest.fn());
  const resumed = (await load()).data.draft;
  expect(resumed.moves).toBe(3);
  const last = rewind(resumed);
  expect(last.paths[1]).toEqual([1, 2]);
  expect(last.paths[4]).toEqual([4, 5]);
  expect(rewind(rewind(last)).paths).toEqual(blank.paths);
});

test("an invalid shared history cannot create a solve through Undo", () => {
  const paths = Object.fromEntries(
    board.lines.map(({ i, cells }) => [i, cells]),
  );
  const history = [{ o: 1, before: paths[1] }];
  rows.set(invite, JSON.stringify({ paths, history }));
  expect(fromLink(migrate(), id).draft).toEqual(blank);
  rows.set(invite, JSON.stringify({ paths: { ...paths, 1: [1] }, history }));
  const state = fromLink(migrate(), id);
  expect(state.draft.paths[4]).toEqual(paths[4]);
  expect(rewind(state.draft).paths[1]).toEqual([1]);
});

test("a damaged shared path cannot be mistaken for an untouched clue", () => {
  const paths = { ...blank.paths, 1: [1, 2, 3], 4: [42] };
  rows.set(invite, JSON.stringify({ paths }));
  expect(fromLink(migrate(), id).draft).toEqual(blank);
});
