// Both browser boards use the game's movement and collision rules.
import { at as cell, lift as finish } from "./rules.js";
export * from "./rules.js";

// A quick flick may arrive as just down + up. Use the same axis for
// preview and release, even if the browser skipped all intermediate cells.
// Allow one square of drift only when one direction clearly dominates.
export function at(x, y, size, w, h, down) {
  const p = cell(x, y, size, w, h, down);
  if (down == null || p < 0 || p === down) return p;
  const col = down % w;
  const row = Math.floor(down / w);
  if (p % w === col || Math.floor(p / w) === row) return p;
  const dx = Math.abs(x / size - col - 0.5);
  const dy = Math.abs(y / size - row - 0.5);
  if (dx >= 2 * dy && dy < 1.5) return row * w + (p % w);
  if (dy >= 2 * dx && dx < 1.5) return Math.floor(p / w) * w + col;
  return p;
}

export function lift(paths, width, active, selected, target, classic) {
  if (classic) return finish(paths, width, active, selected, target, true);
  const tap = active && !active.moved && active.down === target;
  if (tap && paths[target]?.length > 1) {
    // Erase on release so a drag from the number can still grow the line.
    return { selected: null, edit: { o: target, path: [target] } };
  }
  if (
    tap &&
    selected &&
    selected.handle !== selected.o &&
    target !== selected.handle
  ) {
    // A tap on an end followed by a tap beyond the number should keep
    // the first end in place. Dragging an end still moves that end.
    selected = { ...selected, handle: selected.o };
  }
  return finish(paths, width, active, selected, target, false);
}
