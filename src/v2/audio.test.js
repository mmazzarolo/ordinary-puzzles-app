import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { createGameAudio, moveCue } from "./audio";
import { migrate, restored } from "./game";

jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(() => ({
    volume: 0,
    loop: false,
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
    seekTo: jest.fn().mockResolvedValue(undefined),
  })),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

const players = () => createAudioPlayer.mock.results.map((item) => item.value);
const on = { volume: 3, musicVolume: 2 };
const muted = { volume: 0, musicVolume: 0 };

beforeEach(() => jest.clearAllMocks());

test("fresh installs start with music at two and Maple effects at three", () => {
  expect(migrate(null, null, null, null).prefs).toMatchObject(on);
});

test("upgrades start music at two without changing effects or classic controls", () => {
  expect(migrate(null, { small: [] }).prefs).toMatchObject({
    musicVolume: 2,
    classic: true,
  });
  const blank = migrate();
  for (const volume of [0, 1, 5]) {
    const prefs = { ...blank.prefs, volume, unmutedVolume: 4 };
    delete prefs.musicVolume;
    expect(restored({ ...blank, prefs }).prefs).toEqual({
      ...prefs,
      musicVolume: 2,
    });
    expect(
      restored({ ...blank, prefs: { ...prefs, musicVolume: 0 } }).prefs,
    ).toEqual({ ...prefs, musicVolume: 2 });
  }
});

test("a deliberate music mute survives repeated restores and keeps the chosen level", () => {
  const blank = migrate();
  for (const level of [1, 2, 3, 4, 5]) {
    for (const musicVolume of [0, level]) {
      const prefs = {
        ...blank.prefs,
        volume: 0,
        musicVolume,
        unmutedMusicVolume: level,
      };
      expect(restored(restored({ ...blank, prefs })).prefs).toEqual(prefs);
    }
  }
});

test("invalid saved volumes cannot masquerade as an explicit mute", () => {
  const blank = migrate();
  for (const musicVolume of [0, -1, 30, 1.5, null, "4"]) {
    const prefs = {
      ...blank.prefs,
      volume: -1,
      musicVolume,
      unmutedMusicVolume: 6,
    };
    const next = restored({ ...blank, prefs }).prefs;
    expect(next).toMatchObject({ volume: 0, musicVolume: 2 });
    expect(next.unmutedMusicVolume).toBeUndefined();
  }
});

test("a solve replaces the line cue, and matching length reveals no solution", () => {
  const b = { raw: "3.  " };
  const cue = (path, won = false) => moveCue(b, { o: 0, path }, won);
  expect(cue([0])).toBe("undo");
  expect(cue([0, 1])).toBe("place");
  expect(cue([0, 1, 2])).toBe("line");
  expect(cue([0, 1, 2, 3])).toBe("place");
  expect(cue([0, 1, 2], true)).toBe("solve");
});

test("a muted game leaves the audio session alone, effects preload without music", async () => {
  const audio = createGameAudio();
  await audio.sync(muted, true);
  await audio.play("tap");
  expect(setAudioModeAsync).not.toHaveBeenCalled();
  await audio.sync({ volume: 3, musicVolume: 0 }, true);
  expect(setAudioModeAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      playsInSilentMode: false,
      interruptionMode: "mixWithOthers",
      shouldPlayInBackground: false,
    }),
  );
  expect(players()).toHaveLength(5);
  for (const cue of ["tap", "place", "line", "undo", "solve"])
    await audio.play(cue);
  for (const player of players()) {
    expect(player.play).toHaveBeenCalledTimes(1);
    expect(player.volume).toBeCloseTo(0.58);
    expect(player.loop).toBe(false);
  }
  audio.release();
  for (const player of players())
    expect(player.remove).toHaveBeenCalledTimes(1);
});

test("one music player retains its position through music and effects changes", async () => {
  const audio = createGameAudio();
  await audio.sync({ volume: 0, musicVolume: 2 }, true);
  const [music] = players();
  expect(music.addListener).toHaveBeenCalledWith(
    "playbackStatusUpdate",
    expect.any(Function),
  );
  expect(music.volume).toBeCloseTo(0.21);
  await audio.sync(on, true);
  await audio.sync({ volume: 0, musicVolume: 4 }, true);
  expect(music.volume).toBeCloseTo(0.57);
  expect(music.play).toHaveBeenCalledTimes(1);
  expect(music.pause).not.toHaveBeenCalled();
  await audio.sync({ volume: 3, musicVolume: 0 }, true);
  expect(music.pause).toHaveBeenCalledTimes(1);
  await audio.sync(on, true);
  await audio.sync(on, false);
  await audio.play("solve");
  expect(music.pause).toHaveBeenCalledTimes(2);
  for (const player of players().slice(1))
    expect(player.play).not.toHaveBeenCalled();
  await audio.sync(on, true);
  expect(music.play).toHaveBeenCalledTimes(3);
  expect(music.seekTo).not.toHaveBeenCalled();
  expect(players()).toHaveLength(6);
  audio.release();
  expect(music.remove).toHaveBeenCalledTimes(1);
});

