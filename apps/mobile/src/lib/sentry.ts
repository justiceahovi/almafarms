import * as Sentry from '@sentry/react-native';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN as string | undefined;

Sentry.init({
  dsn,
  enabled: Boolean(dsn) && !__DEV__,
  // The app handles identity documents and balances, so nothing from the user,
  // the screen or requests is collected.
  sendDefaultPii: false,
  attachScreenshot: false,
  attachViewHierarchy: false,
});

export { Sentry };
