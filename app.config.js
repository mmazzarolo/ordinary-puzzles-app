// The beta shares app-only URLs. With a distribution profile that lacks
// Associated Domains, iOS can still share HTTPS and accept Open in app.
module.exports = ({ config }) => {
  const { EXPO_PUBLIC_APP_ONLY_LINKS, IOS_WEB_HANDOFF } = process.env;
  const appOnly = EXPO_PUBLIC_APP_ONLY_LINKS === "1";
  if (!appOnly && IOS_WEB_HANDOFF !== "1") return config;
  const ios = { ...config.ios };
  delete ios.associatedDomains;
  if (!appOnly) return { ...config, ios };
  const android = { ...config.android };
  delete android.intentFilters;
  return { ...config, ios, android };
};
