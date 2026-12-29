import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

// Both ios-v1.4-15 and android-v1.4-10 shipped the same index-based catalog.
// These are the SHA-256 digests of JSON.stringify(tier.map(p => [p.data, p.score]))
// from those releases. Never regenerate them from a candidate pack.
const shippedTiers = {
  small: "89825c0b660641e99838eec90e6a5d9d5ac1a8377ce09eb75b0c930ddbb3c695",
  medium: "84d26d63511e457641bb8367660ead79e208e57fecab4ba7985e650824a76be4",
  large: "b5c61277206097cabca533617f3beb4e1346e4dd10c9e64addc8ffd3aae73700",
};

export const packPath = "src/op-puzzle-pack/puzzle-pack.json";

export function readBasePack(ref, cwd = process.cwd()) {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: "pipe",
    }).trim();
  try {
    const sha = git(
      "rev-parse",
      "--verify",
      "--end-of-options",
      ref + "^{commit}",
    );
    const pack = JSON.parse(git("show", sha + ":" + packPath));
    if (!pack?.modes || !Object.keys(pack.modes).length)
      throw new Error("Missing tiers");
    return pack;
  } catch (error) {
    throw new Error(
      "Cannot verify pack history at " +
        ref +
        ". Fetch the base revision and its puzzle pack.",
      { cause: error },
    );
  }
}

export function checkPackHistory(pack, previous) {
  const problems = [];
  for (const [mode, expected] of Object.entries(shippedTiers)) {
    const legacy = (pack.modes[mode] ?? [])
      .slice(0, 99)
      .map((record) => [record.rows, record.legacyScore]);
    const digest = createHash("sha256")
      .update(JSON.stringify(legacy))
      .digest("hex");
    if (digest !== expected) {
      problems.push(
        mode +
          ": the first 99 rows and awards must match the shipped puzzles in order",
      );
    }
  }

  for (const [mode, previousRecords] of Object.entries(previous.modes)) {
    const currentRecords = pack.modes[mode];
    if (
      !Array.isArray(currentRecords) ||
      currentRecords.length < previousRecords.length
    ) {
      problems.push(mode + ": missing or shortened tier (append-only)");
      continue;
    }
    previousRecords.forEach((previousRecord, position) => {
      const currentRecord = { ...currentRecords[position] };
      // Only a one-way retirement may change an existing record.
      if (
        currentRecord.retired === true &&
        previousRecord.retired === undefined
      ) {
        delete currentRecord.retired;
      }
      if (JSON.stringify(currentRecord) !== JSON.stringify(previousRecord)) {
        problems.push(
          mode +
            "[" +
            position +
            "] " +
            previousRecord.name +
            ": committed record was modified (append-only)",
        );
      }
    });
  }
  return problems;
}
