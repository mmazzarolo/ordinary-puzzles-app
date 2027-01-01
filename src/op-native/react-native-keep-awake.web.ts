import { useEffect } from "react";

// Use the same extension as the native module so Metro resolves this
// variant first. The OS can deny the request to conserve battery.
export default function KeepAwake() {
  useEffect(() => {
    async function acquire() {
      try {
        return await navigator.wakeLock?.request("screen");
      } catch {
        return null;
      }
    }
    const request = acquire();
    return () => {
      request.then((lock) => lock?.release()).catch(() => {});
    };
  }, []);
  return null;
}
