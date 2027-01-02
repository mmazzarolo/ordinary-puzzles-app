import { at, lift, start, update } from "./input.web";

const paths = { 1: [1], 4: [4] };
const hit = (x, y, down) => at(x * 40, y * 40, 40, 6, 9, down);

test("a fast release reaches the same square with zero, one or several moves", () => {
  for (const moves of [[], [7], [7, 13]]) {
    let g = start(paths, 1, " 4  2 ");
    for (const p of moves) g = update(paths, 6, g, p);
    const active = { g, down: 1, moved: !!moves.length };
    const target = hit(2.2, 3.5, 1);
    expect(update(paths, 6, g, target).path).toEqual([1, 7, 13, 19]);
    expect(lift(paths, 6, active, null, target, false).edit.path).toEqual([
      1, 7, 13, 19,
    ]);
  }
});

test("limited lateral drift is forgiven on both axes, including a fast swipe past a blocker", () => {
  expect(hit(2.5, 4.5, 9)).toBe(27);
  expect(hit(3.5, 1.5, 26)).toBe(8);
  expect(hit(0.5, 2.5, 9)).toBe(6);
  const target = hit(5.5, 1.5, 1);
  const g = start(paths, 1, " 4  2 ");
  expect(lift(paths, 6, { g, down: 1 }, null, target, false).edit.path).toEqual(
    [1, 2, 3],
  );
});

test("taps, ambiguous diagonals and large changes of direction are never snapped", () => {
  expect(hit(2.5, 3.5)).toBe(20);
  expect(hit(2.5, 1.5, 1)).toBe(8);
  expect(hit(3.5, 6.5, 1)).toBe(39);
  expect(hit(1.5, 0.5, 1)).toBe(1);
  expect(hit(1.5, -0.5, 1)).toBe(-1);
  expect(hit(2.5, -3, 1)).toBe(2);
  const selected = start(paths, 1, " 4  2 ");
  expect(
    lift(paths, 6, { down: 20, g: null }, selected, 20, false).invalid,
  ).toBe(true);
});