test.each([
  ["muted", { ...on, musicVolume: 0 }, true],
  ["in the background", on, false],
])("native auto-resume stays silent while %s", async (_, prefs, active) => {
  const audio = createGameAudio();
  await audio.sync(on, true);
  const [music] = players();
  const status = music.addListener.mock.calls[0][1];
  const levelsAtPause = [];
  music.pause.mockImplementation(() => levelsAtPause.push(music.volume));
  // An unplug or interruption can cause Expo to remember the player for
  // a later native resume, independently of our own pause.
  status({ playing: false });
  await audio.sync(prefs, active);
  expect(levelsAtPause).toEqual([0]);
  status({ playing: true });
  expect(levelsAtPause).toEqual([0, 0]);
  expect(music.play).toHaveBeenCalledTimes(1);
  expect(music.volume).toBe(0);

  await audio.sync(on, true);
  status({ playing: true });
  expect(music.volume).toBeCloseTo(0.21);
  expect(music.play).toHaveBeenCalledTimes(2);
  expect(music.pause).toHaveBeenCalledTimes(2);
  expect(music.seekTo).not.toHaveBeenCalled();
  expect(music.remove).not.toHaveBeenCalled();
  audio.release();
});

test("backgrounding during startup cannot start a late effect or music", async () => {
  let finish;
  setAudioModeAsync.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const audio = createGameAudio();
  const waiting = [audio.sync(on, true), audio.play("tap")];
  await audio.sync(on, false);
  finish();
  await Promise.all(waiting);
  expect(players()).toHaveLength(0);
});

test("mute cancels a pending rewind even when the user immediately unmutes", async () => {
  const audio = createGameAudio();
  await audio.sync(on, true);
  await audio.play("tap");
  const tap = players().find(
    (p) => !p.addListener.mock.calls.length && p.play.mock.calls.length,
  );
  let finish;
  tap.seekTo.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const pending = audio.play("tap");
  await audio.sync(muted, true);
  await audio.sync(on, true);
  finish();
  await pending;
  expect(tap.play).toHaveBeenCalledTimes(1);
});

