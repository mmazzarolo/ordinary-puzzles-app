import "react-native-gesture-handler";
export { default as App } from "./v2/App";

if (
  process.env.NODE_ENV === "production" &&
  location.protocol !== "file:" &&
  "serviceWorker" in navigator
) {
  // The export rewrites the manifest path for its mount point. Use it
  // even when a host serves /play directly without a trailing slash.
  const manifest = document.querySelector('link[rel="manifest"]')?.href;
  const worker = new URL("service-worker.js", manifest || document.baseURI);
  navigator.serviceWorker
    .register(worker, { updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      if (!navigator.connection?.saveData)
        reg.active?.postMessage("save-music");
    })
    .catch(() => {
      /* Offline storage is optional. */
    });
}
