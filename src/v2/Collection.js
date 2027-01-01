import React, { useState, useRef, useMemo } from "react";
import {
  Animated,
  Easing,
  View,
  ScrollView,
  TextInput,
  FlatList,
} from "react-native";
import {
  byId,
  tiers,
  decode,
  deal,
  findPuzzles,
  sizeProgress,
} from "./catalog";
import { hasImportedScore } from "./game";
import { SharePuzzle } from "./SharePuzzle";
import { PuzzlePreview } from "./Board";
import {
  useKit,
  T,
  Title,
  Action,
  Back,
  Fit,
  Art,
  Icon,
  Link,
  spread,
  row,
  center,
} from "./ui";

export const printed = (data, id) => decode(byId[id], data.prints[id]);
const number = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export function Help({ go }) {
  return (
    <Action
      id="help"
      label="How to play"
      style={{ ...center, width: 48, minHeight: 48, marginRight: -12 }}
      onPress={go}
    >
      <Icon name="help" size={24} />
    </Action>
  );
}
function HomeLogo({ size }) {
  const { c, reduce } = useKit();
  const [pose, setPose] = useState("duck and rabbit");
  const [angle] = useState(() => new Animated.Value(0));
  const tilt = () => {
    const duck = pose !== "duck";
    const toValue = duck ? -21 : 29;
    setPose(duck ? "duck" : "rabbit");
    if (reduce) {
      angle.setValue(toValue);
    } else {
      Animated.timing(angle, {
        toValue,
        duration: 480,
        easing: Easing.bezier(0.36, 0.02, 0.22, 1.14),
        useNativeDriver: true,
      }).start();
    }
  };

  return (
    <Action
      id="home-logo"
      label="Tilt logo"
      accessibilityValue={{ text: pose }}
      accessibilityHint="Switches between a duck and a rabbit"
      onPress={tilt}
    >
      <Animated.Image
        accessible={false}
        source={require("../../assets/images/duck-rabbit.png")}
        fadeDuration={0}
        style={{
          width: size,
          height: size,
          tintColor: c.ink,
          transform: [
            {
              rotate: angle.interpolate({
                inputRange: [-21, 29],
                outputRange: ["-21deg", "29deg"],
              }),
            },
          ],
        }}
      />
    </Action>
  );
}

export function Home({ data, nav, start, learn, detail }) {
  const { c, compact, width, height, wide, pad } = useKit();
  const recent = data.recent.at(-1);
  const last = byId[recent || data.ids.at(-1)];
  const current = data.draft && byId[data.draft.id];
  const fresh =
    !data.ids.length && !data.played.length && !data.tutorialComplete;
  const main = current || fresh;
  const contentWidth = Math.min(width - 2 * pad, 590);
  const title = Math.min(contentWidth / 6.6, height * 0.08, 88);
  const modeSize = Math.min(width * 0.091, height * 0.044, wide ? 48 : 38);
  return (
    <View style={{ flex: 1, width: contentWidth, alignSelf: "center" }}>
      <View
        style={{
          flex: 2,
          justifyContent: "center",
          paddingTop: compact ? 24 : 0,
        }}
      >
        <View style={{ ...row, marginLeft: -title * 0.17, gap: title * 0.17 }}>
          <HomeLogo size={title * 2.6} />
          <Title
            size={title}
            fit={false}
            allowFontScaling={false}
            style={{
              lineHeight: title * 0.96,
              letterSpacing: -title * 0.055,
              paddingTop: title * 0.075,
            }}
          >
            Ordinary{"\n"}Puzzles
          </Title>
        </View>
        {(!fresh || current) && (
          <View style={{ position: "absolute", top: 0, right: 0 }}>
            <Help go={learn} />
          </View>
        )}
      </View>
      <View>
        {main && (
          <Action
            id={current ? "continue" : "learn"}
            onPress={() => (current ? nav("play") : learn())}
            style={{
              ...spread,
              marginBottom: Math.min(height * 0.024, 25),
              minHeight: 50,
            }}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <T size={modeSize} color={c.accent} fit>
                {current ? "continue" : "how to play"}
              </T>
              {current && (
                <T size={compact ? 15 : 17} color={c.muted} fit>
                  {current.tier} · {current.name}
                </T>
              )}
            </View>
            <Icon name="next" size={modeSize * 0.81} color={c.accent} />
          </Action>
        )}
        {tiers.map((t) => (
          <Action
            key={t}
            id={"new-" + t}
            label={"Play " + t}
            onPress={() => start(deal(data, t))}
            style={{ minHeight: Math.max(44, Math.min(64, height * 0.057)) }}
          >
            <T size={modeSize} fit>
              {t}
            </T>
          </Action>
        ))}
      </View>
      <View
        style={{ flex: 1, justifyContent: "center", alignItems: "flex-start" }}
      >
        {last && (
          <Action
            id="cover"
            label={"View " + last.name}
            onPress={() => detail(last.id)}
            style={{ ...row, gap: 6 }}
          >
            <T
              size={compact ? 12 : 14}
              color={c.muted}
              fit
              style={{ flexShrink: 1 }}
            >
              {recent ? "last solved" : "previously solved"} · {last.tier} ·{" "}
              {last.name}
            </T>
            <Icon name="chevron" size={13} color={c.muted} />
          </Action>
        )}
      </View>
      <View
        style={{
          ...spread,
          marginBottom: height * 0.009,
        }}
      >
        <Link
          icon="settings"
          id="settings"
          onPress={() => nav("settings")}
          size={compact ? 18 : 20}
        >
          settings
        </Link>
        <Link
          after="progress"
          id="progress"
          onPress={() => nav("progress")}
          size={compact ? 18 : 20}
        >
          progress
        </Link>
      </View>
    </View>
  );
}

