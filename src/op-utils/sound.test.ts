import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { initializeAudio, playSound } from "./sound";

jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

test("the first volume preview shares the startup player and uses the selected level", async () => {
  const player = {
    volume: 0,
    seekTo: jest.fn().mockResolvedValue(undefined),
    play: jest.fn(),
  };
  jest
    .mocked(createAudioPlayer)
    .mockReturnValue(player as unknown as ReturnType<typeof createAudioPlayer>);
  // A direct tap on a level can start playback before the settings effect runs.
  await Promise.all([playSound("buttonPress", 0.14), initializeAudio()]);
  expect(setAudioModeAsync).toHaveBeenCalledTimes(1);
  expect(createAudioPlayer).toHaveBeenCalledTimes(1);
  expect(player.volume).toBeCloseTo(0.14);
  expect(player.play).toHaveBeenCalledTimes(1);

  await playSound("buttonPress", 0.7);
  expect(createAudioPlayer).toHaveBeenCalledTimes(1);
  expect(player.volume).toBeCloseTo(0.7);
  expect(player.seekTo).toHaveBeenLastCalledWith(0);
  expect(player.play).toHaveBeenCalledTimes(2);
});
