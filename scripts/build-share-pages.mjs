// Static, independent of the legacy /play game. No private fonts, solutions,
// player data, redirects or database are needed to open a shared puzzle.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { derivePuzzleId } from "./puzzle-id.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (file) => readFileSync(join(root, file), "utf8");
const out = resolve(process.env.SHARE_OUTPUT_DIR || join(root, "dist-share"));
const { modes } = JSON.parse(read("src/op-puzzle-pack/puzzle-pack.json"));
const { additions } = JSON.parse(read("src/v2/catalog.json"));
const preview = process.env.SHARE_PREVIEW_ID;
const dest = join(out, "p");
const rules = read("src/v2/rules.js");
const css = read("share/game.css");
const template = read("share/index.html");
const icon = Buffer.from(read("assets/images/icon.svg")).toString("base64");
const game = read("share/game.js").replace("../src/v2/rules.js", "./rules.js");
const seen = new Set();

mkdirSync(out, { recursive: true });
if (!preview) {
  mkdirSync(dest, { recursive: true });
  writeFileSync(join(dest, "game.css"), css);
  writeFileSync(join(dest, "rules.js"), rules);
  writeFileSync(join(dest, "game.js"), game);
}

for (const [tier, base] of Object.entries(modes)) {
  for (const record of [...base, ...additions.filter((r) => r.mode === tier)]) {
    const { id, rows, name } = record;
    if (preview && id !== preview) continue;
    if (derivePuzzleId(record) !== id || seen.has(id))
      throw Error("Invalid puzzle id " + id);
    seen.add(id);
    const metadata = { id, name, tier, rows };
    const values = {
      ...metadata,
      icon,
      puzzle: JSON.stringify(metadata).replace(/</g, "\\u003c"),
    };
    const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
      key === "puzzle"
        ? values.puzzle
        : values[key]
            .replaceAll("&", "&amp;")
            .replaceAll('"', "&quot;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;"),
    );
    if (preview) {
      // A single portable file for reviewing a specific board offline.
      const inline = game.replace(
        "./rules.js",
        "data:text/javascript;base64," + Buffer.from(rules).toString("base64"),
      );
      const portable = html
        .replace(
          '<link rel="stylesheet" href="../game.css" />',
          () =>
            "<style>" + css.replace(/@font-face\s*{[^}]*}/g, "") + "</style>",
        )
        .replace(
          '<script type="module" src="../game.js"></script>',
          () => '<script type="module">' + inline + "</script>",
        );
      if (
        !portable.includes("<style>") ||
        !portable.includes("data:text/javascript;base64,")
      )
        throw Error("Incomplete preview");
      writeFileSync(join(out, id + ".html"), portable);
    } else {
      const folder = join(dest, id);
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, "index.html"), html);
    }
  }
}
if (!seen.size) throw Error("No matching puzzle");
console.log("Shared puzzles:", seen.size);
