// Both browser boards use the game's movement and collision rules.
import { lift as finish } from "./rules.js";
export * from "./rules.js";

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
