const path = require('node:path');
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// windows-short-paths';

/**
 * Windows limits paths to 260 characters, and some native modules go past that. This builds
 * native code in a short folder at the top of the repository and lets CMake shorten long names.
 * It does nothing on other systems, so release builds in the cloud are not affected.
 */
module.exports = (config) =>
  withAppBuildGradle(config, (gradle) => {
    if (process.platform !== 'win32' || gradle.modResults.contents.includes(MARK)) return gradle;
    const folder = path.join(gradle.modRequest.projectRoot, '../../.cxx').replaceAll(path.sep, '/');
    gradle.modResults.contents += `
${MARK}
android {
    externalNativeBuild { cmake { buildStagingDirectory "${folder}" } }
    defaultConfig { externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=240" } } }
}
`;
    return gradle;
  });
