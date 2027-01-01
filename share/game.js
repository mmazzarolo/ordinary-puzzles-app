import {
  at,
  box,
  initial,
  legal,
  lift,
  solved,
  start,
  update,
} from "../src/v2/rules.js";

const el = (id) => document.getElementById(id);
const { id, rows, name, tier } = JSON.parse(el("puzzle").textContent);
// A portable copy always starts with the original clues. Capture the static
// page before drawing a single cell or reading any saved moves.
const portable =
  location.protocol === "file:"
    ? new Blob(["<!doctype html>\n", document.documentElement.outerHTML], {
        type: "text/html;charset=utf-8",
      })
    : null;
const w = rows[0].length,
  h = rows.length,
  raw = rows.join("");
const b = { w, h, raw, lines: [], dots: [] };
const grid = el("board");
grid.style.setProperty("--w", w);
grid.style.setProperty("--h", h);
grid.style.setProperty("--s", 100 / w + "%");
const cells = [],
  strokes = new Map();
for (const [i, v] of [...raw].entries()) {
  const cell = document.createElement("button");
  cell.setAttribute("type", "button");
  cell.dataset.index = i;
  cell.className = v === "." ? "cell dot" : "cell";
  cell.style.left = ((i % w) * 100) / w + "%";
  cell.style.top = (Math.floor(i / w) * 100) / h + "%";
  cell.style.height = 100 / h + "%";
  const mark = document.createElement("b");
  if (+v) {
    b.lines.push({ i, n: +v });
    mark.textContent = v;
    const line = document.createElement("div");
    line.setAttribute("aria-hidden", "true");
    strokes.set(i, line);
    grid.append(line);
  } else if (v === ".") b.dots.push(i);
  cell.append(mark);
  cell.tabIndex = -1;
  grid.append(cell);
  cells.push(cell);
}

let paths = initial(b),
  history = [],
  selected = null,
  active = null;
const storageKey = "ordinary/shared/1/" + id;
try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (stored) {
    const restored = initial(b);
    for (const { i } of b.lines) {
      if (!legal(b, restored, i, stored.paths[i])) throw Error();
      restored[i] = stored.paths[i];
    }
    paths = restored;
    // Each undo is independently checked before use.
    if (Array.isArray(stored.history)) history = stored.history.slice(-500);
  }
} catch {
  /* Optional storage. The page also works in a private tab. */
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ paths, history }));
  } catch {
    /* Storage may be disabled. */
  }
}

let done = solved(b, paths);
let cursor = b.lines[0].i;
cells[cursor].tabIndex = 0;
function refresh(invalid = false) {
  const hot = active?.g || selected;
  const covered = new Set();
  for (const { i, n } of b.lines) {
    const moving = hot?.o === i;
    const path = moving ? hot.path : paths[i];
    const rect = box(path, w);
    const line = strokes.get(i);
    const full = path.length === n;
    if (full || moving) for (const p of path) covered.add(p);
    line.className =
      "line" +
      (moving ? " hot" : full ? " full" : path.length > 1 ? " partial" : "") +
      (path.length > n ? " long" : "");
    Object.assign(line.style, {
      left: ((rect.x + 0.067) * 100) / w + "%",
      top: ((rect.y + 0.067) * 100) / h + "%",
      width: ((rect.w - 0.134) * 100) / w + "%",
      height: ((rect.h - 0.134) * 100) / h + "%",
    });
  }
  cells.forEach((cell, i) => {
    cell.classList.toggle("covered", covered.has(i));
    if (active) return;
    const owner = b.lines.find((l) => paths[l.i].includes(i));
    const label = +raw[i]
      ? "number " + raw[i]
      : raw[i] === "."
        ? "dot"
        : "empty";
    const length = owner ? ", " + paths[owner.i].length + " of " + owner.n : "";
    cell.setAttribute(
      "aria-label",
      "Row " +
        (Math.floor(i / w) + 1) +
        ", column " +
        ((i % w) + 1) +
        ", " +
        label +
        length,
    );
  });
  const hint = el("hint");
  const long = b.lines.find((l) => paths[l.i].length > l.n);
  const uncovered = b.lines.every((l) => paths[l.i].length === l.n);
  hint.dataset.state =
    invalid || (long && !hot) ? "warning" : hot || done ? "active" : "";
  hint.textContent = done
    ? "solved."
    : invalid
      ? "Draw straight, without crossing."
      : hot
        ? hot.path.length + " of " + raw[hot.o] + " squares"
        : long
          ? "Too long. Shorten the " +
            long.n +
            " by " +
            (paths[long.i].length - long.n) +
            "."
          : uncovered
            ? "Check for uncovered dots."
            : history.length
              ? "Cover every dot without crossing lines."
              : "Drag, or tap a number and then an end.";
  el("undo").disabled = !history.length;
  el("undo").hidden = done;
  el("replay").hidden = !done;
}

