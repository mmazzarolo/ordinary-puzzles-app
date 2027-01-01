import React, { useEffect, useRef, useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  Alert,
  Animated,
  Easing,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { expo } from "../../app.json";
import {
  Action,
  Back,
  T,
  Icon,
  Link,
  Title,
  useKit,
  palette,
  colors,
  spread,
  row,
  center,
} from "./ui";
import { hasHaptics } from "./browser";
import { SharePuzzle } from "./SharePuzzle";

function Option({ children, divider = false }) {
  const { c, compact } = useKit();
  return (
    <View
      style={{
        ...spread,
        minHeight: compact ? 50 : 56,
        borderTopWidth: divider ? 1 : 0,
        borderColor: c.edge,
      }}
    >
      {children}
    </View>
  );
}

function Switch({ name, id, value, set, words, divider }) {
  const { c, compact } = useKit();
  const size = compact ? 17 : 19;
  return (
    <Option divider={divider}>
      <Action
        id={id}
        label={words ? name + ", " + words[+value] : name}
        accessibilityRole={words ? "button" : "switch"}
        accessibilityState={words ? undefined : { checked: value }}
        onPress={() => set(!value)}
        style={{ flex: 1, ...spread, alignSelf: "stretch" }}
      >
        <T size={size}>{name}</T>
        <T color={c.accent} size={size}>
          {words ? words[+value] : value ? "on" : "off"}
        </T>
      </Action>
    </Option>
  );
}

function Palettes({ selected, change }) {
  const { c, compact, width, pad } = useKit();
  const dot = Math.min(20, Math.floor((width - 2 * pad - 24) / 16));
  return (
    <View style={{ ...row, gap: 8 }}>
      {Object.keys(palette).map((name) => {
        const theme = colors(name, c.night);
        const on = selected === name;
        return (
          <Action
            key={name}
            id={"palette-" + name}
            label={name}
            accessibilityState={{ selected: on }}
            style={{
              ...center,
              flex: 1,
              height: compact ? 68 : 78,
              gap: 8,
              backgroundColor: theme.paper,
              borderRadius: 12,
              borderColor: on ? c.accent : c.edge,
              borderWidth: on ? 2 : 1,
            }}
            onPress={() => change({ palette: name })}
          >
            <View style={row}>
              {[theme.ink, theme.accent, theme.soft].map((color) => (
                <View
                  key={color}
                  style={{
                    width: dot,
                    height: dot,
                    borderRadius: dot / 2,
                    backgroundColor: color,
                    marginHorizontal: 1,
                  }}
                />
              ))}
            </View>
            <T
              size={compact ? 13 : 15}
              fit
              color={on ? theme.accent : theme.ink}
            >
              {name}
            </T>
          </Action>
        );
      })}
    </View>
  );
}

// The entire 120 x 44 strip works as a scrubber. Tap any bar directly,
// or slide to preview a level and commit only once on release.
function Volume({ id, name, value, set, toggle, divider }) {
  const { c, compact } = useKit();
  const [preview, show] = useState(null);
  const size = compact ? 17 : 19;
  const pan = React.useMemo(() => volumePan(show, set), [set]);
  return (
    <Option divider={divider}>
      <Action
        id={id}
        label={name}
        accessibilityRole="switch"
        accessibilityState={{ checked: !!value }}
        style={{ ...spread, flex: 1, paddingRight: 12, alignSelf: "stretch" }}
        quiet
        onPress={toggle}
      >
        <T size={size} fit style={{ flexShrink: 1 }}>
          {name}
        </T>
        <T size={size} color={c.accent}>
          {value || preview ? "on" : "off"}
        </T>
      </Action>
      <GestureDetector gesture={pan}>
        <View style={{ ...row, marginRight: -6 }} collapsable={false}>
          {[1, 2, 3, 4, 5].map((level) => (
            <Action
              key={level}
              id={(id === "sound" ? "volume-" : "music-volume-") + level}
              label={name + " volume " + level + " of 5"}
              accessibilityState={{ selected: level === value }}
              style={{ ...center, width: 24 }}
              quiet
              onPress={() => set(level)}
            >
              <View
                style={{
                  backgroundColor:
                    level <= (preview ?? value) ? c.accent : c.rule,
                  width: 12,
                  height: 4 + 4 * level,
                  borderRadius: 3,
                }}
              />
            </Action>
          ))}
        </View>
      </GestureDetector>
    </Option>
  );
}

function volumePan(show, set) {
  return Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-5, 5])
    .failOffsetY([-10, 10])
    .onUpdate(({ x }) => show(volumeAt(x)))
    .onEnd(({ x }, success) => {
      if (success) set(volumeAt(x));
    })
    .onFinalize(() => show(null));
}

function volumeAt(x) {
  return Math.min(5, Math.max(1, Math.floor(x / 24) + 1));
}

