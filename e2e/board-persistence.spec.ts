import type { Page } from "@playwright/test";
import { chooseMode, expect, openHome, seedStorage, test } from "./fixtures";

// Content id of "quire", the first small catalog puzzle (6x9). Deterministic
// geometry for the drags below:
//   the "4" at (0,1) completes downward through cells 0:1..3:1
//   the "2" at (0,4) completes leftward over the dot at (0,3)
const quireId = "e9c2882a25e2";

const savedBoard = {
  puzzleId: quireId,
  mode: "small",
  lines: [{ origin: "0:1", cells: ["0:1", "1:1", "2:1", "3:1"] }],
  elapsedMs: 60_000,
  savedAt: 1,
};

test("a saved board survives the process and continues", async ({ page }) => {
  await seedStorage(page, {
    __ordinaryPuzzlesE2EDisableAutoSolve: "1",
    boardState: JSON.stringify(savedBoard),
  });

  await openHome(page);
  // The restored board is the reason continue exists at all on a cold start.
  await chooseMode(page, "continue");
  await expect(page.getByText("quire", { exact: true })).toBeVisible();
});

// Write only once. An init script would reset storage on every navigation.
async function startSavedBoard(page: Page, puzzleId: string) {
  await openHome(page);
  await page.evaluate((id) => {
    localStorage.setItem("__ordinaryPuzzlesE2EDisableAutoSolve", "1");
    localStorage.setItem(
      "boardState",
      JSON.stringify({
        puzzleId: id,
        mode: "small",
        lines: [],
        elapsedMs: 60_000,
        savedAt: 1,
      }),
    );
  }, puzzleId);
  await resume(page);
}

async function resume(page: Page) {
  await openHome(page);
  await chooseMode(page, "continue");
  const board = page.getByTestId("puzzle-board");
  await expect(board).toBeVisible();
  // The wrapper has a bounding box before React Native Web's asynchronous
  // layout callback enables input. Wait for the grid to finish fading in.
  await expect(board.locator(":scope > div").first()).toHaveCSS("opacity", "1");
}

const readBoard = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("boardState") ?? "null"));

// Both fixtures are 6 columns by 9 rows. Use actual pointer events so that
// completion and pointer-up run in the same order as in a real solve.
async function drag(page: Page, [row, col, endRow, endCol]: number[]) {
  const box = (await page.getByTestId("puzzle-board").boundingBox())!;
  const x = (c: number) => box.x + box.width * ((c + 0.5) / 6);
  const y = (r: number) => box.y + box.height * ((r + 0.5) / 9);
  await page.mouse.move(x(col), y(row));
  await page.mouse.down();
  await page.mouse.move(x(endCol), y(endRow), { steps: 12 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe("");
}

test("undo reaches moves made before a reload and persists the rewind", async ({
  page,
}) => {
  await startSavedBoard(page, quireId);
  await drag(page, [0, 1, 3, 1]);
  await expect
    .poll(async () => (await readBoard(page)).lines)
    .toEqual(savedBoard.lines);
  await drag(page, [0, 4, 0, 3]);
  const saved = await readBoard(page);
  expect(saved.lines).toHaveLength(2);
  expect(saved.elapsedMs).toBeGreaterThanOrEqual(60_000);
  await resume(page);
  await page.getByTestId("button-undo").click();
  await expect
    .poll(async () => (await readBoard(page)).lines)
    .toEqual(savedBoard.lines);
  await resume(page);
  await page.getByTestId("button-undo").click();
  await expect.poll(async () => (await readBoard(page)).lines).toEqual([]);
});

for (const reload of [false, true]) {
  const scenario = reload ? "across a reload" : "in one session";
  test(`counts all seven moves including the solving drag ${scenario}`, async ({
    page,
  }) => {
    const id = "411964e59a8e"; // vivid trace
    await startSavedBoard(page, id);
    const moves = [
      [2, 1, 4, 1],
      [2, 3, 5, 3],
      [2, 5, 5, 5],
      [3, 0, 1, 0],
      [5, 1, 7, 1],
      [5, 2, 2, 2],
      [6, 5, 6, 4],
    ];
    for (const [index, move] of moves.entries()) {
      if (reload && index === 3) await resume(page);
      await drag(page, move);
    }
    await expect(page.getByTestId("screen-success")).toBeVisible();
    const progress = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("puzzleProgress") ?? "null"),
    );
    expect(progress.solves).toEqual([
      expect.objectContaining({ id, moves: 7, removals: 0 }),
    ]);
    expect(await readBoard(page)).toBeNull();
  });
}

test("undo reverts a restored-and-committed line and persists it", async ({
  page,
}) => {
  await seedStorage(page, {
    __ordinaryPuzzlesE2EDisableAutoSolve: "1",
    boardState: JSON.stringify(savedBoard),
  });

  await resume(page);
  await drag(page, [0, 4, 0, 3]);
  await expect.poll(async () => (await readBoard(page)).lines).toHaveLength(2);

  await page.getByText("undo", { exact: true }).click();

  // The undo is itself persisted: back to the single restored line.
  await expect
    .poll(async () => {
      const stored = await page.evaluate(() =>
        window.localStorage.getItem("boardState"),
      );
      return stored ? JSON.parse(stored).lines.length : 0;
    })
    .toBe(1);
});

test("completing a puzzle records a solve event and clears the board", async ({
  page,
}) => {
  await openHome(page);
  await chooseMode(page, "small");
  await expect(page.getByText("Completed", { exact: true })).toBeVisible({
    timeout: 10_000,
  });

  const progress = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem("puzzleProgress") ?? "null"),
  );
  expect(progress.solves).toHaveLength(1);
  expect(progress.solves[0].mode).toBe("small");
  expect(progress.solves[0].id).toBe(progress.completed.small[0]);
  expect(typeof progress.solves[0].at).toBe("number");

  const boardState = await page.evaluate(() =>
    window.localStorage.getItem("boardState"),
  );
  expect(boardState).toBeNull();
});

test("returning from the tutorial keeps the active puzzle and its undo stack", async ({
  page,
}) => {
  await startSavedBoard(page, quireId);
  await drag(page, [0, 1, 3, 1]);
  await page.getByTestId("button-menu").click();
  await chooseMode(page, "tutorial");
  await expect(page.getByTestId("screen-tutorial")).toBeVisible();
  await page.getByTestId("button-menu").click();
  await chooseMode(page, "continue");
  await expect(page.getByText("quire", { exact: true })).toBeVisible();
  await page.getByTestId("button-undo").click();
  await expect.poll(async () => (await readBoard(page)).lines).toEqual([]);
});