function Tile({ id, data, detail, width, showTier = false }) {
  const { c } = useKit();
  const b = useMemo(() => printed(data, id), [data, id]);
  return (
    <Action
      id={"print-" + id}
      label={b.tier + " · " + b.name}
      onPress={() => detail(id)}
      style={{ width, paddingRight: 9, paddingBottom: 16 }}
    >
      <View style={{ height: (width - 9) * 0.69, justifyContent: "flex-end" }}>
        <Art b={b} c={c} size={(width - 9) / b.h} mini />
      </View>
      <T size={Math.min(width * 0.13, 17)} fit style={{ marginTop: 5 }}>
        {b.name}
      </T>
      {showTier && (
        <T size={13} color={c.muted}>
          {b.tier}
        </T>
      )}
    </Action>
  );
}
export function Progress({ data, go, library, detail, sheet, resume }) {
  const { c, pad, width, compact } = useKit();
  const recent = data.recent.slice(-3).reverse();
  const earlier = data.ids.filter((id) => byId[id].retired).length;
  const paused = data.paused || [];
  const [inner, setInner] = useState(width - 2 * pad);
  return (
    <View style={{ flex: 1, paddingHorizontal: pad }}>
      <Back go={go} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: 14, paddingBottom: 22 }}
        onLayout={(e) => setInner(e.nativeEvent.layout.width)}
      >
        <Title size={compact ? 39 : 45}>progress</Title>
        <View style={{ marginVertical: compact ? 16 : 28 }}>
          <T
            testID="solved-count"
            size={compact ? 72 : 90}
            color={c.accent}
            fit
            style={{ lineHeight: compact ? 80 : 98 }}
          >
            {number(data.ids.length)}
          </T>
          <T size={23} color={c.accent}>
            {data.ids.length === 1 ? "puzzle" : "puzzles"} solved
          </T>
        </View>
        {paused.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            <T size={16} color={c.muted}>
              in progress
            </T>
            {[data.draft, ...paused.slice().reverse()]
              .filter(Boolean)
              .map(({ id }) => (
                <Action
                  key={id}
                  id={"resume-" + id}
                  onPress={() => resume(id)}
                  style={spread}
                >
                  <T size={19} color={c.accent} fit style={{ flex: 1 }}>
                    {byId[id].tier} · {byId[id].name}
                  </T>
                  <Icon name="next" size={18} color={c.accent} />
                </Action>
              ))}
          </View>
        )}
        {tiers.map((t) => {
          const { count, total } = sizeProgress(data.ids, t);
          return (
            <Action
              key={t}
              id={"library-" + t}
              label={t + ", " + count + " of " + total + " solved"}
              onPress={() => library(t)}
              style={{ minHeight: compact ? 53 : 61 }}
            >
              <View style={spread}>
                <T size={compact ? 19 : 22} fit style={{ flex: 1 }}>
                  {t}
                </T>
                <View style={{ ...row, gap: 9 }}>
                  <T size={compact ? 17 : 20}>
                    {count}
                    <T size={compact ? 16 : 18} color={c.muted}>
                      {" "}
                      / {total}
                    </T>
                  </T>
                  <Icon name="chevron" size={15} color={c.muted} />
                </View>
              </View>
              <View
                style={{
                  height: 4,
                  marginTop: 8,
                  borderRadius: 2,
                  backgroundColor: c.edge,
                }}
              >
                {count > 0 && (
                  <View
                    style={{
                      height: 4,
                      width: (100 * count) / total + "%",
                      minWidth: 3,
                      borderRadius: 2,
                      backgroundColor: c.accent,
                    }}
                  />
                )}
              </View>
            </Action>
          );
        })}
        {earlier > 0 && (
          <T size={16} color={c.muted} style={{ marginTop: 12 }}>
            Your total also includes {earlier}{" "}
            {earlier === 1 ? "puzzle" : "puzzles"} from earlier versions.
          </T>
        )}
        {!!recent.length && (
          <View style={{ marginTop: 30 }}>
            <T color={c.muted} size={16}>
              recently solved
            </T>
            <View style={{ ...row, marginTop: 13 }}>
              {recent.map((id) => (
                <Tile
                  key={id}
                  width={(inner + 9) / 3}
                  {...{ id, data, detail }}
                  showTier
                />
              ))}
            </View>
          </View>
        )}
        {!data.ids.length && (
          <T
            size={18}
            weight="Semibold"
            style={{ marginTop: 24 }}
            color={c.muted}
          >
            Choose a size to start playing or find a puzzle by name.
          </T>
        )}
        {hasImportedScore(data) && (
          <Link size={17} id="score" accent onPress={() => sheet("points")}>
            where did my score go?
          </Link>
        )}
      </ScrollView>
    </View>
  );
}

