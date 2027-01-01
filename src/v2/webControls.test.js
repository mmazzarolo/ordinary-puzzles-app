import React, { act } from "react";
import { create } from "react-test-renderer";
import PulseView from "./PulseView.web";

jest.mock("react-native-reanimated", () => ({ useAnimatedReaction() {} }));
jest.mock("expo-asset", () => ({ Asset: { fromModule: (uri) => ({ uri }) } }));

const originalWindow = window;
const originalMatchMedia = global.matchMedia;
beforeEach(() => {
  global.window = new EventTarget();
  global.matchMedia = () => ({ matches: false });
});
afterEach(() => {
  global.window = originalWindow;
  global.matchMedia = originalMatchMedia;
  jest.restoreAllMocks();
});

test("Escape cancels the gesture without resetting the focused cell, and text input never triggers Undo", () => {
  const onBoardKey = jest.fn();
  const cancel = jest.fn();
  const web = {
    cancel,
    cursor: 1,
    board: { w: 2, h: 1, raw: "2 " },
    describe: String,
  };
  const listeners = jest.spyOn(window, "addEventListener");
  let view;
  act(() => {
    view = create(<PulseView keyInput onBoardKey={onBoardKey} web={web} />);
  });
  const keydown = listeners.mock.calls.find(([key]) => key === "keydown")[1];
  const preventDefault = jest.fn();
  keydown({ key: "z", target: { closest: () => true }, preventDefault });
  keydown({ key: "z", target: { isContentEditable: true }, preventDefault });
  expect(preventDefault).not.toHaveBeenCalled();
  const target = { dataset: { cell: "1" } };
  keydown({ key: "Escape", target, preventDefault });
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(onBoardKey).not.toHaveBeenCalled();
  keydown({ key: "z", target, preventDefault });
  expect(onBoardKey).toHaveBeenCalledWith({
    nativeEvent: { key: "z", cell: 1 },
  });
  act(() => view.unmount());
});

function openAudio() {
  const start = jest.fn();
  window.AudioContext = class {
    state = "running";
    createGain() {
      return { connect() {}, disconnect() {} };
    }
    createBufferSource() {
      return { start, connect() {}, disconnect() {}, stop() {} };
    }
    async decodeAudioData() {
      return { duration: 180 };
    }
  };
  const fetch = jest.spyOn(global, "fetch").mockRejectedValue(Error("Offline"));
  let player;
  jest.isolateModules(() => {
    player = require("./player.web");
  });
  window.dispatchEvent(new Event("pointerdown"));
  return { ...player, fetch, start };
}

test("unsupported browsers finish audio setup without waiting for a gesture", async () => {
  let audio;
  jest.isolateModules(() => {
    audio = require("./player.web");
  });
  await expect(audio.setAudioModeAsync()).resolves.toBe(false);
});

test("music uncached at first launch resumes on reconnect without replaying old effects", async () => {
  const { createAudioPlayer, fetch, start } = openAudio();
  const track = createAudioPlayer("daybook.mp3");
  const effect = createAudioPlayer("tap.wav");
  await Promise.all([track.play(), effect.play()]);
  expect(start).not.toHaveBeenCalled();
  fetch.mockResolvedValue({ ok: true, arrayBuffer() {} });
  window.dispatchEvent(new Event("online"));
  await new Promise(setImmediate);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "tap.wav",
    "daybook.mp3",
    "daybook.mp3",
  ]);
  expect(start).toHaveBeenCalledTimes(1);
  track.remove();
  effect.remove();
});

test.each(["pause", "remove"])(
  "%s cancels both pending and future reconnect playback",
  async (stop) => {
    const { createAudioPlayer, fetch } = openAudio();
    const first = createAudioPlayer("first.mp3");
    const second = createAudioPlayer("second.mp3");
    await first.play();
    first[stop]();
    const pending = second.play();
    second[stop]();
    await pending;
    window.dispatchEvent(new Event("online"));
    expect(fetch).toHaveBeenCalledTimes(2);
  },
);
