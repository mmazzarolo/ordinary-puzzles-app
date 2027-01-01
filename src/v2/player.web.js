// Browser implementation of the small player interface used by the app's
// music and effects. The first gesture unlocks both without autoplay errors.
import { Asset } from "expo-asset";
let context;
let ready;
const activated = new Promise((resolve) => {
  ready = resolve;
});
function gesture() {
  unlock();
  if (context) ready(true);
}
for (const name of ["pointerdown", "touchend", "keydown"])
  window.addEventListener(name, gesture, true);
export function unlock() {
  const Engine = window.AudioContext || window.webkitAudioContext;
  if (!Engine) return;
  try {
    context ??= new Engine();
    if (context.state !== "running") context.resume().catch(() => {});
  } catch {
    /* Audio may be disabled. */
  }
}
export async function setAudioModeAsync() {
  if (!window.AudioContext && !window.webkitAudioContext) return false;
  return activated;
}

export function createAudioPlayer(source) {
  const url = Asset.fromModule(source).uri;
  const gain = context.createGain();
  gain.connect(context.destination);
  let current,
    offset = 0,
    started = 0,
    active = false,
    removed = false,
    ended,
    buffer,
    loading;
  const load = () =>
    (loading ??= fetch(url)
      .then((r) => {
        if (!r.ok) throw Error("Audio missing");
        return r.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .catch(() => {
        loading = null;
        return null;
      }));
  // Decode the short cues at unlock so the first move doesn't have to
  // wait on a network round trip. Music loads one track at a time.
  if (url.endsWith(".wav")) load();
  function stop() {
    window.removeEventListener("online", play);
    if (!current) return;
    current.onended = null;
    current.stop();
    current.disconnect();
    current = null;
  }
  async function play() {
    if (active || removed) return;
    active = true;
    buffer ??= await load();
    if (!active || removed || current) return;
    if (!buffer) {
      active = false;
      // The offline shell can be ready before the first track is cached.
      // Retry that track on reconnect, never a delayed tap or solve cue.
      if (url.endsWith(".mp3"))
        window.addEventListener("online", play, { once: true });
      return;
    }
    const source = context.createBufferSource();
    current = source;
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => {
      if (current !== source) return;
      active = false;
      offset = 0;
      current = null;
      source.disconnect();
      ended?.({ didJustFinish: true });
    };
    started = context.currentTime;
    source.start(0, offset);
  }
  return {
    set volume(n) {
      gain.gain.value = n;
    },
    play,
    pause() {
      if (current)
        offset = (offset + context.currentTime - started) % buffer.duration;
      active = false;
      stop();
    },
    seekTo(t) {
      stop();
      active = false;
      offset = t;
    },
    addListener(_, cb) {
      ended = cb;
      return {
        remove() {
          ended = null;
        },
      };
    },
    remove() {
      removed = true;
      stop();
      gain.disconnect();
      buffer = null;
      loading = null;
    },
  };
}