describe("music follows fresh puzzles", () => {
  const musicOnly = { volume: 0, musicVolume: 2 };
  const tracks = () => players().filter((p) => p.addListener.mock.calls.length);
  const finish = async (p) => {
    p.addListener.mock.calls[0][1]({ didJustFinish: true });
    await Promise.resolve();
  };
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("short puzzles keep Daybook until it actually finishes, then one new puzzle fades into a different track", async () => {
    const heard = [];
    const audio = createGameAudio({ onTrack: (name) => heard.push(name) });
    await audio.sync(on, true);
    const [daybook] = tracks();
    expect(heard).toEqual(["Daybook"]);
    jest.advanceTimersByTime(180000);
    audio.newPuzzle();
    audio.newPuzzle();
    daybook.addListener.mock.calls[0][1]({
      playing: true,
      didJustFinish: false,
    });
    expect(daybook.play).toHaveBeenCalledTimes(1);
    expect(daybook.volume).toBeCloseTo(0.21);
    await finish(daybook);
    expect(daybook.seekTo).toHaveBeenCalledWith(0, 0, 0);
    expect(daybook.play).toHaveBeenCalledTimes(2);
    await audio.play("solve");
    await audio.sync(on, true);
    expect(heard).toHaveLength(1);
    audio.newPuzzle();
    jest.advanceTimersByTime(600);
    expect(daybook.volume).toBeCloseTo(0.105);
    audio.newPuzzle();
    jest.advanceTimersByTime(600);
    expect(daybook.remove).toHaveBeenCalledTimes(1);
    expect(
      daybook.addListener.mock.results[0].value.remove,
    ).toHaveBeenCalledTimes(1);
    const second = tracks()[1];
    expect(second.volume).toBe(0);
    expect(second.play).toHaveBeenCalledTimes(1);
    expect(heard[1]).not.toBe("Daybook");
    await finish(daybook);
    jest.advanceTimersByTime(1500);
    expect(second.volume).toBeCloseTo(0.21);
    await finish(second);
    audio.newPuzzle();
    jest.advanceTimersByTime(2700);
    expect(new Set(heard).size).toBe(3);
    audio.release();
    expect(jest.getTimerCount()).toBe(0);
  });

  test("rest six active seconds after two plays and each later repeat, with Maple still live", async () => {
    const audio = createGameAudio();
    await audio.sync(on, true);
    const [p] = tracks();
    await finish(p);
    await finish(p);
    expect(p.volume).toBe(0);
    jest.advanceTimersByTime(2000);
    await audio.play("tap");
    expect(players().some((x) => x !== p && x.play.mock.calls.length)).toBe(
      true,
    );
    await audio.sync(on, false);
    jest.advanceTimersByTime(100000);
    await audio.sync(on, true);
    p.addListener.mock.calls[0][1]({ playing: true });
    expect(p.volume).toBe(0);
    jest.advanceTimersByTime(3999);
    expect(p.play).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(1);
    await Promise.resolve();
    expect(p.play).toHaveBeenCalledTimes(3);
    expect(p.volume).toBe(0);
    jest.advanceTimersByTime(1500);
    expect(p.volume).toBeCloseTo(0.21);
    await finish(p);
    jest.advanceTimersByTime(5999);
    expect(p.play).toHaveBeenCalledTimes(3);
    audio.newPuzzle();
    expect(tracks()).toHaveLength(2);
    jest.advanceTimersByTime(2000);
    expect(p.play).toHaveBeenCalledTimes(3);
    expect(tracks()[1].volume).toBeCloseTo(0.21);
    audio.release();
  });

  test("a relaunch excludes the saved last track and never starts music when muted", async () => {
    for (const lastTrack of [
      "Daybook",
      "Stillwater",
      "Hopscotch",
      "Linen",
      "Sundial",
    ]) {
      const onTrack = jest.fn();
      const audio = createGameAudio({ lastTrack, onTrack });
      await audio.sync(muted, true);
      expect(onTrack).not.toHaveBeenCalled();
      await audio.sync(musicOnly, true);
      expect(onTrack).toHaveBeenCalledTimes(1);
      expect(onTrack).not.toHaveBeenCalledWith(lastTrack);
      audio.release();
    }
  });

  test("the opening set covers all five pieces, then shuffles without adjacent repeats", async () => {
    const heard = [];
    const audio = createGameAudio({ onTrack: (name) => heard.push(name) });
    await audio.sync(musicOnly, true);
    for (let i = 1; i < 15; i++) {
      const current = tracks().at(-1);
      await finish(current);
      audio.newPuzzle();
      jest.advanceTimersByTime(2700);
      expect(heard).toHaveLength(i + 1);
      expect(heard[i]).not.toBe(heard[i - 1]);
      expect(current.remove).toHaveBeenCalledTimes(1);
    }
    const all = new Set([
      "Daybook",
      "Stillwater",
      "Hopscotch",
      "Linen",
      "Sundial",
    ]);
    for (const i of [0, 4, 8]) {
      expect(new Set(heard.slice(i, i + 5))).toEqual(all);
    }
    audio.release();
  });

  test("muting freezes a fade and release cancels pending switches", async () => {
    const audio = createGameAudio();
    await audio.sync(musicOnly, true);
    const [p] = tracks();
    await finish(p);
    audio.newPuzzle();
    jest.advanceTimersByTime(400);
    await audio.sync(muted, true);
    expect(p.volume).toBe(0);
    p.addListener.mock.calls[0][1]({ playing: true });
    expect(p.volume).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
    jest.advanceTimersByTime(20000);
    expect(tracks()).toHaveLength(1);
    await audio.sync({ ...musicOnly, musicVolume: 4 }, true);
    expect(p.volume).toBeCloseTo(0.38);
    jest.advanceTimersByTime(799);
    expect(tracks()).toHaveLength(1);
    jest.advanceTimersByTime(1);
    expect(tracks()).toHaveLength(2);
    const second = tracks()[1];
    jest.advanceTimersByTime(600);
    expect(second.volume).toBeCloseTo(0.57 * 0.4);
    await audio.sync(on, false);
    second.addListener.mock.calls[0][1]({ playing: true });
    jest.advanceTimersByTime(5000);
    expect(second.volume).toBe(0);
    await audio.sync(on, true);
    expect(second.volume).toBeCloseTo(0.21 * 0.4);
    expect(second.seekTo).not.toHaveBeenCalled();
    jest.advanceTimersByTime(900);
    expect(second.volume).toBeCloseTo(0.21);
    audio.release();
    jest.advanceTimersByTime(30000);
    expect(jest.getTimerCount()).toBe(0);
  });

  test("switching puzzles during a seek cannot resurrect the old track", async () => {
    const audio = createGameAudio();
    await audio.sync(musicOnly, true);
    const [p] = tracks();
    let done;
    p.seekTo.mockReturnValueOnce(
      new Promise((resolve) => {
        done = resolve;
      }),
    );
    await finish(p);
    audio.newPuzzle();
    done();
    await Promise.resolve();
    expect(p.play).toHaveBeenCalledTimes(1);
    expect(tracks()[1].play).toHaveBeenCalledTimes(1);
    audio.release();
  });
});
