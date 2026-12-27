/**
 * Enable Android release resource shrinking.
 *
 * SDK 58 enables R8 code shrinking by default. This adds the matching
 * resource-shrinking flag so unused packaged Android resources are removed
 * from release APKs. Debug/development builds are unchanged.
 */
const { withGradleProperties } = require("@expo/config-plugins");

module.exports = function withAndroidResourceShrinking(config) {
  return withGradleProperties(config, (config) => {
    config.modResults = config.modResults.filter(
      (item) => item.key !== "android.enableShrinkResourcesInReleaseBuilds",
    );
    config.modResults.push({
      type: "property",
      key: "android.enableShrinkResourcesInReleaseBuilds",
      value: "true",
    });
    return config;
  });
};
