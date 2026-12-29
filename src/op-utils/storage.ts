import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseStoredJson } from "./puzzleHistory";

// "puzzleProgress" is the current schema; "boardState" holds the in-progress
// board snapshot. "completedPuzzles" and "playedPuzzles" are the legacy
// index-based keys, kept readable for migration.
const storageItemKeys = [
  "puzzleProgress",
  "boardState",
  "completedPuzzles",
  "playedPuzzles",
] as const;

type ElementType<T extends readonly unknown[]> =
  T extends readonly (infer ElementType)[] ? ElementType : never;

type StorageItemKey = ElementType<typeof storageItemKeys>;

export const clearStorage = async () => {
  await Promise.all(storageItemKeys.map((key) => AsyncStorage.removeItem(key)));
};

export const removeObject = async (key: StorageItemKey) => {
  await AsyncStorage.removeItem(key);
};

export const rehydrateObject = async (key: StorageItemKey) => {
  const serializedItem = await AsyncStorage.getItem(key);
  const parsed = parseStoredJson(serializedItem);
  // Keep the original document available for recovery after a partial write.
  // Missing legacy keys and bad individual legacy entries remain recoverable.
  if (
    key === "puzzleProgress" &&
    serializedItem !== null &&
    (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
  ) {
    throw new Error("Cannot read saved puzzle progress");
  }
  return parsed;
};

export const persistObject = async (key: StorageItemKey, value: object) => {
  const serializedItem = JSON.stringify(value);
  await AsyncStorage.setItem(key, serializedItem);
};