function apply(change) {
  if (!change || done) return;
  const { o, path } = change;
  if (String(path) === String(paths[o]) || !legal(b, paths, o, path)) return;
  history.push({ o, before: paths[o] });
  if (history.length > 500) history.shift();
  paths[o] = path;
  done = solved(b, paths);
  save();
}
function begin(i, pointer) {
  active = { down: i, g: start(paths, i, raw), moved: false, pointer };
}
function end(i) {
  if (!active) return;
  const change = lift(paths, w, active, selected, i, false);
  selected = change.selected;
  active = null;
  apply(change.edit);
  refresh(change.invalid);
}
function cancel() {
  active = null;
  selected = null;
  refresh();
}
function index(e) {
  const r = grid.getBoundingClientRect();
  return at(
    e.clientX - r.left,
    e.clientY - r.top,
    r.width / w,
    w,
    h,
    active?.down,
  );
}
grid.onpointerdown = (e) => {
  if (done || e.button !== 0) return;
  if (!e.isPrimary) {
    cancel();
    return;
  }
  const i = index(e);
  if (i < 0) return;
  e.preventDefault();
  grid.setPointerCapture(e.pointerId);
  begin(i, e.pointerId);
  refresh();
};
grid.onpointermove = (e) => {
  if (active?.pointer !== e.pointerId) return;
  const i = index(e);
  if (i === (active.g?.p ?? active.down)) return;
  active.g = update(paths, w, active.g, i);
  active.moved = true;
  refresh(active.g?.invalid);
};
grid.onpointerup = (e) => {
  if (active?.pointer === e.pointerId) end(index(e));
};
grid.onpointercancel = grid.onlostpointercapture = (e) => {
  if (active?.pointer === e.pointerId) cancel();
};
window.addEventListener("blur", () => {
  if (active) cancel();
});
grid.onfocusin = (e) => {
  const i = Number(e.target.dataset.index);
  if (!cells[i]) return;
  cells[cursor].tabIndex = -1;
  cursor = i;
  cells[i].tabIndex = 0;
};
grid.onclick = (e) => {
  // A keyboard or accessibility click has no corresponding pointer down.
  if (done || active || e.detail) return;
  const i = Number(e.target.closest("button")?.dataset.index);
  if (cells[i]) {
    begin(i);
    end(i);
  }
};
grid.onkeydown = (e) => {
  if (done || e.ctrlKey || e.altKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (key === "escape") cancel();
  if (key === "z") el("undo").click();
  if (key === "x") {
    const o = selected?.o ?? start(paths, cursor, raw)?.o;
    if (o !== undefined) apply({ o, path: [o] });
    cancel();
  }
  if (key.startsWith("arrow")) {
    e.preventDefault();
    let i = cursor;
    if (key === "arrowleft" && i % w) i--;
    if (key === "arrowright" && i % w < w - 1) i++;
    if (key === "arrowup" && i >= w) i -= w;
    if (key === "arrowdown" && i < raw.length - w) i += w;
    cells[i].focus();
  }
};
el("undo").onclick = () => {
  if (done) return;
  const last = history.pop();
  if (last && Number.isInteger(last.o) && legal(b, paths, last.o, last.before))
    paths[last.o] = last.before;
  else history = [];
  save();
  cancel();
};
el("replay").onclick = () => {
  paths = initial(b);
  history = [];
  done = false;
  save();
  cancel();
};
el("help").onclick = () => document.querySelector("dialog").showModal();
if (portable) {
  const file = document.createElement("a");
  file.id = "share";
  file.href = URL.createObjectURL(portable);
  file.download = tier + "-" + name.replaceAll(" ", "-") + ".html";
  file.textContent = "save puzzle file";
  el("share").replaceWith(file);
  document.querySelector(".app").remove();
} else
  el("share").onclick = async () => {
    const url = document.querySelector("link[rel=canonical]").href;
    try {
      if (navigator.share) {
        await navigator.share({ text: name + " · " + tier, url });
      } else {
        await navigator.clipboard.writeText(url);
        el("share").textContent = "link copied";
        setTimeout(() => (el("share").textContent = "share puzzle"), 1800);
      }
    } catch (error) {
      if (error.name !== "AbortError") window.prompt("Copy puzzle link", url);
    }
  };
refresh();