export function Settings({ data, go, change, learn, sheet }) {
  const { c, pad, compact, systemReduce } = useKit();
  const p = data.prefs;
  const size = compact ? 17 : 19;
  return (
    <View style={{ flex: 1, paddingHorizontal: pad }}>
      <Back go={go} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: 13,
          paddingBottom: 24,
          gap: compact ? 18 : 24,
        }}
      >
        <Title size={compact ? 38 : 45}>settings</Title>
        <View style={{ gap: 8 }}>
          <Palettes selected={p.palette} change={change} />
          <Option>
            <T size={size} fit style={{ flexShrink: 1 }}>
              appearance
            </T>
            <View style={{ ...row, gap: 6, marginRight: -4 }}>
              {["auto", "day", "night"].map((v) => {
                const selected = p.appearance === v;
                return (
                  <Action
                    key={v}
                    id={"light-" + v}
                    accessibilityState={{ selected }}
                    onPress={() => change({ appearance: v })}
                    style={{ ...center, minWidth: 44, paddingHorizontal: 4 }}
                  >
                    <T size={size} color={selected ? c.accent : c.muted}>
                      {v}
                    </T>
                    {selected && (
                      <View
                        style={{
                          position: "absolute",
                          bottom: 1,
                          width: 5,
                          height: 5,
                          borderRadius: 4,
                          backgroundColor: c.accent,
                        }}
                      />
                    )}
                  </Action>
                );
              })}
            </View>
          </Option>
        </View>
        <View>
          <Volume
            id="sound"
            name="effects"
            value={p.volume}
            set={(volume) => change({ volume })}
            toggle={() =>
              change(
                p.volume
                  ? { volume: 0, unmutedVolume: p.volume }
                  : { volume: p.unmutedVolume ?? 3 },
              )
            }
          />
          <Volume
            divider
            id="music"
            name="music"
            value={p.musicVolume}
            set={(musicVolume) => change({ musicVolume })}
            toggle={() =>
              change(
                p.musicVolume
                  ? { musicVolume: 0, unmutedMusicVolume: p.musicVolume }
                  : { musicVolume: p.unmutedMusicVolume ?? 2 },
              )
            }
          />
          {hasHaptics && (
            <Switch
              divider
              name="haptics"
              id="haptics"
              value={p.haptics}
              set={(haptics) => change({ haptics })}
            />
          )}
          <Switch
            divider
            name="reduce motion"
            id="reduce"
            value={p.reduce}
            set={(reduce) => change({ reduce })}
          />
          {systemReduce && (
            <T size={14} color={c.muted} style={{ marginBottom: 12 }}>
              Motion is reduced by your device settings.
            </T>
          )}
          <Switch
            divider
            name="input"
            id="classic"
            value={p.classic}
            set={(classic) => change({ classic })}
            words={["drag or tap", "classic drag"]}
          />
        </View>
        <View>
          {[
            ["how to play", "practice", learn],
            ["about", "about", () => sheet("about")],
          ].map(([label, id, press], index) => (
            <Option key={id} divider={index > 0}>
              <Action
                id={id}
                onPress={press}
                style={{ flex: 1, ...spread, alignSelf: "stretch" }}
              >
                <T size={size}>{label}</T>
                <Icon name="chevron" color={c.muted} size={16} />
              </Action>
            </Option>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function openWebsite() {
  Linking.openURL("https://mmazzarolo.com/").catch(() =>
    Alert.alert(
      "Couldn’t open the website.",
      "Visit mmazzarolo.com in your browser.",
    ),
  );
}

// Android 8 and earlier only support elevation shadows.
const sheetShadow =
  Platform.OS === "android" && Platform.Version < 28
    ? { elevation: 12 }
    : { boxShadow: "0 -4px 18px rgba(3, 7, 25, 0.21)" };

export function Sheet({ kind, data, dismiss, replace, learn }) {
  const { c, reduce, pad, height, insets, compact, reader } = useKit();
  const [progress] = useState(() => new Animated.Value(reduce ? 1 : 0));
  const [travel, setTravel] = useState(0);
  const closing = useRef(false);

  // The dialog stays mounted until the sheet is offscreen. Using its own
  // height makes a short confirmation travel less than a full rules sheet.
  useEffect(() => {
    if (closing.current) return;
    if (reduce) {
      progress.setValue(1);
      return;
    }
    if (!travel) return;
    const enter = Animated.timing(progress, {
      toValue: 1,
      duration: 310,
      easing: Easing.bezier(0.2, 0.85, 0.3, 1),
      useNativeDriver: true,
    });
    enter.start();
    return () => enter.stop();
  }, [progress, reduce, travel]);

  const leave = (after) => () => {
    if (closing.current) return;
    closing.current = true;
    if (reduce || !travel) return after();
    Animated.timing(progress, {
      toValue: 0,
      duration: 190,
      easing: Easing.bezier(0.4, 0, 0.8, 0.4),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) after();
    });
  };
  const cancel = leave(dismiss);
  const title = {
    missing: "puzzle unavailable",
    rules: "how to play",
    points: "your score",
    about: "about",
    replace: "start a new puzzle?",
  }[kind];
  const p = data.prefs;
  const body = (children) => (
    <T
      size={compact ? 17 : 19}
      style={{ lineHeight: compact ? 23 : 26, marginTop: 12 }}
      weight="Regular"
    >
      {children}
    </T>
  );
  return (
    <Modal
      transparent
      visible
      onRequestClose={cancel}
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "flex-end",
        }}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "#03071960", opacity: progress },
          ]}
        >
          <Pressable
            accessible={false}
            accessibilityElementsHidden
            onPress={cancel}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          onLayout={(e) => setTravel(e.nativeEvent.layout.height)}
          style={{
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  // Carry the shadow offscreen with the sheet.
                  outputRange: [(travel || height + insets.top) + 32, 0],
                }),
              },
            ],
            width: "100%",
            backgroundColor: c.paper,
            paddingHorizontal: pad,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            maxWidth: 650,
            maxHeight: height * 0.93,
            paddingBottom: Math.max(28, insets.bottom),
            paddingTop: 24,
            ...sheetShadow,
          }}
        >
          <View style={spread}>
            <Title size={compact ? 27 : 33} fit style={{ flexShrink: 1 }}>
              {title}
            </Title>
            <Action
              id="dismiss"
              label="Close"
              onPress={cancel}
              style={{ ...center, width: 44, marginRight: -10 }}
            >
              <Icon name="close" />
            </Action>
          </View>
          <ScrollView
            bounces={false}
            contentContainerStyle={{ paddingBottom: 6 }}
          >
            {kind === "missing" && body("Check the puzzle link and try again.")}
            {kind === "replace" && (
              <>
                {body(
                  "You have an unfinished puzzle. Starting a new one will replace it.",
                )}
                <Link
                  id="keep"
                  accent
                  style={{ marginTop: 15 }}
                  onPress={cancel}
                >
                  cancel
                </Link>
                <Link id="replace" onPress={leave(replace)}>
                  start new puzzle
                </Link>
              </>
            )}
            {kind === "rules" && (
              <>
                {body(
                  reader
                    ? "To create a line, choose a number and then a square in the same row or column. A line from a 4 must cover four squares, including the 4 itself."
                    : "To create a line, drag a number horizontally or vertically. If you start from a 4, your line must cover four squares, including the 4 itself.",
                )}
                {body(
                  "You can extend a line on both sides of its number, but lines can’t overlap. Every dot must be covered by a line, while empty squares can be left as they are.",
                )}
                {body(
                  reader
                    ? "To erase a line, choose its number twice. You can also choose undo to go back one move."
                    : p.classic
                      ? "If you change your mind, tap the number to erase its line or hold undo to go back several moves."
                      : Platform.OS === "web"
                        ? "You can also tap a number and then the square where you want the line to end. To erase it, tap the number."
                        : "You can also tap the number and then the square where you want the line to end. To erase it, tap the number twice.",
                )}
                <Link
                  id="practice"
                  accent
                  after="next"
                  style={{ marginTop: 14 }}
                  onPress={leave(learn)}
                >
                  try the lessons
                </Link>
                <T
                  weight="Semibold"
                  size={15}
                  color={c.muted}
                  style={{ textAlign: "center" }}
                >
                  Your puzzle will stay right here.
                </T>
                <View
                  style={{
                    marginTop: 16,
                    borderTopWidth: 1,
                    borderColor: c.edge,
                    paddingTop: 6,
                  }}
                >
                  <SharePuzzle id={data.draft.id} size={compact ? 17 : 19} />
                </View>
              </>
            )}
            {kind === "points" && (
              <>
                {body(
                  "You earned " +
                    String(data.previous).replace(
                      /\B(?=(\d{3})+(?!\d))/g,
                      ",",
                    ) +
                    " points in the old version of Ordinary Puzzles.",
                )}
                {body(
                  "We’ve kept your solved puzzles. Instead of adding up points, we now count how many different puzzles you’ve solved in each size.",
                )}
              </>
            )}
            {kind === "about" && (
              <>
                {body(
                  <>
                    Ordinary Puzzles is a game by{" "}
                    <Text
                      testID="author-website"
                      accessibilityRole="link"
                      onPress={openWebsite}
                      style={{
                        color: c.accent,
                        textDecorationLine: "underline",
                      }}
                    >
                      {"Matteo\u00a0Mazzarolo"}
                    </Text>
                    {
                      ", inspired by Juho Snellman’s Linjat. The typeface is Averta by Kostas Bartsokas."
                    }
                  </>,
                )}
                {body(
                  "You can play offline. Your progress is saved on this device. When you share a puzzle, your friend gets the starting board.",
                )}
                <T
                  testID="app-version"
                  size={16}
                  style={{ marginTop: 20 }}
                  color={c.muted}
                >
                  Ordinary Puzzles {expo.version}
                </T>
              </>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
