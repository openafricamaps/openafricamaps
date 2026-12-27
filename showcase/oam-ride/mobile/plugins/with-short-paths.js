const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

/**
 * Le `ninja` livré avec Android s'arrête à 260 caractères sous Windows. CMake
 * raccourcit les noms trop longs, mais Expo 58 relève sa limite à 1024 : on la
 * remet sous 260. Le dossier de compilation passe de `app/.cxx` à `c`.
 */
module.exports = (config) =>
  withAppBuildGradle(
    withGradleProperties(config, (project) => {
      project.modResults.push({ type: 'property', key: 'expo.android.cmakeObjectPathMax', value: '259' });
      return project;
    }),
    (project) => {
      project.modResults.contents += '\nandroid.externalNativeBuild.cmake.buildStagingDirectory = file("../c")\n';
      return project;
    },
  );
