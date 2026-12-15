import { BodoniModa_600SemiBold } from '@expo-google-fonts/bodoni-moda/600SemiBold';
import { Sentry } from '@/lib/sentry';
import { usePushMessages } from '@/lib/push';
import { session, useSession } from '@/lib/session';
import { useAppTheme } from '@/lib/theme';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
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
    BodoniModa_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const start = status === 'loading' ? null : START[status];
  const ready = (fontsLoaded || fontsError !== null) && start !== null;

  useLockWhenAway();
  usePushMessages(ready && status === 'open');
  useEffect(() => void session.load(), []);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;
  return (
    <ThemeProvider value={theme}>
      <StatusBar style="auto" />
      {/* Screens show their own large title, so the bar holds only the way back. */}
      <Stack
        screenOptions={{
          title: '',
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: theme.colors.text,
          headerStyle: { backgroundColor: theme.colors.background },
        }}
      >
        <Stack.Protected guard={status === 'open'} redirectTo={start}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="change-password" />
          <Stack.Screen name="deposit" />
          <Stack.Screen name="invest" />
          <Stack.Screen name="investment/[id]" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="payout-account" />
          <Stack.Screen name="payouts" />
          <Stack.Screen name="plan/[id]" />
          <Stack.Screen name="portfolio" />
          <Stack.Screen name="report/[id]" />
          <Stack.Screen name="reports" />
          <Stack.Screen name="support/index" />
          <Stack.Screen name="support/[id]" />
          <Stack.Screen name="support/new" />
          <Stack.Screen name="verify/index" />
          <Stack.Screen name="verify/details" />
          <Stack.Screen name="verify/income" />
          <Stack.Screen name="verify/photos" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'locked'} redirectTo={start}>
          <Stack.Screen name="unlock" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'} redirectTo={start}>
          <Stack.Screen name="welcome" options={{ headerShown: false }} />
          <Stack.Screen name="sign-up" options={{ headerShown: false }} />
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
          <Stack.Screen name="reset-password" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default Sentry.wrap(RootLayout);
