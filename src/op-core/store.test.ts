import { AppState, AppStateStatus } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { rootStore as boardStore } from "op-board/store";
import { rootStore } from "./store";

jest.mock("react-native/Libraries/AppState/AppState", () => ({
  default: { currentState: "active", addEventListener: jest.fn() },
}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));
jest.mock("op-utils", () => ({
  ...jest.requireActual("../op-utils/puzzleHistory"),
  ...jest.requireActual("../op-utils/storage"),
  ...jest.requireActual("../op-utils/pickPuzzle"),
}));

const storage = jest.mocked(AsyncStorage);
const { board, interactions } = boardStore;
const { puzzle, router, stats } = rootStore;
const changeState = jest.mocked(AppState).addEventListener.mock.calls[0][1] as (
  state: AppStateStatus,
) => void;

const savedBoard = {
  mode: "small",
  puzzleId: "e9c2882a25e2",
  lines: [],
  elapsedMs: 2000,
  savedAt: 10,
};
const start = async (progress?: object) => {
  storage.getItem.mockImplementation(async (key) => {
    if (key === "boardState") return JSON.stringify(savedBoard);
    if (key === "puzzleProgress" && progress) return JSON.stringify(progress);
    return null;
  });
  await rootStore.initializeStore();
};

const draw = () => {
  interactions.onCellTouch(board.at(0, 1));
  interactions.onCellEnter(board.at(3, 1));
  interactions.onCellTouchEnd(board.at(3, 1));
};

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(10_000);
  storage.setItem.mockResolvedValue(undefined);
  storage.removeItem.mockResolvedValue(undefined);
});

afterEach(async () => {
  board.destroy();
  router.changeRoute("home");
  puzzle.reset();
  changeState("active");
  await rootStore.pendingWrite;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it("counts only active gameplay across Continue, menus and app interruptions", async () => {
  await start();
  const clock = jest.mocked(Date.now);
  clock.mockReturnValue(40_000);
  expect(board.elapsedMs).toBe(2000);
  router.changeRoute("intro", "continue");
  clock.mockReturnValue(42_000);
  router.changeRoute("game");
  clock.mockReturnValue(45_000);
  changeState("inactive");
  clock.mockReturnValue(48_000);
  changeState("background");
  expect(board.elapsedMs).toBe(5000);
  clock.mockReturnValue(60_000);
  changeState("active");
  clock.mockReturnValue(61_000);
  router.changeRoute("home");
  await rootStore.pendingWrite;
  expect(JSON.parse(storage.setItem.mock.calls.at(-1)![1]).elapsedMs).toBe(
    6000,
  );
  router.changeRoute("stats");
  clock.mockReturnValue(90_000);
  router.changeRoute("game");
  clock.mockReturnValue(94_000);
  puzzle.onPuzzleCompleted();
  expect(stats.solves[0]).toMatchObject({ ms: 10_000, resumed: true });
});

it("does not overwrite or delete the saved board when progress is read-only", async () => {
  await start({ version: 5 });
  router.changeRoute("game");
  draw();
  changeState("background");
  puzzle.onPuzzleCompleted();
  await rootStore.pendingWrite;
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.removeItem).not.toHaveBeenCalled();
});

it("saves completion and solve history together before clearing the board", async () => {
  await start();
  router.changeRoute("game");
  let finish!: () => void;
  storage.setItem.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  puzzle.onPuzzleCompleted();
  await Promise.resolve();
  finish();
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  const [key, json] = storage.setItem.mock.calls[0];
  expect(key).toBe("puzzleProgress");
  expect(JSON.parse(json)).toMatchObject({
    played: { small: [savedBoard.puzzleId] },
    completed: { small: [savedBoard.puzzleId] },
    solves: [{ id: savedBoard.puzzleId }],
  });
  expect(storage.removeItem).not.toHaveBeenCalled();
  await rootStore.pendingWrite;
  expect(storage.removeItem).toHaveBeenCalledWith("boardState");
});

it("ignores an obsolete snapshot if the process stopped after saving a solve", async () => {
  await start({ version: 4, solves: [{ id: savedBoard.puzzleId, at: 11 }] });
  expect(board.isInitialized).toBe(false);
});

it("keeps the previous snapshot on a failed solve write and accepts later saves", async () => {
  await start();
  router.changeRoute("game");
  draw();
  await rootStore.pendingWrite;
  const warning = jest.spyOn(console, "warn").mockImplementation(() => {});
  storage.setItem.mockRejectedValueOnce(new Error("storage full"));
  puzzle.onPuzzleCompleted();
  await rootStore.pendingWrite;
  expect(warning).toHaveBeenCalledTimes(1);
  expect(storage.removeItem).not.toHaveBeenCalled();
  stats.markTutorialCompleted();
  await rootStore.pendingWrite;
  expect(JSON.parse(storage.setItem.mock.calls.at(-1)![1]).solves).toHaveLength(
    1,
  );
});

it("prevents late cleanup of a solve from erasing a subsequent game", async () => {
  await start();
  router.changeRoute("game");
  puzzle.onPuzzleCompleted();
  puzzle.onPuzzleCompleted();
  expect(stats.solves).toHaveLength(1);
  board.destroy();
  router.changeRoute("intro", "medium");
  router.changeRoute("game");
  board.initialize(puzzle.id, puzzle.data!);
  router.changeRoute("home");
  await rootStore.pendingWrite;
  expect(storage.removeItem.mock.invocationCallOrder[0]).toBeLessThan(
    storage.setItem.mock.invocationCallOrder.at(-1)!,
  );
  expect(JSON.parse(storage.setItem.mock.calls.at(-1)![1]).puzzleId).toBe(
    puzzle.id,
  );
});

it("guards both documents after a storage read error", async () => {
  storage.getItem.mockRejectedValueOnce(new Error("read failed"));
  await start();
  router.changeRoute("game");
  draw();
  puzzle.onPuzzleCompleted();
  await rootStore.pendingWrite;
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.removeItem).not.toHaveBeenCalled();
});

it("can replay the same puzzle after an earlier solve", async () => {
  await start({ version: 4, solves: [{ id: savedBoard.puzzleId, at: 9 }] });
  expect(board.puzzleId).toBe(savedBoard.puzzleId);
});

it("keeps a truncated progress document available for recovery", async () => {
  storage.getItem.mockResolvedValueOnce('{"version":4,"played":');
  await start();
  router.changeRoute("game");
  draw();
  puzzle.onPuzzleCompleted();
  await rootStore.pendingWrite;
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(storage.removeItem).not.toHaveBeenCalled();
});
