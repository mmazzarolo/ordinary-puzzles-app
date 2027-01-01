import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { createMusic } from "./music";

const effects = {
  tap: require("../../assets/audio/maple/tap.wav"),
  place: require("../../assets/audio/maple/place.wav"),
  line: require("../../assets/audio/maple/line.wav"),
  undo: require("../../assets/audio/maple/undo.wav"),
  solve: require("../../assets/audio/maple/solve.wav"),
};

const fxGain = [0, 0.18, 0.34, 0.58, 0.77, 1];
const musicGain = [0, 0.11, 0.21, 0.36, 0.57, 0.88];

export function moveCue(board, move, won) {
  if (won) return "solve";
  if (move.path.length === 1) return "undo";
  return move.path.length === +board.raw[move.o] ? "line" : "place";
}

const options = { keepAudioSessionActive: false, updateInterval: 1000 };
const failed = (error) => console.warn("Game audio unavailable", error);

// One set of players per foreground game session. Never block a move on audio.
export function createGameAudio(session) {
  const music = createMusic(session);
  let ready,
    volume = 0,
    musicVolume = 0;
  let generation = 0;
  const clips = new Map();

  function configure() {
    if (!ready) {
      ready = setAudioModeAsync({
        allowsRecording: false,
        interruptionMode: "mixWithOthers",
        playsInSilentMode: false,
        shouldPlayInBackground: false,
        shouldRouteThroughEarpiece: false,
      }).catch((error) => {
        ready = null;
        failed(error);
        return false;
      });
    }
    return ready;
  }

  function clip(key) {
    if (!clips.has(key)) {
      clips.set(key, {
        player: createAudioPlayer(effects[key], options),
        request: 0,
      });
    }
    return clips.get(key);
  }

  async function sync(prefs, active) {
    const next = active ? prefs.volume : 0;
    const nextMusic = active ? prefs.musicVolume : 0;
    if (next === volume && nextMusic === musicVolume) return;
    const mutingEffects = !next && volume;
    if (mutingEffects) generation++;
    volume = next;
    musicVolume = nextMusic;
    try {
      if (mutingEffects) {
        for (const { player } of clips.values()) {
          player.volume = 0;
          player.pause();
        }
      }
      if (!musicVolume) music.volume(0);
      if (!volume && !musicVolume) return;
      if ((await configure()) === false) return;
      // The player may have muted or left the app during configuration.
      if (musicVolume) music.volume(musicGain[musicVolume]);
      if (volume) {
        for (const key of Object.keys(effects)) clip(key);
      }
    } catch (error) {
      failed(error);
    }
  }

  async function play(key) {
    if (!volume) return;
    const token = generation;
    try {
      if (!clips.has(key) && (await configure()) === false) return;
      if (token !== generation) return;
      const item = clip(key);
      const request = ++item.request;
      if (request > 1) await item.player.seekTo(0);
      if (token !== generation || request !== item.request) return;
      item.player.volume = fxGain[volume];
      item.player.play();
    } catch (error) {
      failed(error);
    }
  }

  function release() {
    generation++;
    volume = musicVolume = 0;
    music.release();
    for (const { player } of clips.values()) player.remove();
    clips.clear();
  }

  return { sync, play, newPuzzle: music.newPuzzle, release };
}
