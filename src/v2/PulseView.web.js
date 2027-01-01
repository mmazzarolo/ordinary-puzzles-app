import React, { useEffect } from "react";
import { useAnimatedReaction } from "react-native-reanimated";

// The native implementation receives keys and vibrates via BoardLab.
// Browsers can use the same board actions with a roving focus target.
export default function PulseView({ keyInput, onBoardKey, web }) {
  const { token, choose, cancel, cursor, board, describe } = web;
  useAnimatedReaction(
    () => token.value,
    (n, prev) => {
      if (n && n !== prev && matchMedia("(pointer:coarse)").matches)
        navigator.vibrate?.(n % 10 === 3 ? 12 : 6);
    },
  );
  useEffect(() => {
    function key(e) {
      if (
        !keyInput ||
        e.defaultPrevented ||
        e.isComposing ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.target.isContentEditable ||
        e.target.closest?.("input, textarea, select")
      )
        return;
      const k = e.key.toLowerCase();
      const index = e.target?.dataset?.cell;
      if (index === undefined && k !== "z") return;
      // Escape clears the preview. Keep the roving tab stop on the square
      // which still has DOM focus so Tab returns to the same position.
      if (k === "escape") {
        e.preventDefault();
        cancel();
        return;
      }
      // Gesture Handler also maps Space/Enter to a pointer at the board
      // centre. Handle keyboard selection only once, on the focused cell.
      if (index !== undefined && (k === "enter" || k === " ")) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) choose(Number(index));
        return;
      }
      const action = {
        arrowup: "up",
        arrowdown: "down",
        arrowleft: "left",
        arrowright: "right",
        z: "z",
        x: "x",
      }[k];
      if (!action) return;
      e.preventDefault();
      const next = onBoardKey({
        nativeEvent: { key: action, cell: Number(index) },
      });
      if (next !== undefined)
        e.target.parentElement.children[next]?.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", cancel);
    };
  }, [keyInput, onBoardKey, cancel, choose]);

  if (!keyInput) return null;
  return (
    <div
      role="group"
      aria-label="Puzzle board"
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      {Array.from(board.raw, (_, i) => (
        <button
          type="button"
          key={i}
          data-cell={i}
          aria-label={describe(i)}
          tabIndex={(cursor ?? board.lines[0].i) === i ? 0 : -1}
          onClick={(e) => {
            if (!e.detail) choose(i);
          }}
          style={{
            position: "absolute",
            left: ((i % board.w) * 100) / board.w + "%",
            top: (Math.floor(i / board.w) * 100) / board.h + "%",
            width: 100 / board.w + "%",
            height: 100 / board.h + "%",
            padding: 0,
            border: 0,
            background: "none",
            pointerEvents: "none",
          }}
        />
      ))}
    </div>
  );
}
