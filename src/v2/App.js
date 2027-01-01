import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import {
  View,
  AppState,
  Linking,
  Alert,
  Platform,
  BackHandler,
  AccessibilityInfo,
  StatusBar,
  useColorScheme,
  useWindowDimensions,
  Text,
  Pressable,
} from "react-native";
import { useFonts } from "expo-font";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import * as SplashScreen from "expo-splash-screen";
import * as Haptics from "expo-haptics";
import { NavigationBar } from "expo-navigation-bar";
import fontsForPlatform from "./fonts";
import { useBrowser } from "./browser";
import KeepAwake from "../op-native/react-native-keep-awake";
import { createGameAudio, moveCue } from "./audio";
import { Kit, colors, center } from "./ui";
import { load as loadJournal } from "./storage";
import { openPuzzle, edit, rewind, finish, touch } from "./game";
import { linkedPuzzle } from "./sharing";
import { solved } from "./rules";

import { Settings, Sheet } from "./Settings";
import { Play, Practice } from "./Play";
import { Home, Progress, Library, Detail } from "./Collection";

SplashScreen.preventAutoHideAsync().catch(() => {});

function Session({ journal }) {
  const size = useWindowDimensions(),
    insets = useSafeAreaInsets();
  const systemNight = useColorScheme() === "dark";
  const [systemReduce, motion] = useState(false),
    [reader, voice] = useState(false);
  const [data, render] = useState(journal.data),
    current = useRef(data);
  const [route, nav] = useState(journal.linked ? "play" : "home"),
    [modal, sheet] = useState(journal.missing ? "missing" : null),
    [target, setTarget] = useState(null);
  const [outcome, setOutcome] = useState(null),
    [problem, report] = useState(false);
  const [lesson, setLesson] = useState(0),
    [helpFrom, from] = useState("home");
  const [tier, setTier] = useState("small"),
    [page, setPage] = useState(null);
  const [active, foreground] = useState(AppState.currentState !== "background");
  const position = useRef({ offset: 0, query: "" });
  const [libraryLocation, remember] = useState({ offset: 0, query: "" });
  const recordPosition = useCallback((value) => {
    position.current = value;
  }, []);
  const clock = useRef(0);
  const save = useCallback(
    (next) => {
      current.current = next;
      render(next);
      journal.save(next, report);
    },
    [journal],
  );
  const timed = useCallback(() => {
    const d = current.current.draft;
    if (!clock.current || !d) return d;
    const now = performance.now(),
      delta = Math.max(0, Math.round(now - clock.current));
    clock.current = now;
    return { ...d, ms: d.ms + delta };
  }, []);
  const pause = useCallback(() => {
    if (clock.current && current.current.draft)
      save({ ...current.current, draft: timed() });
    clock.current = 0;
  }, [timed, save]);
  useEffect(() => {
    if (
      route === "play" &&
      active &&
      !modal &&
      !outcome &&
      current.current.draft
    )
      clock.current = performance.now();
    return pause;
  }, [route, active, modal, outcome, pause, data.draft?.id]);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(motion);
    // RN Web returns true unconditionally. The web board always exposes
    // accessible cells alongside pointer gestures.
    if (Platform.OS !== "web")
      AccessibilityInfo.isScreenReaderEnabled().then(voice);
    if (journal.linked) save(current.current);
    const subs = [
      AccessibilityInfo.addEventListener("reduceMotionChanged", motion),
      AccessibilityInfo.addEventListener("screenReaderChanged", voice),
      AppState.addEventListener("change", (state) => {
        if (state !== "active") pause();
        foreground(state === "active");
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [pause, journal, save]);
  const [lastTrack, rememberTrack] = useState(journal.data.lastTrack);
  const [audio] = useState(() =>
    createGameAudio({ lastTrack, onTrack: rememberTrack }),
  );
  useEffect(() => {
    if (lastTrack !== current.current.lastTrack)
      save({ ...current.current, lastTrack });
  }, [lastTrack, save]);
  useEffect(() => audio.release, [audio]);
  useEffect(() => {
    audio.sync(current.current.prefs, active);
  }, [active, audio]);
  const click = useCallback(
    (haptic = true, cue = "tap") => {
      const p = current.current.prefs;
      if (p.volume) audio.play(cue);
      if (p.haptics && haptic && Platform.OS !== "web") {
        const feedback =
          Platform.OS === "android"
            ? Haptics.performAndroidHapticsAsync(
                Haptics.AndroidHaptics.Clock_Tick,
              )
            : Haptics.selectionAsync();
        feedback.catch(() => {});
      }
    },
    [audio],
  );
  const change = (part) => {
    const prev = current.current;
    const prefs = { ...prev.prefs, ...part };
    save({ ...prev, prefs });
    audio.sync(prefs, active);
    if (part.volume) click(false, "line");
    if (part.haptics) click();
  };
  const dispatch = useCallback(
    (b, move) => {
      const state = current.current;
      if (state.draft?.id !== b.id) return false;
      const d = state.draft;
      const edited = move ? edit(b, d, move) : rewind(d);
      if (edited === d) return false;
      const next = { ...edited, ms: timed().ms };
      const updated = {
        ...state,
        draft: next,
        played:
          state.played.at(-1) === d.id
            ? state.played
            : touch(state.played, d.id),
      };
      const won = solved(b, next.paths);
      if (move) click(false, moveCue(b, move, won));
      if (won) {
        clock.current = 0;
        save(finish(updated, b, next));
        setOutcome(next);
      } else save(updated);
      return true;
    },
    [save, timed, click],
  );
  const resume = useCallback(
    (id) => {
      // Close out the old board's clock before changing the active draft.
      if (current.current.draft?.id !== id) {
        pause();
        const state = current.current;
        const next = openPuzzle(state, id);
        save(next);
        if (next !== state && !state.paused?.includes(next.draft))
          audio.newPuzzle();
      }
      setOutcome(null);
      sheet(null);
      nav("play");
    },
    [pause, save, audio],
  );

  useEffect(() => {
    let live = true,
      received = false;
    function open(url) {
      const id = linkedPuzzle(url);
      if (id === null) return;
      received = true;
      if (id) resume(id);
      else
        Alert.alert(
          "Puzzle unavailable",
          "Check the link or update Ordinary Puzzles and try again.",
        );
    }
    const sub = Linking.addEventListener("url", ({ url }) => open(url));
    Linking.getInitialURL()
      .then((url) => {
        if (live && !received) open(url);
      })
      .catch(() => {});
    return () => {
      live = false;
      sub.remove();
    };
  }, [resume]);

  const start = (id, confirmed = false) => {
    const state = current.current;
    if (state.paused?.some((d) => d.id === id)) return resume(id);
    if (state.draft?.id !== id) {
      if (
        !confirmed &&
        state.draft &&
        Object.values(state.draft.paths).some((p) => p.length > 1)
      ) {
        setTarget(id);
        sheet("replace");
        return;
      }
      const next = openPuzzle(state, id, false);
      save(next);
      if (next !== state) audio.newPuzzle();
    }
    setOutcome(null);
    sheet(null);
    nav("play");
  };
  const complete = useCallback(
    (n, finished) => {
      const state = current.current;
      if (n > state.lessons)
        save({
          ...state,
          lessons: n,
          tutorialComplete: state.tutorialComplete || finished,
        });
    },
    [save],
  );
  const detail = (id) => {
    if (route === "library") remember(position.current);
    setPage({ id, source: route });
    nav("detail");
  };
  const learn = () => {
    from(route);
    sheet(null);
    setLesson(0);
    nav("learn");
  };
  const library = (t) => {
    setTier(t);
    position.current = { offset: 0, query: "" };
    remember(position.current);
    nav("library");
  };
  const go = () => {
    setOutcome(null);
    nav("home");
  };
  // Native Modal owns Back while a sheet is visible. The Android IME
  // consumes its own Back before this listener gets a second press.
  useEffect(() => {
    if (Platform.OS !== "android" || route === "home" || modal) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (route === "detail") nav(page.source);
      else if (route === "library") nav("progress");
      else if (route === "learn") {
        if (lesson > 0) setLesson(lesson - 1);
        else nav(helpFrom);
      } else {
        setOutcome(null);
        nav("home");
      }
      return true;
    });
    return () => sub.remove();
  }, [route, modal, page, helpFrom, lesson]);

  const p = data.prefs;
  const night =
    p.appearance === "auto" ? systemNight : p.appearance === "night";
  const c = useMemo(() => colors(p.palette, night), [p.palette, night]);
  useBrowser({
    route,
    modal,
    c,
    p,
    back: () => {
      if (modal) sheet(null);
      else if (route === "detail") nav(page.source);
      else if (route === "library") nav("progress");
      else if (route === "learn") nav(helpFrom);
      else go();
    },
  });
  const height = size.height - insets.top - Math.max(insets.bottom, 12);
  const width = Math.min(
    size.width - insets.left - insets.right,
    route === "settings" || route === "progress" ? 590 : 1024,
  );
  const landscape =
    Platform.OS === "web" && width >= 560 && width > height * 1.1;
  const wide = Platform.OS === "web" ? landscape : width >= 735,
    compact = width < 375 || height < 690;
  const pad = Math.min(Math.round(width * 0.072), wide ? 55 : 36);
  const kit = {
    c,
    width,
    height,
    pad,
    insets,
    wide,
    landscape,
    compact,
    reader,
    click,
    systemReduce,
    reduce: p.reduce || systemReduce,
  };
  return (
    <Kit.Provider value={kit}>
      {active &&
        (route === "play" || route === "learn" || route === "detail") && (
          <KeepAwake />
        )}
      {Platform.OS === "android" && (
        <NavigationBar hidden={false} style={night ? "light" : "dark"} />
      )}
      <StatusBar
        barStyle={night ? "light-content" : "dark-content"}
        backgroundColor={c.paper}
      />
      <View
        style={{
          flex: 1,
          paddingTop: Math.max(
            insets.top,
            Platform.OS === "web" && !landscape
              ? Math.min(20, height * 0.025)
              : 0,
          ),
          paddingBottom: Math.max(insets.bottom, 12),
          backgroundColor: c.paper,
          alignItems: "center",
        }}
        onLayout={() => SplashScreen.hideAsync().catch(() => {})}
      >
        <View style={{ width, flex: 1 }}>
          {(problem || journal.temporary) && (
            <Pressable
              accessibilityRole="alert"
              onPress={() =>
                journal.changed?.()
                  ? location.reload()
                  : journal.save(current.current, report)
              }
              style={{ padding: 11, backgroundColor: c.warn }}
            >
              <Text style={{ color: c.paper, textAlign: "center" }}>
                {journal.temporary
                  ? "Storage is off. Progress lasts until you leave."
                  : journal.changed?.()
                    ? "This game changed in another tab. Tap to reload."
                    : "Couldn’t save. Tap to retry before leaving."}
              </Text>
            </Pressable>
          )}
          {route === "home" && <Home {...{ data, nav, start, learn }} />}
          {route === "settings" && (
            <Settings {...{ data, go, change, learn, sheet }} />
          )}
          {route === "progress" && (
            <Progress {...{ data, go, library, detail, sheet, resume }} />
          )}
          {route === "library" && (
            <Library
              {...{
                data,
                tier,
                detail,
                start,
                libraryLocation,
                recordPosition,
                resume,
              }}
              go={() => nav("progress")}
            />
          )}
          {route === "detail" && (
            <Detail
              data={data}
              id={page.id}
              go={() => nav(page.source)}
              start={start}
            />
          )}
          {route === "play" && (
            <Play
              key={(outcome || data.draft).id}
              {...{ data, outcome, dispatch, start, go }}
              help={() => sheet("rules")}
              blocked={!active || !!modal}
            />
          )}
          {route === "learn" && (
            <Practice
              key={lesson}
              index={lesson}
              next={() => setLesson(lesson + 1)}
              back={() => setLesson(lesson - 1)}
              close={() => nav(helpFrom)}
              complete={complete}
              classic={p.classic}
              haptics={p.haptics}
            />
          )}
          {modal && (
            <Sheet
              kind={modal}
              {...{ data, learn }}
              dismiss={() => sheet(null)}
              replace={() => start(target, true)}
            />
          )}
        </View>
      </View>
    </Kit.Provider>
  );
}
export default function App() {
  const [fonts, error] = useFonts(fontsForPlatform);
  const [journal, setJournal] = useState(null),
    [failed, fail] = useState(false);
  const load = () => {
    loadJournal()
      .then(setJournal)
      .catch(() => fail(true));
  };
  useEffect(() => {
    load();
  }, []);
  if (failed)
    return (
      <View
        onLayout={() => SplashScreen.hideAsync()}
        style={{ flex: 1, ...center, padding: 34, backgroundColor: "#fbfaf5" }}
      >
        <Text style={{ fontWeight: "bold", fontSize: 26, color: "#171e30" }}>
          Couldn’t open your puzzles.
        </Text>
        <Text style={{ marginVertical: 26, color: "#171e30", fontSize: 18 }}>
          Your saves are untouched. Try again, or check for a newer version of
          the game.
        </Text>
        <Pressable
          onPress={() => {
            fail(false);
            load();
          }}
          accessibilityRole="button"
        >
          <Text style={{ fontSize: 22, color: "#2848dc" }}>try again</Text>
        </Pressable>
      </View>
    );
  if (!journal || (!fonts && !error)) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <Session journal={journal} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
