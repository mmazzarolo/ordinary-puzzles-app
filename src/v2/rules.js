// Stateless preview shared by RN and the UI runtime. Each path is sorted.
export function box(path, w) {
  "worklet";
  const a = path[0],
    z = path[path.length - 1];
  return {
    x: a % w,
    y: Math.floor(a / w),
    w: 1 + (z % w) - (a % w),
    h: 1 + Math.floor(z / w) - Math.floor(a / w),
  };
}
export function at(x, y, size, w, h, down) {
  "worklet";
  const col = Math.floor(x / size),
    row = Math.floor(y / size);
  if (col >= 0 && col < w && row >= 0 && row < h) return col + row * w;
  // A fast swipe can skip the edge cell. Never start a gesture outside
  // the board or turn a release just past its starting cell into a tap.
  if (down == null) return -1;
  const edge =
    Math.max(0, Math.min(w - 1, col)) + Math.max(0, Math.min(h - 1, row)) * w;
  return edge === down ? -1 : edge;
}
export function pickup(paths, p) {
  "worklet";
  for (let key in paths) {
    let a = paths[key];
    if (p === +key || p === a[0] || p === a[a.length - 1]) return +key;
  }
  return -1;
}
// Drag, two-tap and keyboard choices share the same span and collision limits.
export function stroke(paths, w, o, p, handle, dragLimit) {
  "worklet";
  if (o < 0 || p < 0) return null;
  let c = paths[o],
    d = Math.floor(o / w) === Math.floor(p / w) ? 1 : o % w === p % w ? w : 0;
  if (!d) return null;
  if (o === p) {
    if (handle === o) return [o];
    return handle < o ? c.slice(c.indexOf(o)) : c.slice(0, c.indexOf(o) + 1);
  }
  let a = Math.min(o, p),
    z = Math.max(o, p);
  if (c.length > 1 && d === c[1] - c[0]) {
    if (p > o && handle >= o) a = Math.min(a, c[0]);
    if (p < o && handle <= o) z = Math.max(z, c[c.length - 1]);
  }
  if (dragLimit != null) {
    // The span includes ink on the opposite side of the clue.
    const span = (dragLimit - 1) * d;
    if (p > o) z = Math.min(z, a + span);
    else a = Math.max(a, z - span);
    // Older drafts can already exceed the clue. Keep their fixed end
    // intact until the player shortens it.
    if ((a >= o && p < o) || (z <= o && p > o)) return c;
  }
  for (let key in paths) {
    if (+key === o) continue;
    for (const i of paths[key]) {
      if (i < a || i > z || (i - a) % d !== 0) continue;
      if (dragLimit == null) return null;
      if (i < o) a = i + d;
      else z = i - d;
      // Trying a blocked direction must not erase a previous line.
      if (a === o && z === o) return c;
    }
  }
  let path = [];
  for (let i = a; i <= z; i += d) path.push(i);
  return path;
}
export function start(paths, p, raw) {
  "worklet";
  let o = pickup(paths, p);
  return o < 0 ? null : { o, handle: p, p, path: paths[o], limit: +raw[o] };
}
export function update(paths, w, g, p) {
  "worklet";
  if (!g || g.p === p) return g;
  const path = stroke(paths, w, g.o, p, g.handle, g.limit);
  return { ...g, p, path: path || g.path, invalid: !path };
}
export function initial(b) {
  return Object.fromEntries(b.lines.map((l) => [l.i, [l.i]]));
}
export function solved(b, paths) {
  "worklet";
  return (
    b.lines.every((l) => paths[l.i].length === l.n) &&
    b.dots.every((d) => b.lines.some((l) => paths[l.i].includes(d)))
  );
}

// A stationary second touch sets an endpoint. Dragging from another
// handle always starts a new stroke, even when a clue was selected.
export function lift(paths, w, active, selected, p, classic) {
  "worklet";
  if (!active || (p < 0 && !active.moved)) return { selected: null };
  const g = active.g;
  const tap = active.down === p && !active.moved;
  if (tap && !classic) {
    if (selected) {
      if (p === selected.handle)
        return selected.o === p
          ? { selected: null, edit: { o: p, path: [p] } }
          : { selected: null };
      // Tapping another handle selects that line, even when it lies
      // beyond the selected clue's reach. An empty target extends the line.
      if (g && g.o !== selected.o) return { selected: g };
      const path = stroke(
        paths,
        w,
        selected.o,
        p,
        selected.handle,
        selected.limit,
      );
      if (path) return { selected: null, edit: { o: selected.o, path } };
      if (!g) return { selected, invalid: true };
    }
    return { selected: g };
  }
  if (!g || (!tap && p === g.handle)) return { selected: null };
  // Include a last move delivered only on touch-up, using the exact same
  // bounds as the preview. Off-axis drift keeps the last straight segment.
  const path = tap ? [g.o] : update(paths, w, g, p).path;
  return { selected: null, edit: { o: g.o, path } };
}

// Validate against the previous position without consulting a solution. Even
// archived boards with more than one legal finish must remain playable.
export function legal(b, paths, o, p) {
  if (
    !Object.hasOwn(paths, o) ||
    !Array.isArray(p) ||
    !p.includes(o) ||
    p.length > Math.max(b.w, b.h)
  )
    return false;
  const step = p[1] - p[0];
  if (p.length > 1 && step !== 1 && step !== b.w) return false;
  if (
    step === 1 &&
    Math.floor(p[0] / b.w) !== Math.floor(p[p.length - 1] / b.w)
  )
    return false;
  if (
    !p.every(
      (i, j) =>
        Number.isInteger(i) &&
        i >= 0 &&
        i < b.raw.length &&
        (!j || i - p[j - 1] === step),
    )
  )
    return false;
  return !Object.keys(paths).some(
    (k) => +k !== o && paths[k].some((i) => p.includes(i)),
  );
}
