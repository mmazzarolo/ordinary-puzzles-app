import React, { useEffect, useMemo, useState } from "react";
import {
  Platform,
  StyleSheet,
  View,
  Text,
  Pressable,
  AccessibilityInfo,
} from "react-native";
import PulseView from "./PulseView";
import { lift } from "./input";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useAnimatedReaction,
  useSharedValue,
  useDerivedValue,
  useAnimatedProps,
} from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { at, box, start, update, solved } from "./rules";
import { digitStyle, useKit } from "./ui";
import { needsSync } from "./boardSync";

const abs = { position: "absolute" };
// In a browser the next pointerdown can arrive before passive effects
// run. Apply an undo to the gesture state before painting the new board.
const useDraftSync = Platform.OS === "web" ? React.useLayoutEffect : useEffect;

function place(p, w, s) {
  "worklet";
  if (!p) return { left: 0, top: 0, width: 0, height: 0, opacity: 0 };
  const b = box(p, w),
    pad = Math.min(s * 0.065, 3.7);
  return {
    left: b.x * s + pad,
    top: b.y * s + pad,
    width: b.w * s - 2 * pad,
    height: b.h * s - 2 * pad,
    opacity: 1,
  };
}
const position = (i, w, s) => ({
  ...abs,
  left: (i % w) * s,
  top: Math.floor(i / w) * s,
  width: s,
  height: s,
  alignItems: "center",
  justifyContent: "center",
});

function Grid({ w, h, s, c }) {
  return (
    <>
      {Array.from({ length: w + 1 }, (_, x) => (
        <View
          key={"x" + x}
          style={{
            ...abs,
            left: x * s,
            height: h * s,
            width: 1,
            backgroundColor: c.rule,
          }}
        />
      ))}
      {Array.from({ length: h + 1 }, (_, y) => (
        <View
          key={"y" + y}
          style={{
            ...abs,
            top: y * s,
            height: 1,
            width: w * s,
            backgroundColor: c.rule,
          }}
        />
      ))}
    </>
  );
}
// Solved history opens on the blank puzzle so a replay is spoiler-free.
export function PuzzlePreview({ b, c, s }) {
  const { w, h, raw } = b;
  return (
    <View
      style={{ width: w * s, height: h * s }}
      accessible
      accessibilityLabel="Starting board"
    >
      <Grid {...{ w, h, s, c }} />
      {[...raw].map((v, i) =>
        v === " " ? null : (
          <View key={i} style={position(i, w, s)}>
            {v === "." ? (
              <View
                style={{
                  backgroundColor: c.ink,
                  width: s * 0.196,
                  height: s * 0.196,
                  borderRadius: s * 0.1,
                }}
              />
            ) : (
              <View
                style={{
                  ...place([i], w, s),
                  left: 0,
                  top: 0,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: s * 0.095,
                  borderColor: c.ink,
                  borderWidth: Math.min(2.4, s * 0.059),
                }}
              >
                <Text
                  allowFontScaling={false}
                  style={[digitStyle(s), { color: c.ink }]}
                >
                  {v}
                </Text>
              </View>
            )}
          </View>
        ),
      )}
    </View>
  );
}

function Line({ o, n, w, s, hot, local, c }) {
  const style = useAnimatedStyle(() => {
    const p = local.value.paths[o],
      full = p.length === n,
      long = p.length > n;
    return {
      ...place(p, w, s),
      opacity: hot.value?.o === o ? 0 : 1,
      backgroundColor: full ? c.ink : p.length > 1 ? c.tint : c.paper,
      borderWidth: full ? 0 : Math.min(2.4, s * 0.059),
      borderColor: long ? c.warn : c.ink,
      borderStyle: long ? "dashed" : "solid",
    };
  });
  return (
    <Animated.View
      collapsable={false}
      style={[abs, { borderRadius: s * 0.095 }, style]}
    />
  );
}
function Mark({ i, w, s, hot, owners, c, v }) {
  const dot = v === ".";
  const style = useAnimatedStyle(() => {
    const g = hot.value,
      owner = owners.value[i];
    const color = g?.path.includes(i)
      ? c.onAccent
      : owner !== undefined && owner !== g?.o
        ? c.paper
        : c.ink;
    return dot ? { backgroundColor: color } : { color };
  });
  return (
    <View style={position(i, w, s)}>
      {dot ? (
        <Animated.View
          style={[
            { width: s * 0.196, height: s * 0.196, borderRadius: s * 0.1 },
            style,
          ]}
        />
      ) : (
        <Animated.Text allowFontScaling={false} style={[digitStyle(s), style]}>
          {v}
        </Animated.Text>
      )}
    </View>
  );
}

