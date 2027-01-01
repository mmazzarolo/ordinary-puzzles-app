import {
  getPackRecords,
  getPackRecordScore,
  packModes,
} from "../op-puzzle-pack";
import { pickNextPuzzleId } from "../op-utils/pickPuzzle";
import { additions, codes, archiveOnly } from "./catalog.json";

export const tiers = packModes;
const archived = new Set(archiveOnly);
export const records = tiers.flatMap((tier) =>
  [
    ...getPackRecords(tier),
    ...additions.filter((row) => row.mode === tier),
  ].map((row) => ({
    id: row.id,
    tier,
    name: row.name,
    w: row.rows[0].length,
    h: row.rows.length,
    raw: row.rows.join(""),
    rating: row.rating,
    points: getPackRecordScore(row),
    code: row.code || codes[row.id],
    retired: archived.has(row.id) || !!row.retired,
  })),
);
export const byId = Object.fromEntries(records.map((row) => [row.id, row]));
export const known = (id) => typeof id === "string" && Object.hasOwn(byId, id);
const available = Object.fromEntries(
  tiers.map((t) => [
    t,
    records.filter((r) => r.tier === t && !r.retired).map((r) => r.id),
  ]),
);

export function sizeProgress(ids, tier) {
  const solved = ids.filter((id) => byId[id].tier === tier);
  const earlier = solved.filter((id) => byId[id].retired).length;
  return {
    solved,
    earlier,
    count: solved.length - earlier,
    total: available[tier].length,
  };
}

// Android 1.4 had two Small puzzles called lollygag. Both must remain
// findable by the original name even though the second was renamed in 1.5.
const formerNames = { edf8926413a7: "lollygag" };
export function searchPrints(ids, query) {
  const needle = query.trim().toLowerCase();
  if (!needle) return ids;
  return ids.filter(
    (id) => byId[id].name.includes(needle) || formerNames[id]?.includes(needle),
  );
}

// Search also works for a friend who only remembers a name and a size.
// Keep unplayed puzzles out of the solved grid and never show their solution.
export function findPuzzles(solved, tier, query) {
  const done = new Set(solved);
  const matches = !query.trim()
    ? []
    : searchPrints(available[tier], query).filter((id) => !done.has(id));
  return { solved: searchPrints(solved, query), matches };
}

export function decode(row, code = row.code) {
  let j = 0,
    lines = [],
    dots = [];
  const { raw, w } = row;
  for (let i = 0; i < raw.length; i++) {
    const n = +raw[i];
    if (raw[i] === ".") dots.push(i);
    if (n > 0) {
      const key = parseInt(code[j++], 16),
        step = key % 2 ? w : 1,
        after = key >> 1;
      const cells = Array.from(
        { length: n },
        (_, t) => i + (after - n + 1 + t) * step,
      );
      lines.push({ i, n, cells });
    }
  }
  return { ...row, dots, lines };
}

export function encode(b, paths) {
  return b.lines
    .map(({ i }) => {
      const p = paths[i],
        after = p.length - 1 - p.indexOf(i);
      return (after * 2 + Number(p[1] - p[0] === b.w)).toString(16);
    })
    .join("");
}

export function deal(state, tier, random = Math.random) {
  const current = state.draft?.id;
  if (
    tier === "small" &&
    !state.played.length &&
    !state.ids.length &&
    current !== records[0].id
  )
    return records[0].id;
  const paused = new Set(state.paused?.map((d) => d.id));
  const others = available[tier].filter((id) => id !== current);
  const fresh = others.filter((id) => !paused.has(id));
  const pool = (fresh.length ? fresh : others).map((id) => byId[id]);
  const completed = new Set(state.ids);
  const left = pool.filter((r) => !completed.has(r.id));
  return pickNextPuzzleId({
    puzzles: left.length ? left : pool,
    playedIds: state.played,
    random,
  });
}

// The seven original practice puzzles, separate from the scored catalog.
function lesson(rows, code) {
  const w = rows[0].length,
    raw = rows.join("");
  return decode({ id: raw, raw, w, h: rows.length, code });
}

export const lessons = [
  {
    title: "Welcome to Ordinary\u00a0Puzzles.",
    copy: "Create a line by dragging the\u00a0“4”\u00a0to\u00a0the\u00a0left.",
    b: lesson(["    ", "   4", "    "], "0"),
    hint: "Or tap the 4, then the square on the far left.",
  },
  {
    title:
      "To be valid, lines must have the length indicated on their numbers.",
    copy: "Extend the “2” and “4” into valid lines.",
    b: lesson(["4   ", "2   "], "62"),
    hint: "Count the square with the number, too.",
  },
  {
    title: "Lines can be vertical or horizontal, but they can’t overlap.",
    copy: "Extend each number into a valid line.",
    b: lesson(["  43", "    ", "    ", "4   "], "751"),
  },
  {
    title: "Every dot of a puzzle must be covered with a line.",
    copy: "Extend the “3” to cover the dot.",
    b: lesson([" .  ", "    ", " 3  "], "1"),
  },
  {
    title: "A line can extend in both directions.",
    copy: "Cover both dots by drawing a line from the “3” to the left, and then from the “3” to the right.",
    b: lesson(["    ", ".3. ", "    "], "2"),
  },
  {
    title: "All together now.",
    copy: "Extend each number into a line and cover all the dots.",
    b: lesson(["2  .", "3  4", "    ", ".   "], "255"),
  },
  {
    title: "Here’s a real puzzle.",
    copy: "Take it slowly. This puzzle has only one valid solution.\nTry to work out each move instead of guessing.",
    b: lesson([" 4 .2.", "   .2.", "      ", " ..3 3"], "42001"),
  },
];

export const farewell = {
  title: "That’s it!",
  copy: "You should be good to go now.",
};

// VoiceOver and TalkBack use the board's two-step selection even when
// the player's usual touch preference is classic drag.
export function practiceInstructions(index, classic, reader) {
  const item = lessons[index];
  if (index !== 0) return item;
  if (reader)
    return {
      ...item,
      copy: "Choose the 4, then choose the first square in its row.",
      hint: "Both squares are in row 2.",
    };
  if (classic)
    return { ...item, hint: "Lift your finger on the far left of the row." };
  return item;
}
