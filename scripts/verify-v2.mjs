// Verify the exact data shipped in the 2.0 bundle, independent of the picker,
// line editor, solution decoder and generator.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { derivePuzzleId } from "./puzzle-id.mjs";
const require = createRequire(import.meta.url);
const { modes } = require("../src/op-puzzle-pack/puzzle-pack.json");
const { archiveOnly, codes, additions } = require("../src/v2/catalog.json");

// Enumerate independently of the project solver. Each clue gets one line.
// Every dot must be covered, every blank cell may be used at most once.
function enumerate(rows) {
  const w = rows[0].length;
  const grid = rows.join("");
  const occupied = new Uint8Array(grid.length);
  const options = Array.from(grid, () => []);
  const required = [],
    chosen = [],
    results = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== " ") required.push(i);
    if (!/[2-8]/.test(grid[i])) {
      assert.ok(grid[i] === "." || grid[i] === " ", "Unexpected clue");
      continue;
    }
    const length = Number(grid[i]);
    for (const step of [1, w]) {
      for (let before = 0; before < length; before++) {
        const start = i - step * before;
        const end = start + step * (length - 1);
        if (start < 0 || end >= grid.length) continue;
        if (step === 1 && Math.floor(start / w) !== Math.floor(end / w))
          continue;
        const cells = Array.from({ length }, (_, j) => start + j * step);
        if (cells.some((c) => c !== i && Number(grid[c]) > 0)) continue;
        const line = {
          clue: i,
          cells,
          step,
          before,
          after: length - 1 - before,
        };
        for (const c of cells) options[c].push(line);
      }
    }
  }
  function visit() {
    let best;
    for (const position of required) {
      if (occupied[position]) continue;
      const legal = options[position].filter(
        (line) => !line.cells.some((c) => occupied[c]),
      );
      if (!legal.length) return;
      if (!best || legal.length < best.length) best = legal;
      if (best.length === 1) break;
    }
    if (!best) {
      const lines = [...chosen].sort((a, b) => a.clue - b.clue);
      const code = lines
        .map((l) => (2 * l.after + Number(l.step === w)).toString(16))
        .join("");
      results.push({ code });
      return;
    }
    for (const line of best) {
      chosen.push(line);
      for (const c of line.cells) occupied[c] = 1;
      visit();
      for (const c of line.cells) occupied[c] = 0;
      chosen.pop();
    }
  }
  visit();
  assert.equal(new Set(results.map((r) => r.code)).size, results.length);
  return results;
}

let archived = 0,
  layouts = 0,
  originals = 0;
const seen = new Set();
for (const [mode, base] of Object.entries(modes)) {
  const rows = [...base, ...additions.filter((r) => r.mode === mode)];
  let active = 0;
  for (const r of rows) {
    assert(!seen.has(r.id));
    seen.add(r.id);
    assert.equal(derivePuzzleId({ rows: r.rows }), r.id);
    const options = enumerate(r.rows);
    const code = r.code || codes[r.id];
    assert(
      options.some((option) => option.code === code),
      r.name,
    );
    if (archiveOnly.includes(r.id)) {
      assert(!r.curated && options.length > 1);
      archived++;
      layouts += options.length;
    } else {
      assert.equal(options.length, 1, r.name);
      if (r.curated) originals++;
      active++;
    }
  }
  assert.equal(active, 300);
  console.log(mode, active, "unique");
}
assert.equal(originals, 297);
assert.equal(archived, 214);
console.log({ originals, archived, layouts });
