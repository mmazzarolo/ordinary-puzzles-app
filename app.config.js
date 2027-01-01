// The beta can use the registered app scheme before the site is deployed.
module.exports = ({ config }) => {
  if (process.env.EXPO_PUBLIC_APP_ONLY_LINKS !== "1") return config;
  const ios = { ...config.ios };
  const android = { ...config.android };
  delete ios.associatedDomains;
  delete android.intentFilters;
  return { ...config, ios, android };
};
