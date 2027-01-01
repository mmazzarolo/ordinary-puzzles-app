import "react-native-gesture-handler";
export { default as App } from "./v2/App";

if (
  process.env.NODE_ENV === "production" &&
  location.protocol !== "file:" &&
  "serviceWorker" in navigator
) {
  navigator.serviceWorker
    .register("./service-worker.js", { updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      if (!navigator.connection?.saveData)
        reg.active?.postMessage("save-music");
    })
    .catch(() => {
      /* Offline storage is optional. */
    });
}
