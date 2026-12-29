// Verifies the committed puzzle pack. Run by CI on every push and locally
// after any pack rebuild:
//
//   pnpm run verify:puzzle-pack
//
// Checks:
//  1. Every record's id equals the content hash of its rows (ids are the
//     progress keys on player devices and may never drift).
//  2. Ids are unique across the whole pack; names are unique per tier.
//  3. Every board passes the solver (single deducible solution).
//  4. Stored techniques and rating match a fresh classification.
//  5. The first 297 legacy puzzles retain their original positions and awards.
//  6. Only new records and one-way retirements may differ from the base.
import { readFileSync } from "node:fs";
import path from "node:path";
import { checkPackHistory, packPath, readBasePack } from "./pack-history.mjs";
import {
  computeRating,
  derivePuzzleId,
  loadTsTooling,
  toTechniques,
} from "./pack-lib.mjs";

const rootDir = process.cwd();
const candidate =
  process.argv[2] && !process.argv[2].startsWith("--")
    ? path.resolve(process.argv[2])
    : path.join(rootDir, packPath);
const pack = JSON.parse(readFileSync(candidate, "utf8"));

// CI supplies the base of the PR or the tip before a push. Locally check
// both the latest commit and any uncommitted changes to that commit.
const base = process.env.PUZZLE_PACK_BASE;
const refs = base === undefined ? ["HEAD^", "HEAD"] : [base];
const problems = refs.flatMap((ref) =>
  checkPackHistory(pack, readBasePack(ref)).map(
    (problem) => ref + ": " + problem,
  ),
);
function reportProblems() {
  if (problems.length === 0) return;
  console.error(`Pack verification failed with ${problems.length} problem(s):`);
  problems.slice(0, 20).forEach((problem) => console.error(`- ${problem}`));
  if (problems.length > 20) console.error(`… and ${problems.length - 20} more`);
  process.exit(1);
}

// Reject incompatible packs before compiling or running the solver.
reportProblems();
const { classifyRows } = loadTsTooling(rootDir);

const globalIds = new Map();

for (const [mode, records] of Object.entries(pack.modes)) {
  const names = new Set();
  records.forEach((record, position) => {
    const label = `${mode}[${position}] "${record.name}"`;

    const expectedId = derivePuzzleId({ rows: record.rows });
    if (record.id !== expectedId) {
      problems.push(`${label}: id ${record.id} != content hash ${expectedId}`);
    }
    if (globalIds.has(record.id)) {
      problems.push(`${label}: id also used by ${globalIds.get(record.id)}`);
    }
    globalIds.set(record.id, label);

    if (names.has(record.name)) {
      problems.push(`${label}: duplicate name in ${mode}`);
    }
    names.add(record.name);

    const classification = classifyRows(record.rows);
    if (!classification.solved) {
      problems.push(`${label}: board is not solvable by the solver`);
      return;
    }
    const techniques = toTechniques(classification);
    if (JSON.stringify(techniques) !== JSON.stringify(record.techniques)) {
      problems.push(`${label}: stored techniques do not match classification`);
    }
    if (record.rating !== computeRating(techniques)) {
      problems.push(`${label}: stored rating does not match the weights`);
    }
  });
}

reportProblems();

const total = Object.values(pack.modes).reduce(
  (sum, records) => sum + records.length,
  0,
);
console.log(
  `Pack OK: ${total} puzzles across ${Object.keys(pack.modes).length} tiers. Verified against ${refs.join(", ")}.`,
);
