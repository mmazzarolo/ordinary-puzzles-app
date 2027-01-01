import React, { act } from "react";
import { create } from "react-test-renderer";
import Board from "./Board";
import { Play, Practice } from "./Play";
import { Sheet } from "./Settings";
import { Kit, T, colors } from "./ui";
import { decode, findPuzzles, records } from "./catalog";
import { fresh, migrate } from "./game";

// Keep the real lesson and puzzle controls. No native board or layout
// measurement is available in this renderer.
jest.mock("./Board", () => () => null);
jest.mock("./audio", () => ({ moveCue: jest.fn() }));
jest.mock("react-native-gesture-handler", () => ({}));
jest.mock("./ui", () => ({
  ...jest.requireActual("./ui"),
  Fit: ({ children }) => children(300, 420),
}));

const puzzle = decode(records[0]);
const data = { ...migrate(), draft: fresh(puzzle) };
const kit = {
  c: colors("cobalt", false),
  pad: 24,
  height: 844,
  reduce: true,
  insets: { top: 0, bottom: 0 },
};
let screen;
function show(view, reader = false) {
  const tree = <Kit.Provider value={{ ...kit, reader }}>{view}</Kit.Provider>;
  act(() => {
    if (screen) screen.update(tree);
    else screen = create(tree);
  });
  return screen.root;
}

const text = (tree) =>
  tree
    .findAllByType(T)
    .map((node) => node.props.children)
    .join(" ");

afterEach(() => {
  act(() => screen?.unmount());
  screen = null;
  jest.useRealTimers();
});

test.each([
  [false, false, /tap the 4/i, /drag, or tap/i, /tap the number twice/i],
  [true, false, /lift your finger/i, /drag from/i, /tap the number to erase/i],
  [true, true, /row 2/i, /choose a number/i, /choose its number twice/i],
])(
  "practice and play agree for classic=%s reader=%s",
  (classic, reader, lessonHint, gameHint, rules) => {
    const lesson = show(<Practice index={0} classic={classic} />, reader);
    const dragOnly = classic && !reader;
    expect(lesson.findByType(Board).props.classic).toBe(dragOnly);
    expect(lesson.findByProps({ testID: "hint" }).props.children).toMatch(
      lessonHint,
    );
    const prefs = { ...data.prefs, classic };
    const game = show(<Play data={{ ...data, prefs }} />, reader);
    expect(game.findByType(Board).props.classic).toBe(dragOnly);
    expect(game.findByProps({ testID: "hint" }).props.children).toMatch(
      gameHint,
    );
    const help = show(<Sheet data={{ ...data, prefs }} kind="rules" />, reader);
    expect(text(help)).toMatch(rules);
  },
);

test("the legacy score alone cannot prove all 297 originals were solved", () => {
  const points = show(
    <Sheet data={{ ...data, previous: 10450 }} kind="points" />,
  );
  expect(text(points)).toContain("10,450 points");
  expect(text(points)).not.toContain("297");
});

test("reopening a shared link to the same puzzle waits for each solve reveal", () => {
  jest.useFakeTimers();
  const result = () => ({
    ...fresh(puzzle),
    paths: Object.fromEntries(puzzle.lines.map((l) => [l.i, l.cells])),
  });
  const ready = () =>
    !screen.root.findByProps({ id: "another" }).props.disabled;
  for (let i = 0; i < 2; i++) {
    show(<Play data={data} />);
    show(<Play data={data} outcome={result()} />);
    expect(ready()).toBe(false);
    act(() => jest.runOnlyPendingTimers());
    expect(ready()).toBe(true);
  }
});

test("the old duplicate name finds both puzzles before or after a solve", () => {
  const first = "332e2c0938fb",
    renamed = "edf8926413a7";
  expect(findPuzzles([], "small", " Lollygag ")).toEqual({
    solved: [],
    matches: [first, renamed],
  });
  expect(findPuzzles([first], "small", "lollygag")).toEqual({
    solved: [first],
    matches: [renamed],
  });
});
