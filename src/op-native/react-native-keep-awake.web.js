import { useEffect } from "react";
export default function KeepAwake() {
  useEffect(() => {
    const request = navigator.wakeLock?.request("screen").catch(() => null);
    return () => {
      request?.then((lock) => lock?.release()).catch(() => {});
    };
  }, []);
  return null;
}