export function Library({
  data,
  tier,
  detail,
  go,
  start,
  libraryLocation,
  recordPosition,
  resume,
}) {
  const { c, pad, width, wide } = useKit();
  const list = useRef(null);
  const columns = wide ? 5 : 3;
  const [query, setQuery] = useState(libraryLocation.query);
  const all = useMemo(
    () =>
      data.ids
        .filter((id) => byId[id].tier === tier)
        .sort((a, b) => byId[a].name.localeCompare(byId[b].name)),
    [tier, data.ids],
  );
  const { solved: items, matches } = findPuzzles(all, tier, query);
  const tile = (width - 2 * pad + 9) / columns;
  const [offset] = useState({ x: 0, y: libraryLocation.offset });
  return (
    <View style={{ flex: 1, paddingHorizontal: pad }}>
      <Back go={go} />
      <Title style={{ marginTop: 14 }}>{tier}</Title>
      <T color={c.muted} size={17} style={{ marginVertical: 8 }}>
        {all.length} solved
      </T>
      <TextInput
        testID="search"
        accessibilityLabel="Find a puzzle by name"
        placeholder="find a puzzle"
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="while-editing"
        placeholderTextColor={c.muted}
        keyboardAppearance={c.night ? "dark" : "light"}
        value={query}
        onChangeText={(value) => {
          recordPosition({ query: value, offset: 0 });
          setQuery(value);
          list.current?.scrollToOffset({ offset: 0, animated: false });
        }}
        style={{
          backgroundColor: c.tint,
          paddingHorizontal: 13,
          paddingVertical: 11,
          minHeight: 44,
          borderRadius: 9,
          color: c.ink,
          fontFamily: "Averta-Semibold",
          fontSize: 18,
          marginBottom: 14,
        }}
      />
      {query.trim() ? (
        <FlatList
          key="results"
          data={[...items, ...matches]}
          keyExtractor={(id) => id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentOffset={offset}
          onScroll={(e) =>
            recordPosition({
              query,
              offset: Math.max(0, e.nativeEvent.contentOffset.y),
            })
          }
          ListEmptyComponent={<T size={18}>No puzzles match that name.</T>}
          renderItem={({ item: id }) => {
            const solved = all.includes(id);
            const started =
              data.draft?.id === id || data.paused?.some((d) => d.id === id);
            return (
              <Action
                id={(solved ? "print-" : "play-") + id}
                style={{
                  ...spread,
                  minHeight: 55,
                  borderBottomWidth: 1,
                  borderColor: c.edge,
                }}
                onPress={() => (solved ? detail(id) : resume(id))}
              >
                <T fit style={{ flex: 1, paddingRight: 10 }}>
                  {byId[id].name}
                </T>
                <T size={16} color={solved ? c.muted : c.accent}>
                  {solved ? "solved" : started ? "continue" : "play"}
                </T>
                <View style={{ marginLeft: 8 }}>
                  <Icon
                    name={solved ? "chevron" : "next"}
                    size={16}
                    color={solved ? c.muted : c.accent}
                  />
                </View>
              </Action>
            );
          }}
        />
      ) : all.length > 0 ? (
        <FlatList
          key={columns}
          ref={list}
          data={items}
          keyExtractor={(id) => id}
          style={{ marginRight: -9, flex: 1 }}
          numColumns={columns}
          contentOffset={offset}
          onScroll={(e) => {
            recordPosition({
              query,
              offset: Math.max(0, e.nativeEvent.contentOffset.y),
            });
          }}
          scrollEventThrottle={64}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          initialNumToRender={5}
          windowSize={5}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <Tile id={item} width={tile} {...{ data, detail }} />
          )}
        />
      ) : (
        <View style={{ flex: 1, justifyContent: "center", gap: 18 }}>
          <T weight="Semibold" color={c.muted}>
            No {tier} puzzles solved yet.
          </T>
          <Link accent after="next" onPress={() => start(deal(data, tier))}>
            play {tier}
          </Link>
        </View>
      )}
    </View>
  );
}
export function SolveStats({ event, last = false }) {
  const { c } = useKit();
  const seconds = Math.floor(event?.ms / 1000);
  if (
    !Number.isFinite(seconds) ||
    seconds < 0 ||
    !Number.isInteger(event.moves)
  )
    return null;
  return (
    <T size={16} color={c.muted} fit>
      {last ? "last solve · " : ""}
      {seconds >= 60 ? Math.floor(seconds / 60) + "m " : ""}
      {seconds % 60}s · {event.moves} {event.moves === 1 ? "move" : "moves"}
    </T>
  );
}
export function Detail({ data, id, go, start }) {
  const { c, pad, compact } = useKit();
  const [solution, showSolution] = useState(false);
  const b = useMemo(() => printed(data, id), [id, data]);
  const event = data.solves.findLast((e) => e.id === id);
  const archived = b.retired && !data.prints[id];

  return (
    <View style={{ flex: 1, paddingHorizontal: pad }}>
      <View style={spread}>
        <Back go={go} />
        <SharePuzzle id={id} />
      </View>
      <T style={{ marginTop: compact ? 4 : 20 }} color={c.muted} size={18}>
        {b.tier}
      </T>
      <Title size={compact ? 32 : 39}>{b.name}</Title>
      <Fit style={{ marginVertical: 16 }}>
        {(w, h) => {
          const s =
            Math.floor(Math.min((w - 2) / b.w, (h - 2) / b.h, 74) * 2) / 2;
          return solution ? (
            <Art b={b} c={c} size={s} vertical numbers />
          ) : (
            <PuzzlePreview b={b} c={c} s={s} />
          );
        }}
      </Fit>
      {archived && solution && (
        <T size={16} color={c.muted}>
          One possible solution to this earlier puzzle.
        </T>
      )}
      <SolveStats event={event} last />
      <View style={{ ...spread, marginTop: 14 }}>
        <Link
          id="toggle"
          size={compact ? 16 : 18}
          onPress={() => showSolution(!solution)}
        >
          {solution ? "show puzzle" : "show solution"}
        </Link>
        <Link
          id="replay"
          size={compact ? 16 : 18}
          after="next"
          accent
          onPress={() => start(id)}
        >
          {id === data.draft?.id || data.paused?.some((d) => d.id === id)
            ? "continue"
            : "play again"}
        </Link>
      </View>
    </View>
  );
}
