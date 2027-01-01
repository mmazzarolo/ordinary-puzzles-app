import React, { useRef } from "react";
import { Alert, findNodeHandle, Platform, Share, View } from "react-native";
import { Link } from "./ui";
import { invitation } from "./sharing";

export function SharePuzzle({ id, size = 17 }) {
  const anchor = useRef(null);
  async function share() {
    try {
      const node = Platform.OS === "ios" && findNodeHandle(anchor.current);
      await Share.share(
        { message: invitation(id) },
        { dialogTitle: "Share puzzle", ...(node ? { anchor: node } : {}) },
      );
    } catch {
      Alert.alert("Couldn’t share this puzzle.", "Please try again.");
    }
  }
  return (
    <View collapsable={false} ref={anchor} style={{ alignSelf: "center" }}>
      <Link id="share-puzzle" size={size} onPress={share}>
        share puzzle
      </Link>
    </View>
  );
}
