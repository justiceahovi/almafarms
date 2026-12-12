import { Sentry } from '@/lib/sentry';
import { useAppTheme } from '@/lib/theme';
import { Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

function RootLayout() {
  return (
    <ThemeProvider value={useAppTheme()}>
      <StatusBar style="auto" />
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}

export default Sentry.wrap(RootLayout);
