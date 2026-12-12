import { Sentry } from '@/lib/sentry';
import { session, useSession } from '@/lib/session';
import { fonts, useAppTheme } from '@/lib/theme';
import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat';
import { useFonts } from 'expo-font';
import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/** The screen each state starts on, also when the current one stops being allowed. */
const START = { open: '(tabs)', locked: 'unlock', signedOut: 'welcome' } as const;

const LOCK_AFTER_MS = 5 * 60 * 1000;

void SplashScreen.preventAutoHideAsync();

function useLockWhenAway() {
  useEffect(() => {
    let leftAt: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt = Date.now();
      if (state !== 'active') return;
      if (leftAt !== null && Date.now() - leftAt > LOCK_AFTER_MS) session.lock();
      leftAt = null;
    });
    return () => {
      subscription.remove();
    };
  }, []);
}

function RootLayout() {
  const { status } = useSession();
  const theme = useAppTheme();
  // A font that fails to load is not worth blocking the app for.
  const [fontsLoaded, fontsError] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Montserrat_700Bold,
  });
  const start = status === 'loading' ? null : START[status];
  const ready = (fontsLoaded || fontsError !== null) && start !== null;

  useLockWhenAway();
  useEffect(() => void session.load(), []);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerTitleStyle: { fontFamily: fonts.display } }}>
        <Stack.Protected guard={status === 'open'} redirectTo={start}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="change-password" options={{ title: 'Change password' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'locked'} redirectTo={start}>
          <Stack.Screen name="unlock" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'} redirectTo={start}>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="sign-in" options={{ title: 'Sign in' }} />
          <Stack.Screen name="reset-password" options={{ title: 'Reset password' }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default Sentry.wrap(RootLayout);
