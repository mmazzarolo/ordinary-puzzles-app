import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { checkPackHistory, packPath, readBasePack } from "./pack-history.mjs";

const original = JSON.parse(readFileSync(packPath, "utf8"));

test("the 297 released boards are protected even if both packs have drifted", () => {
  for (const tier of ["small", "medium", "large"]) {
    for (const mutate of [
      (records) => {
        records[98].rows[0] += " ";
      },
      (records) => {
        records[98].legacyScore++;
      },
      (records) => {
        [records[0], records[98]] = [records[98], records[0]];
      },
    ]) {
      const altered = structuredClone(original);
      mutate(altered.modes[tier]);
      assert.match(checkPackHistory(altered, altered).join("\n"), /first 99/);
    }
  }
});

test("reordering, modifying, or dropping generated boards fails against the base", () => {
  for (const mutate of [
    (records) => {
      [records[0], records[1]] = [records[1], records[0]];
    },
    (records) => {
      records[0].name += " changed";
    },
    (records) => {
      records.pop();
    },
  ]) {
    const altered = structuredClone(original);
    mutate(altered.modes.extraordinary);
    assert.match(checkPackHistory(altered, original).join("\n"), /append-only/);
  }
});

test("appends and retirement are allowed, reactivation is not", () => {
  const prior = structuredClone(original);
  prior.modes.extraordinary.pop();
  assert.deepEqual(checkPackHistory(original, prior), []);
  const active = structuredClone(original);
  delete active.modes.small[0].retired;
  const retired = structuredClone(active);
  retired.modes.small[0].retired = true;
  assert.deepEqual(checkPackHistory(retired, active), []);
  assert.match(checkPackHistory(active, retired).join("\n"), /append-only/);
});

test("an unavailable base cannot silently skip the history check", () => {
  assert.throws(
    () => readBasePack("missing-pack-test-ref"),
    /Cannot verify pack history/,
  );
});

test("the CLI rejects a reorder already committed on a clean multi-commit branch", (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), "pack-history-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Pack test",
        "-c",
        "user.email=pack@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ],
      { cwd, encoding: "utf8" },
    ).trim();
  git("init", "--quiet");
  const file = path.join(cwd, packPath);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(original));
  git("add", packPath);
  git("commit", "-qm", "Base");
  const base = git("rev-parse", "HEAD");
  const altered = structuredClone(original);
  const records = altered.modes.extraordinary;
  [records[0], records[1]] = [records[1], records[0]];
  writeFileSync(file, JSON.stringify(altered));
  git("commit", "-qam", "Reordered");
  git("commit", "--allow-empty", "-qm", "Later unrelated change");
  assert.equal(git("status", "--porcelain"), "");
  const result = spawnSync(
    process.execPath,
    [path.resolve("scripts/verify-puzzle-pack.mjs")],
    {
      cwd,
      encoding: "utf8",
      env: { ...process.env, PUZZLE_PACK_BASE: base },
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /extraordinary\[0\].*append-only/);
});
