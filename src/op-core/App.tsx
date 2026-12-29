import React, { FC, useEffect, useRef, useState } from "react";
import { StatusBar, Platform, UIManager } from "react-native";
import { Asset } from "expo-asset";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { configure } from "mobx";
import { clearStorage, initializeAudio } from "op-utils";
import { simulateFirstLoad } from "op-config";
import { enableImmersiveMode } from "op-native/immersiveMode";
import { registerServiceWorker } from "op-web/registerServiceWorker";
import { Main } from "./Main";
import { useCoreStores } from "./store";

configure({
  enforceActions: "always",
});

void SplashScreen.preventAutoHideAsync();

if (Platform.OS === "android") {
  if (UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}

// Android caches each file by content hash. The CI fallback gives all four
// families identical bytes. Share one download so a concurrent write cannot
// truncate the file while the native font reader has it mapped.
const androidFonts = new Map<string, Asset>();
function fontSource(moduleId: number) {
  if (Platform.OS !== "android") return moduleId;
  const asset = Asset.fromModule(moduleId);
  if (!asset.hash) return asset;
  const cached = androidFonts.get(asset.hash);
  if (cached) return cached;
  androidFonts.set(asset.hash, asset);
  return asset;
}

const fontSources = {
  "Averta-Bold": fontSource(require("../../assets/fonts/Averta-Bold.otf")),
  "Averta-Regular": fontSource(
    require("../../assets/fonts/Averta-Regular.otf"),
  ),
  "Averta-Semibold": fontSource(
    require("../../assets/fonts/Averta-Semibold.otf"),
  ),
  "Inter-SemiBold": fontSource(
    require("../../assets/fonts/Inter-SemiBold.otf"),
  ),
};

export const App: FC = function () {
  const { initializeStore } = useCoreStores();
  const didInitializeRef = useRef(false);
  const [appReady, setAppReady] = useState(false);
  const [fontsLoaded, fontError] = useFonts(fontSources);

  const initializeApp = async () => {
    if (didInitializeRef.current || !fontsLoaded) return;
    didInitializeRef.current = true;
    try {
      if (simulateFirstLoad) {
        await clearStorage();
      }
      await initializeStore();
      void initializeAudio();
      if (Platform.OS === "web" && process.env.NODE_ENV === "production") {
        registerServiceWorker();
        // Ask the browser not to evict our storage: Safari drops localStorage
        // for sites not visited for ~7 days, and progress is the one asset a
        // player owns.
        void navigator.storage?.persist?.();
      }
    } finally {
      setAppReady(true);
      await SplashScreen.hideAsync();
    }
  };

  useEffect(() => {
    void initializeApp().catch(() => undefined);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [fontsLoaded]);

  useEffect(() => enableImmersiveMode(), []);

  if (fontError) throw fontError;
  if (!fontsLoaded || !appReady) return null;

  return (
    <SafeAreaProvider>
      <StatusBar hidden />
      <Main />
    </SafeAreaProvider>
  );
};
