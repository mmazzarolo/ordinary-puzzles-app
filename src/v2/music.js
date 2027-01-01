import { createAudioPlayer } from "expo-audio";

const tracks = {
  Daybook: require("../../assets/audio/music/Daybook.mp3"),
  Stillwater: require("../../assets/audio/music/Stillwater.mp3"),
  Hopscotch: require("../../assets/audio/music/Hopscotch.mp3"),
  Linen: require("../../assets/audio/music/Linen.mp3"),
  Sundial: require("../../assets/audio/music/Sundial.mp3"),
};
const names = Object.keys(tracks);
const FADE_OUT = 1200;
const FADE_IN = 1500;
const REST = 6000;

// A bag of unplayed tracks avoids both immediate repeats and ABAB runs.
function draw(previous, bag) {
  if (!names.includes(previous)) return names[0];
  if (!bag.length) bag.push(...names.filter((name) => name !== previous));
  return bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
}

export function createMusic({ lastTrack, onTrack = () => {} } = {}) {
  const bag = [];
  let previous = lastTrack;
  let player, subscription, timer;
  let gain = 0,
    passes = 0,
    phase = "idle",
    left = 0,
    since = 0;

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }

  function discard() {
    cancel();
    subscription?.remove();
    subscription = undefined;
    player?.remove();
    player = undefined;
    phase = "idle";
    passes = 0;
  }

  function fail(error) {
    discard();
    console.warn("Music unavailable", error);
  }

  function shouldPause() {
    return !gain || phase === "rest" || phase === "rewinding";
  }

  function silence() {
    if (!player) return;
    // Expo can resume a player independently after an interruption. Zero
    // the native gain before pausing so even that first frame stays silent.
    player.volume = 0;
    player.pause();
  }

  function applyGain() {
    const envelope =
      phase === "out"
        ? left / FADE_OUT
        : phase === "in"
          ? 1 - left / FADE_IN
          : 1;
    player.volume = gain * envelope;
  }

  // Only fades and intentional rests need a clock. A real end event is
  // required for each pass, even across buffering, mute or app suspension.
  function schedule() {
    if (!gain || timer !== undefined || !["out", "in", "rest"].includes(phase))
      return;
    since = performance.now();
    timer = setTimeout(
      () => {
        timer = undefined;
        try {
          left = Math.max(0, left - (performance.now() - since));
          if (phase !== "rest") applyGain();
          if (left > 0) schedule();
          else if (phase === "out") begin(true);
          else if (phase === "rest") rewind();
          else phase = "playing";
        } catch (error) {
          fail(error);
        }
      },
      phase === "rest" ? left : Math.min(40, left),
    );
  }

  function begin(fade) {
    discard();
    const name = draw(previous, bag);
    const current = createAudioPlayer(tracks[name], {
      updateInterval: 1000,
      keepAudioSessionActive: false,
    });
    player = current;
    subscription = current.addListener("playbackStatusUpdate", (status) => {
      if (current !== player) return;
      try {
        if (status.playing && shouldPause()) current.pause();
        if (!status.didJustFinish) return;
        if (phase === "out") {
          if (gain) begin(true);
          else left = 0;
          return;
        }
        if (phase !== "playing" && phase !== "in") return;
        cancel();
        passes++;
        if (passes === 1) rewind();
        else {
          phase = "rest";
          left = REST;
          silence();
          schedule();
        }
      } catch (error) {
        fail(error);
      }
    });
    phase = fade ? "in" : "playing";
    left = fade ? FADE_IN : 0;
    applyGain();
    current.play();
    previous = name;
    onTrack(name);
    schedule();
  }

  async function rewind() {
    const current = player;
    phase = "rewinding";
    try {
      // Android can otherwise resume on its own when seeking from the end.
      silence();
      await current.seekTo(0, 0, 0);
      if (current !== player) return;
      phase = passes > 1 ? "in" : "playing";
      left = passes > 1 ? FADE_IN : 0;
      applyGain();
      if (gain) current.play();
      schedule();
    } catch (error) {
      if (current === player) fail(error);
    }
  }

  function volume(value) {
    const wasMuted = !gain;
    gain = value;
    if (!value) {
      if (timer !== undefined)
        left = Math.max(0, left - (performance.now() - since));
      cancel();
      silence();
    } else if (!player) begin(false);
    else {
      if (!shouldPause()) {
        applyGain();
        if (wasMuted) player.play();
      }
      schedule();
    }
  }

  function newPuzzle() {
    if (!gain || !passes || phase === "out") return;
    try {
      if (phase === "rest" || phase === "rewinding") return begin(true);
      left = FADE_OUT * (phase === "in" ? 1 - left / FADE_IN : 1);
      cancel();
      phase = "out";
      schedule();
    } catch (error) {
      fail(error);
    }
  }

  return { volume, newPuzzle, release: discard };
}
