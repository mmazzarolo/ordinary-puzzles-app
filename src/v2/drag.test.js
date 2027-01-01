import { at, start, update, lift, solved } from "./rules";
import { fresh, edit, rewind, restored, migrate } from "./game";
import { decode, records } from "./catalog";

const board = decode(records[0]);

function drag(b, paths, down, points, classic = false) {
  let g = start(paths, down, b.raw);
  for (const p of points.slice(0, -1)) g = update(paths, b.w, g, p);
  const a = { down, g, moved: points.length > 1 };
  return lift(paths, b.w, a, null, points.at(-1), classic).edit;
}

test.each([false, true])(
  "a clue stops both the preview and release, classic=%s",
  (classic) => {
    const { paths } = fresh(board);
    // In quire, dragging 4 to the right hits 2 one square before full length.
    const g = start(paths, 1, board.raw);
    const expected = { o: 1, path: [1, 2, 3] };
    expect(update(paths, 6, g, 4).path).toEqual(expected.path);
    expect(drag(board, paths, 1, [4], classic)).toEqual(expected);
    expect(drag(board, paths, 1, [2, 3, 4, 5], classic)).toEqual(expected);
    expect(drag(board, paths, 1, [2, 5, 2], classic).path).toEqual([1, 2]);
  },
);

test("a fast swipe stops at the nearest occupied cell, including the middle of other lines", () => {
  const b = { w: 7, raw: " ".repeat(9) + "6" };
  const paths = { 9: [9], 19: [12, 19, 26], 18: [11, 18, 25] };
  expect(drag(b, paths, 9, [13])).toEqual({ o: 9, path: [9, 10] });
  expect(paths[18]).toEqual([11, 18, 25]);
});

test("a drag stops at its number in every direction and can shorten on the way back", () => {
  const b = { w: 9, raw: " ".repeat(40) + "3" },
    paths = { 40: [40] };
  for (const d of [-9, -1, 1, 9]) {
    const expected = [40, 40 + d, 40 + 2 * d].sort((a, b) => a - b);
    const g = start(paths, 40, b.raw);
    expect(update(paths, 9, g, 40 + d * 4).path).toEqual(expected);
    expect(drag(b, paths, 40, [40 + d * 4]).path).toEqual(expected);
    expect(
      drag(b, paths, 40, [40 + d * 3, 40 + d * 4, 40 + d]).path,
    ).toHaveLength(2);
  }
});

test("both ends count towards the limit when growing from the number or an existing end", () => {
  const b = { w: 9, raw: "    4    " },
    paths = { 4: [3, 4, 5] };
  expect(drag(b, paths, 4, [8]).path).toEqual([3, 4, 5, 6]);
  expect(drag(b, paths, 5, [8]).path).toEqual([3, 4, 5, 6]);
  expect(drag(b, paths, 3, [0]).path).toEqual([2, 3, 4, 5]);
  expect(drag(b, paths, 4, [0]).path).toEqual([2, 3, 4, 5]);
  expect(drag(b, paths, 5, [4]).path).toEqual([3, 4]);
});

test("a blocked first step never erases a line or adds an undo entry", () => {
  const d = edit(board, fresh(board), { o: 4, path: [3, 4] });
  const move = drag(board, d.paths, 4, [10, 16]);
  expect(move == null || edit(board, d, move) === d).toBe(true);
});

test("moving off the axis or board keeps the last preview, but a cancelled touch commits nothing", () => {
  const { paths } = fresh(board);
  for (const p of [8, -1]) {
    expect(drag(board, paths, 1, [3, p]).path).toEqual([1, 2, 3]);
  }
  expect(lift(paths, board.w, null, null, 3, false).edit).toBeUndefined();
  expect(drag(board, paths, 1, [3, 1])).toBeUndefined();
});

test("a fast swipe past a board edge lands on its last square without turning into a tap", () => {
  const paths = fresh(board).paths;
  expect(at(-60, 10, 40, 6, 9)).toBe(-1);
  expect(at(-60, 10, 40, 6, 9, 0)).toBe(-1);
  const end = at(300, 10, 40, 6, 9, 1);
  expect(end).toBe(5);
  expect(drag(board, paths, 1, [end]).path).toEqual([1, 2, 3]);
  expect(at(60, 400, 40, 6, 9, 1)).toBe(49);
  expect(at(60, -10, 40, 6, 9, 49)).toBe(1);
});

test("obstacles on either side of a vertical line stop the moving end first", () => {
  const b = { w: 3, raw: " ".repeat(13) + "6" };
  const paths = { 13: [10, 13, 16], 4: [3, 4, 5], 22: [22] };
  expect(drag(b, paths, 16, [25]).path).toEqual([10, 13, 16, 19]);
  expect(drag(b, paths, 10, [1]).path).toEqual([7, 10, 13, 16]);
});

test("a clamped move is saved once, can be undone and can complete a board", () => {
  const d = fresh(board);
  const first = edit(board, d, drag(board, d.paths, 1, [2, 4, 5]));
  expect(first.history).toHaveLength(1);
  const reloaded = restored({ ...migrate(), draft: first }).draft;
  expect(reloaded.paths[1]).toEqual([1, 2, 3]);
  expect(rewind(reloaded).paths).toEqual(d.paths);
  const next = edit(board, reloaded, drag(board, reloaded.paths, 1, [0]));
  expect(next.paths[1]).toEqual([0, 1, 2, 3]);
  const b = { w: 7, raw: "3 .    ", lines: [{ i: 0, n: 3 }], dots: [2] };
  const initial = fresh(b);
  expect(
    solved(b, edit(b, initial, drag(b, initial.paths, 0, [6])).paths),
  ).toBe(true);
});

function choose(b, paths, from, to) {
  const selected = start(paths, from, b.raw);
  return lift(
    paths,
    b.w,
    { down: to, g: start(paths, to, b.raw) },
    selected,
    to,
    false,
  );
}

test("a distant tap, keyboard or screen-reader endpoint respects the same limits as dragging", () => {
  const { paths } = fresh(board);
  expect(choose(board, paths, 1, 49).edit.path).toEqual([1, 7, 13, 19]);
  expect(choose(board, paths, 1, 5).edit.path).toEqual([1, 2, 3]);
  expect(choose(board, paths, 1, 4).selected.o).toBe(4);
  expect(choose(board, paths, 1, 8).invalid).toBe(true);
  const b = { w: 9, raw: "    4    " },
    p = { 4: [3, 4, 5] };
  for (const [from, to] of [
    [4, 8],
    [5, 8],
    [4, 0],
    [3, 0],
  ]) {
    expect(choose(b, p, from, to).edit).toEqual(drag(b, p, from, [to]));
  }
  expect(choose(b, { 4: [2, 3, 4, 5, 6] }, 6, 4).edit.path).toEqual([2, 3, 4]);
});
