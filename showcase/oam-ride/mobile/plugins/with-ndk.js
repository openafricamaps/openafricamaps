const { withProjectBuildGradle } = require('expo/config-plugins');

/**
 * Construit avec le NDK donné. Expo 58 lit cette valeur dans le projet Gradle
 * racine et n'offre pas d'option pour elle, contrairement aux build-tools.
 */
module.exports = (config, version) =>
  withProjectBuildGradle(config, (project) => {
    const { modResults } = project;
    const plugin = 'apply plugin: "expo-root-project"';
    if (!modResults.contents.includes(plugin)) {
      throw new Error('with-ndk : le build.gradle généré a changé, « expo-root-project » est introuvable.');
    }
    modResults.contents = modResults.contents.replace(plugin, `ext.ndkVersion = "${version}"\n${plugin}`);
    return project;
  });
