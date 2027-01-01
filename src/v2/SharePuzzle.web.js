import React, { useState } from "react";
import { Link } from "./ui";
import { byId } from "./catalog";
import { puzzleLink } from "./sharing";
export function SharePuzzle({ id, size = 17 }) {
  const [copied, set] = useState(false);
  const share = async () => {
    const url =
      location.protocol === "file:"
        ? puzzleLink(id)
        : new URL(new URL(puzzleLink(id)).pathname, location.origin).href;
    try {
      if (navigator.share)
        await navigator.share({
          text: byId[id].name + " · " + byId[id].tier,
          url,
        });
      else {
        await navigator.clipboard.writeText(url);
        set(true);
      }
    } catch (e) {
      if (e.name !== "AbortError") window.prompt("Copy this puzzle link", url);
    }
  };
  return (
    <Link id="share-puzzle" size={size} onPress={share}>
      {copied ? "link copied" : "share puzzle"}
    </Link>
  );
}