function cellDescription(i, b, paths) {
  const shape =
    b.raw[i] === "." ? "dot" : +b.raw[i] ? "number " + b.raw[i] : "empty";
  const owner = b.lines.find((l) => paths[l.i].includes(i));
  const p = owner && paths[owner.i];
  return (
    "Row " +
    (1 + Math.floor(i / b.w)) +
    ", column " +
    (1 + (i % b.w)) +
    ", " +
    shape +
    (owner
      ? ", " +
        p.length +
        " of " +
        owner.n +
        (p.length > 1
          ? p[0] === i || p.at(-1) === i
            ? ", end"
            : ", middle"
          : "")
      : "")
  );
}

// Reanimated SharedValues are mutable UI-runtime handles. React Compiler
// cannot analyze worklets or Gesture.Pan(), and subscribing React to
// .value from a dependency list would block rendering on the UI thread.
/* oxlint-disable react/react-compiler */
// B keeps both the moving and committed ink on the UI thread. React
// receives completed moves, with a revision so Undo can supersede them.
export default function Board({
  b,
  s,
  c,
  draft,
  commit,
  report,
  haptics,
  classic,
  reader,
  disabled,
  undo,
}) {
  const { w, h, raw } = b,
    { paths, revision, epoch } = draft;
  const { click } = useKit();
  const token = useSharedValue(0);
  const feedback = useAnimatedProps(() => ({ feedbackToken: token.value }));
  const selected = useSharedValue(null),
    active = useSharedValue(null);
  const local = useSharedValue({ paths, revision, epoch });
  const blocked = useSharedValue(false);
  const locked = useDerivedValue(
    () => disabled || solved(b, local.value.paths),
  );
  const hot = useDerivedValue(() => active.value?.g || selected.value);
  const owners = useDerivedValue(() => {
    const map = {},
      list = local.value.paths;
    for (const k in list)
      if (list[k].length === +raw[k]) for (const i of list[k]) map[i] = +k;
    return map;
  });
  useDraftSync(() => {
    if (needsSync(local.value, revision, epoch)) {
      selected.value = null;
      active.value = null;
      blocked.value = false;
      local.value = { paths, revision, epoch };
    }
  }, [paths, revision, epoch, selected, active, blocked, local]);
  useAnimatedReaction(
    () => {
      const g = hot.value;
      return g
        ? [
            g.o,
            g.path.length,
            g.invalid || blocked.value ? 1 : 0,
            selected.value && !active.value ? 1 : 0,
          ].join("/")
        : blocked.value
          ? "blocked"
          : "";
    },
    (v, prev) => {
      if (v !== prev) scheduleOnRN(report, v);
    },
  );
  // The chosen endpoint can be capped by the clue or an obstacle.
  // Read the result from the UI runtime, not the pre-tap React snapshot.
  const announce = React.useCallback(
    (i, nextPaths, invalid) => {
      AccessibilityInfo.announceForAccessibility(
        invalid
          ? "Choose a square in the same row or column."
          : cellDescription(i, b, nextPaths),
      );
    },
    [b],
  );
  const { gesture, choose, cancel } = useMemo(() => {
    function signal(kind) {
      "worklet";
      if (haptics) token.value = token.value + 10 - (token.value % 10) + kind;
    }
    function tick(g, path) {
      "worklet";
      if (
        !g ||
        path[0] !== g.path[0] ||
        path[path.length - 1] !== g.path[g.path.length - 1]
      )
        signal(path.length === +raw[g.o] ? 3 : 2);
    }
    function begin(p) {
      "worklet";
      blocked.value = false;
      if (locked.value || p < 0) return;
      const g = start(local.value.paths, p, raw);
      active.value = { down: p, g, moved: false };
      if (g || selected.value) signal(1);
    }
    function cancel() {
      "worklet";
      active.value = null;
      selected.value = null;
      blocked.value = false;
    }
    function end(p, forceTap) {
      "worklet";
      if (!active.value || locked.value) return;
      const state = local.value,
        g = active.value.g;
      const result = lift(
        state.paths,
        w,
        active.value,
        selected.value,
        p,
        classic && !forceTap,
      );
      const edit = result.edit;
      if (edit && String(edit.path) !== String(state.paths[edit.o])) {
        if (!g || g.o !== edit.o || p !== g.p || !active.value.moved)
          tick(g?.o === edit.o ? g : selected.value, edit.path);
        const rev = state.revision + 1;
        local.value = {
          paths: { ...state.paths, [edit.o]: edit.path },
          revision: rev,
          epoch: state.epoch,
        };
        scheduleOnRN(commit, { ...edit, revision: rev, epoch: state.epoch });
      } else if (result.selected && !result.invalid) {
        scheduleOnRN(click, false);
      }
      if (reader && forceTap) {
        const end =
          edit && !edit.path.includes(p)
            ? p < edit.o
              ? edit.path[0]
              : edit.path[edit.path.length - 1]
            : p;
        scheduleOnRN(announce, end, local.value.paths, !!result.invalid);
      }
      blocked.value = !!result.invalid;
      selected.value = result.selected;
      active.value = null;
    }
    function choose(p) {
      "worklet";
      begin(p);
      end(p, true);
    }
    const gesture = Gesture.Pan()
      .minDistance(0)
      .maxPointers(1)
      .enabled(!reader && !disabled)
      .shouldCancelWhenOutside(false)
      .onBegin((e) => begin(at(e.x, e.y, s, w, h)))
      .onUpdate((e) => {
        const a = active.value;
        if (!a) return;
        const p = at(e.x, e.y, s, w, h, a.down);
        if (!a.g) {
          if (!a.moved && a.down !== p) active.value = { ...a, moved: true };
          return;
        }
        if (p === a.g.p) return;
        const next = update(local.value.paths, w, a.g, p);
        tick(a.g, next.path);
        active.value = { ...a, g: next, moved: true };
      })
      .onTouchesDown((ev) => {
        if (ev.numberOfTouches > 1) cancel();
      })
      .onTouchesCancelled(() => cancel())
      .onTouchesUp((ev) => {
        const p = ev.changedTouches[0];
        if (p) end(at(p.x, p.y, s, w, h, active.value?.down), false);
      })
      .onFinalize((e, ok) => {
        if (ok) end(at(e.x, e.y, s, w, h, active.value?.down), false);
        active.value = null;
      });
    return { gesture, choose, cancel };
  }, [
    s,
    w,
    h,
    raw,
    click,
    commit,
    announce,
    haptics,
    classic,
    reader,
    disabled,
    active,
    selected,
    token,
    local,
    blocked,
    locked,
  ]);
  const geom = useAnimatedStyle(() => {
    const g = hot.value,
      long = g && g.path.length > +raw[g.o];
    return {
      ...place(g?.path, w, s),
      borderWidth: long ? 2 : 0,
      borderColor: c.onAccent,
      borderStyle: long ? "dashed" : "solid",
    };
  });
  const [cursor, setCursor] = useState(null);
  function onKey(e) {
    if (disabled) return;
    const key = e.nativeEvent.key;
    let i = e.nativeEvent.cell ?? cursor ?? b.lines[0].i;
    if (key === "escape") {
      scheduleOnUI(cancel);
      setCursor(null);
      return;
    }
    if (key === "z") {
      undo();
      return;
    }
    if (key === "x") {
      const o = selected.value?.o ?? start(paths, i, raw)?.o;
      if (o !== undefined) commit({ o, path: [o] });
      scheduleOnUI(cancel);
      return;
    }
    if (key === "choose") scheduleOnUI(choose, i);
    if (key === "left" && i % w > 0) i--;
    if (key === "right" && i % w < w - 1) i++;
    if (key === "up" && i >= w) i -= w;
    if (key === "down" && i < w * (h - 1)) i += w;
    setCursor(i);
    return i;
  }
  return (
    <GestureDetector gesture={gesture}>
      <View
        testID="board"
        collapsable={false}
        style={{ width: w * s, height: h * s }}
      >
        <PulseView
          style={{ ...abs, width: 1, height: 1 }}
          animatedProps={feedback}
          pointerEvents="none"
          keyInput={!disabled && !reader}
          onBoardKey={onKey}
          {...(Platform.OS === "web" && {
            web: {
              token,
              choose,
              cancel,
              cursor,
              board: b,
              describe: (i) => cellDescription(i, b, paths),
            },
          })}
        />
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          <Grid {...{ w, h, s, c }} />
          {b.lines.map((l) => (
            <Line key={l.i} o={l.i} n={l.n} {...{ w, s, hot, local, c }} />
          ))}
          <Animated.View
            collapsable={false}
            style={[
              abs,
              { backgroundColor: c.accent, borderRadius: s * 0.095 },
              geom,
            ]}
          />
          {[...raw].map((v, i) =>
            v === " " ? null : (
              <Mark key={i} {...{ v, i, w, s, c, hot, owners }} />
            ),
          )}
          {Platform.OS !== "web" && cursor !== null && (
            <View
              style={[
                position(cursor, w, s),
                { borderColor: c.accent, borderWidth: 3 },
              ]}
            />
          )}
        </View>
        {reader &&
          !disabled &&
          [...raw].map((_, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={cellDescription(i, b, paths)}
              accessibilityHint="Choose a number, then an endpoint"
              onPress={() => scheduleOnUI(choose, i)}
              style={position(i, w, s)}
            />
          ))}
      </View>
    </GestureDetector>
  );
}
