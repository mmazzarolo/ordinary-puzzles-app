import { needsSync } from "./boardSync";
import { fresh, edit, rewind, restored, migrate } from "./game";
import { decode, records } from "./catalog";

const board = decode(records[0]);
const gesture = (d, o, path) => ({
  o,
  path,
  revision: d.revision + 1,
  epoch: d.epoch,
});

test.each(["undo", "erase"])(
  "%s wins even if two gestures are still queued",
  (action) => {
    const start = fresh(board);
    const saved = edit(board, start, gesture(start, 1, [0, 1]));
    const first = gesture(saved, 4, [4, 5]);
    const local = edit(board, saved, first);
    const second = gesture(local, 10, [10, 11]);
    const ahead = edit(board, local, second);
    expect(ahead.revision).toBe(3);

    const changed =
      action === "undo"
        ? rewind(saved)
        : edit(board, saved, { o: 1, path: [1] });
    expect(changed.revision).toBe(local.revision);
    expect(needsSync(local, changed.revision, changed.epoch)).toBe(true);
    expect(needsSync(ahead, changed.revision, changed.epoch)).toBe(true);
    expect(edit(board, changed, first)).toBe(changed);
    // The next queued revision matches, but its starting position is stale.
    expect(edit(board, changed, second)).toBe(changed);
    expect(
      edit(board, changed, gesture(changed, 10, [10, 11])).paths[10],
    ).toEqual([10, 11]);
  },
);

test("acknowledging a rapid gesture leaves later input intact, including after reload", () => {
  const d = fresh(board);
  const one = edit(board, d, gesture(d, 1, [0, 1]));
  const two = edit(board, one, gesture(one, 4, [4, 5]));
  expect(two.moves).toBe(2);
  expect(needsSync(two, one.revision, one.epoch)).toBe(false);
  expect(needsSync(two, two.revision, two.epoch)).toBe(false);
  const reloaded = restored({ ...migrate(null), draft: rewind(two) }).draft;
  expect(reloaded.epoch).toBe(0);
  expect(reloaded.paths).toEqual(one.paths);
  expect(edit(board, reloaded, gesture(reloaded, 4, [4, 5])).paths).toEqual(
    two.paths,
  );
});
