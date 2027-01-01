import { useEffect, useRef } from "react";
export const hasHaptics =
  !!navigator.vibrate && matchMedia("(any-pointer:coarse)").matches;

export function useBrowser({ route, modal, back, c, p }) {
  const onBack = useRef(back);
  useEffect(() => {
    onBack.current = back;
  }, [back]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.palette = p.palette;
    root.dataset.mode = c.night ? "dark" : "light";
    root.dataset.reduce = String(p.reduce);
    root.style.setProperty("--color-background-root", c.paper);
    root.style.setProperty("--focus", c.accent);
    document.querySelector("meta[name=theme-color]").content = c.paper;
    try {
      localStorage.setItem(
        "ordinary/home/theme",
        JSON.stringify({
          palette: p.palette,
          mode: { day: "light", night: "dark" }[p.appearance],
        }),
      );
    } catch {
      /* Storage can be disabled. */
    }
  }, [c, p]);
  useEffect(() => {
    if (location.protocol === "file:") return;
    const pop = () => onBack.current();
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (location.protocol === "file:") return;
    // One marker is enough. Back follows the same route transitions as
    // Android, including nested practice and replay screens.
    const inside = route !== "home" || !!modal;
    if (inside && !history.state?.game) history.pushState({ game: true }, "");
    if (!inside && history.state?.game) history.back();
  }, [route, modal]);
  useEffect(() => {
    function escape(e) {
      if (
        e.key === "Escape" &&
        !modal &&
        route !== "home" &&
        e.target.tagName !== "INPUT" &&
        !e.target.hasAttribute("data-cell")
      )
        onBack.current();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [modal, route]);
}
