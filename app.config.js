const { expo } = require("./app.json");
const { colors, navigationBarStyle } = require("./src/theme/design-tokens.js");

module.exports = {
  ...expo,
  plugins: [
    ...expo.plugins,
    "expo-sharing",
    ["expo-navigation-bar", { enforceContrast: false, style: navigationBarStyle }],
  ],
  splash: { ...expo.splash, backgroundColor: colors.bg },
  android: {
    ...expo.android,
    adaptiveIcon: { ...expo.android.adaptiveIcon, backgroundColor: colors.bg },
  },
};
