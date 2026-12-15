// Same types as the expo-env.d.ts that Expo generates, so checks agree on a fresh clone and in CI.
/// <reference types="expo/types" />

declare module '*.png' {
  const source: import('react-native').ImageSourcePropType;
  export default source;
}
