import { byId, known } from "./catalog";

// A link identifies only the starting grid. Never include paths, a solution,
// solve details or preferences, even when sharing from a completed puzzle.
export function puzzleLink(id) {
  if (!known(id)) throw Error("Unknown puzzle");
  return "https://ordinarypuzzles.com/p/" + id + "/";
}

export function invitation(
  id,
  appOnly = process.env.EXPO_PUBLIC_APP_ONLY_LINKS === "1",
) {
  const b = byId[id];
  if (appOnly) {
    const link = `ordinarypuzzles://p/${id}/`;
    const fallback = b.retired
      ? ""
      : `\n\nOr open Progress → ${b.tier} and search for “${b.name}”.`;
    return `Play “${b.name}” (${b.tier}) in Ordinary Puzzles 2.0\n${link}${fallback}`;
  }
  return b.name + " · " + b.tier + "\n" + puzzleLink(id);
}

// Ignore unrelated launches (including development URLs). An empty id
// denotes a puzzle link that this version cannot open.
export function linkedPuzzle(url) {
  if (typeof url !== "string") return null;
  const prefix =
    /^(?:https:\/\/ordinarypuzzles\.com\/|ordinarypuzzles:\/\/)p\//i;
  if (!prefix.test(url)) return null;
  const path = url.replace(prefix, "").split(/[?#]/, 1)[0];
  const id = /^([0-9a-f]{12})\/?$/i.exec(path)?.[1]?.toLowerCase();
  return id && known(id) ? id : "";
}
