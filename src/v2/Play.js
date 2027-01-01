import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import {
  Animated,
  View,
  Easing,
  AccessibilityInfo,
  Platform,
} from "react-native";
import {
  byId,
  decode,
  deal,
  lessons,
  farewell,
  practiceInstructions,
} from "./catalog";
import { edit, fresh, rewind } from "./game";
import { solved } from "./rules";
import { moveCue } from "./audio";
import {
  useKit,
  T,
  Title,
  Action,
  Back,
  Fit,
  Art,
  Link,
  abs,
  spread,
  row,
  center,
} from "./ui";
import { Help, printed, SolveStats } from "./Collection";
import Board from "./Board";
import { SharePuzzle } from "./SharePuzzle";

function Undo({ undo, disabled }) {
  const timer = useRef(null),
    held = useRef(false);
  const stop = () => {
    clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  return (
    <Link
      id="undo"
      label="Undo. Hold to rewind."
      quiet
      icon="undo"
      disabled={disabled}
      onPressIn={() => {
        held.current = false;
      }}
      onPressOut={stop}
      delayLongPress={430}
      onLongPress={() => {
        stop();
        held.current = true;
        undo();
        timer.current = setInterval(() => {
          if (!undo(true)) stop();
        }, 142);
      }}
      onPress={() => {
        if (!held.current) undo();
      }}
    >
      undo
    </Link>
  );
}

function prompt(b, d, status, hint) {
  const [o, n, invalid, selected] = status.split("/").map(Number);
  if (status === "blocked" || invalid)
    return { o, selected, text: "Draw straight, without crossing." };
  if (status) {
    const limit = +b.raw[o];
    return {
      text:
        n > limit
          ? "Too long by " + (n - limit)
          : n + " of " + limit + " squares",
      o,
      selected,
    };
  }
  if (b.lines.every((l) => d.paths[l.i].length === l.n) && !solved(b, d.paths))
    return { text: "Check for uncovered dots." };
  const last = d.history.at(-1);
  const long = b.lines.find((l) => d.paths[l.i].length > l.n);
  if (long)
    return {
      text:
        "Too long. Shorten the " +
        long.n +
        " by " +
        (d.paths[long.i].length - long.n) +
        ".",
    };
  if (last && last.after.length > 1 && last.after.length < +b.raw[last.o])
    return { text: last.after.length + " of " + b.raw[last.o] + " squares" };
  return { text: hint || "" };
}

function Readout({ b, d, status, commit, hint }) {
  const { c, reader, compact } = useKit();
  const { o, text, selected } = prompt(b, d, status, hint);
  useEffect(() => {
    if (reader && text) AccessibilityInfo.announceForAccessibility(text);
  }, [reader, text]);
  return (
    <View style={{ ...row, ...center, gap: 12, minHeight: 44 }}>
      <T
        testID="hint"
        accessibilityLiveRegion={Platform.OS === "web" ? "polite" : undefined}
        size={compact ? 15 : 17}
        style={{ flexShrink: 1, textAlign: "center" }}
        color={
          text.startsWith("Too long")
            ? c.warn
            : hint === text
              ? c.muted
              : c.accent
        }
        fit={!hint}
      >
        {text}
      </T>
      {!!selected && d.paths[o]?.length > 1 && (
        <Action id="erase" quiet onPress={() => commit({ o, path: [o] })}>
          <T size={17} style={{ textDecorationLine: "underline" }}>
            erase
          </T>
        </Action>
      )}
    </View>
  );
}

function Reveal({ b, art, s, w, h, children }) {
  const { reduce, c } = useKit();
  const [anim] = useState(() => new Animated.Value(reduce ? 1 : 0));
  const [finished, setFinished] = useState(reduce);
  useEffect(() => {
    if (reduce) return;
    const motion = Animated.timing(anim, {
      toValue: 1,
      duration: 970,
      delay: 125,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    motion.start(({ finished: ok }) => {
      if (ok) setFinished(true);
    });
    return () => motion.stop();
  }, [reduce, anim]);
  const size = Math.min(w / b.h, h / b.w, 78);
  if (finished || reduce) return <Art b={art} c={c} size={size} />;
  const value = (inputRange, outputRange) =>
    anim.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
  return (
    <>
      <Animated.View style={{ ...abs, opacity: value([0, 0.16], [1, 0]) }}>
        {children}
      </Animated.View>
      <Animated.View
        style={{
          ...abs,
          opacity: value([0, 0.16], [0, 1]),
          transform: [
            { rotate: value([0.12, 0.93], ["0deg", "90deg"]) },
            { scale: value([0.1, 0.48, 1], [1, 0.77, size / s]) },
          ],
        }}
      >
        <Art b={art} c={c} size={s} vertical />
      </Animated.View>
    </>
  );
}

export function Play({ data, outcome, dispatch, start, go, help, blocked }) {
  const {
    c,
    compact,
    pad,
    wide,
    reduce,
    reader,
    height,
    click,
    landscape,
    width,
  } = useKit();
  const d = outcome || data.draft;
  const b = useMemo(() => decode(byId[d.id]), [d.id]);
  const [status, report] = useState("");
  const win = !!outcome;
  // A link to the puzzle just solved can start a replay under the same ID.
  // The buttons belong to a specific solve, not the puzzle as a whole.
  const [revealed, reveal] = useState(null);
  const ready = win && revealed === outcome;
  const commit = useCallback((change) => dispatch(b, change), [dispatch, b]);
  const undo = useCallback(
    (repeating = false) => {
      if (!dispatch(b, null)) return false;
      if (!repeating) click(true, "undo");
      return true;
    },
    [dispatch, b, click],
  );
  const art = useMemo(() => (win ? printed(data, b.id) : null), [win, b, data]);
  useEffect(() => {
    if (!outcome) return;
    const timer = setTimeout(
      () => {
        reveal(outcome);
        report("");
        AccessibilityInfo.announceForAccessibility(b.name + " solved");
      },
      reduce ? 0 : 995,
    );
    return () => clearTimeout(timer);
  }, [outcome, reduce, b]);
  const n = win ? data.ids.filter((id) => byId[id].tier === b.tier).length : 0;
  const smallPad = compact ? 15 : Math.min(pad, 24);
  const first = !data.ids.length && !d.moves;
  const board = (
    <Fit style={{ marginVertical: compact ? 4 : Math.min(18, 0.02 * height) }}>
      {(w, h) => {
        const s =
          Math.floor(2 * Math.min((w - 2) / b.w, (h - 2) / b.h, 110)) / 2;
        const grid = (
          <Board
            key={b.id}
            {...{ b, s, c, commit, report, reader, undo }}
            draft={d}
            disabled={win || blocked}
            haptics={data.prefs.haptics}
            classic={data.prefs.classic && !reader}
          />
        );
        return win ? <Reveal {...{ b, art, s, w, h }}>{grid}</Reveal> : grid;
      }}
    </Fit>
  );
  const top = (
    <View style={{ ...spread, minHeight: compact ? 55 : 74 }}>
      <View style={{ flex: 1, paddingRight: 6 }}>
        <T size={compact ? 16 : 18} color={win ? c.accent : c.muted}>
          {win ? "solved" : b.tier}
        </T>
        <Title size={compact ? 30 : 36} testID="puzzle-name">
          {b.name}
        </Title>
      </View>
      {win ? <SharePuzzle id={b.id} /> : <Help go={help} />}
    </View>
  );
  const bottom = win ? (
    <View style={{ minHeight: 92, justifyContent: "space-between" }}>
      <T size={compact ? 19 : 22} fit>
        {n} {b.tier} puzzle{n === 1 ? "" : "s"} solved
      </T>
      <SolveStats event={outcome} />
      <View
        style={{
          ...spread,
          flexDirection: wide ? "column-reverse" : "row",
          alignItems: wide ? "flex-start" : "center",
          opacity: ready ? 1 : 0,
        }}
      >
        <Link id="home" disabled={!ready} onPress={go}>
          home
        </Link>
        <Link
          id="another"
          disabled={!ready}
          size={compact ? 16 : 19}
          accent
          after="next"
          onPress={() => start(deal(data, b.tier))}
        >
          another {b.tier}
        </Link>
      </View>
    </View>
  ) : (
    <View>
      <Readout
        {...{ b, d, status, commit }}
        hint={
          first
            ? reader
              ? "Choose a number, then an endpoint."
              : data.prefs.classic
                ? "Drag from a number to begin."
                : "Drag, or tap a number and then an end."
            : ""
        }
      />
      <View style={{ ...spread, minHeight: 48 }}>
        <Link id="home" onPress={go} icon="back">
          home
        </Link>
        <Undo undo={undo} disabled={!d.history.length || blocked} />
      </View>
    </View>
  );
  return wide ? (
    <View style={{ flex: 1, ...row, paddingHorizontal: smallPad, gap: 28 }}>
      <View style={{ flex: 1, alignSelf: "stretch" }}>{board}</View>
      <View
        style={{
          width: landscape ? Math.min(width * 0.42, 336) : widthForRail(pad),
          ...spread,
          flexDirection: "column",
          height: landscape ? Math.min(390, height * 0.83) : "80%",
          alignItems: "stretch",
        }}
      >
        {top}
        {bottom}
      </View>
    </View>
  ) : (
    <View
      style={{
        flex: 1,
        paddingHorizontal: smallPad,
        paddingTop: compact ? 0 : 7,
        paddingBottom: compact ? 0 : 6,
      }}
    >
      {top}
      {board}
      {bottom}
    </View>
  );
}
const widthForRail = (pad) => Math.max(229, pad * 4.6);

export function Practice({
  index,
  next,
  back,
  close,
  complete,
  haptics,
  classic,
}) {
  const { c, pad, compact, reader, click, landscape, width, height } = useKit();
  const last = index === lessons.length - 1;
  const b = lessons[index].b;
  const [status, report] = useState("");
  const [d, setDraft] = useState(() => fresh(b));
  const ref = useRef(d);
  const done = solved(b, d.paths);
  const commit = useCallback(
    (change) => {
      if (solved(b, ref.current.paths)) return;
      const value = edit(b, ref.current, change);
      if (value === ref.current) return;
      ref.current = value;
      setDraft(value);
      const won = solved(b, value.paths);
      click(false, moveCue(b, change, won));
      if (won) complete(index + 1, last);
    },
    [b, index, last, complete, click],
  );
  const undo = useCallback(
    (repeating = false) => {
      const value = rewind(ref.current);
      if (value === ref.current) return false;
      ref.current = value;
      setDraft(value);
      if (!repeating) click(true, "undo");
      return true;
    },
    [click],
  );
  const { title, copy, hint } =
    last && done ? farewell : practiceInstructions(index, classic, reader);
  useEffect(() => {
    if (reader && done)
      AccessibilityInfo.announceForAccessibility(
        last
          ? farewell.title + " " + farewell.copy
          : "Solved. Next lesson available.",
      );
  }, [reader, done, last]);
  const short = landscape && height < 500;
  const intro = (
    <>
      <View style={spread}>
        <Back go={close} close />
        <View style={{ ...row, gap: 7 }}>
          {lessons.map((_, j) => (
            <View
              key={j}
              style={{
                width: 10,
                height: 10,
                borderRadius: 6,
                backgroundColor: j <= index ? c.accent : c.edge,
              }}
            />
          ))}
        </View>
      </View>
      <T
        testID="lesson-title"
        accessibilityLabel={title.replaceAll("\u00a0", " ")}
        accessibilityRole="header"
        style={{ marginTop: short ? 4 : compact ? 10 : 24 }}
        size={short ? 20 : compact ? 23 : 28}
      >
        {title}
      </T>
      <T
        weight="Semibold"
        size={short ? 15 : compact ? 17 : 19}
        style={{
          lineHeight: short ? 19 : compact ? 23 : 27,
          marginTop: short ? 6 : 12,
        }}
      >
        {copy}
      </T>
    </>
  );
  const board = (
    <Fit style={{ marginVertical: 10 }}>
      {(w, h) => (
        <Board
          s={Math.min((w - 2) / b.w, (h - 2) / b.h, 100)}
          draft={d}
          disabled={done}
          classic={classic && !reader}
          {...{ b, c, commit, report, haptics, reader, undo }}
        />
      )}
    </Fit>
  );
  const controls = (
    <>
      <View style={{ minHeight: short ? 44 : compact ? 58 : 86, ...center }}>
        {!done && <Readout {...{ b, d, status, commit, hint }} />}
      </View>
      <View style={spread}>
        {index > 0 ? <Back go={back} /> : <View />}
        {!done && !!d.history.length && <Undo {...{ undo }} />}
        <Link
          id="next"
          disabled={!done}
          accent
          after="next"
          onPress={last ? close : next}
        >
          {last ? "done" : "next"}
        </Link>
      </View>
    </>
  );
  if (landscape)
    return (
      <View
        style={{
          flex: 1,
          ...row,
          paddingHorizontal: short ? 14 : pad,
          gap: short ? 18 : 40,
        }}
      >
        <View style={{ flex: 1, alignSelf: "stretch" }}>{board}</View>
        <View
          style={{
            width: Math.min(width * 0.48, 405),
            justifyContent: "space-between",
            height: short ? "100%" : "80%",
          }}
        >
          <View>{intro}</View>
          <View>{controls}</View>
        </View>
      </View>
    );
  return (
    <View style={{ flex: 1, paddingHorizontal: pad }}>
      {intro}
      {board}
      {controls}
    </View>
  );
}
