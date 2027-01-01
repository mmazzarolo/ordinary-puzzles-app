// Metro configuration.
//
// This extends Expo's defaults. Expo does merge a bare config object over them,
// so the previous plain object worked, but it read like a React Native CLI file
// and hid what the project actually changes. Start from getDefaultConfig and
// state the difference.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Expo turns experimentalImportSupport on by default. This project turns it
// off, because the Hermes bundle measures smaller that way:
//
//   experimentalImportSupport: false -> 1,961,770 bytes
//   experimentalImportSupport: true  -> 2,029,905 bytes  (+68 KB, +3.5%)
//
// Measured on SDK 57 with "expo export --platform android". SDK 56 showed the
// same gap (+3.2%), so it is not a one-release accident. Build time is the same
// either way.
//
// Measure again at the next SDK upgrade. Expo keeps the flag on by default, and
// the setting that wins today may not keep winning.
config.transformer.getTransformOptions = async () => ({
  transform: {
    experimentalImportSupport: false,
    inlineRequires: false,
  },
});

if (!config.resolver.assetExts.includes("woff2"))
  config.resolver.assetExts.push("woff2");
// The pre-2.0 browser fixtures still exercise the previous app release.
// Only their dedicated export selects that entry. All normal exports use v2.
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === "web") {
    if (process.env.WEB_CLASSIC_TEST === "1" && name === "./src/entry") {
      return context.resolveRequest(context, "./src/entry.js", platform);
    }
    if (
      process.env.ALLOW_FONT_FALLBACK === "1" &&
      name.startsWith("../../assets/fonts/Averta-") &&
      name.endsWith(".woff2")
    ) {
      return context.resolveRequest(
        context,
        "../../assets/fonts/Inter-SemiBold.otf",
        platform,
      );
    }
  }
  return context.resolveRequest(context, name, platform);
};
module.exports = config;
