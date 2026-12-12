import type { PushData } from '@almafarms/shared';
import Constants from 'expo-constants';
import type { NotificationResponse } from 'expo-notifications';
import { type Href, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { screenFor } from './messages';
import { Sentry } from './sentry';
import { session } from './session';

const { eas } = (Constants.expoConfig?.extra ?? {}) as { eas?: { projectId?: string } };
const projectId = eas?.projectId;

/**
 * Loaded only when the Expo project is set up. A build from before that does not contain the
 * phone's side of it, and would stop at a normal import.
 */
const load = () => import('expo-notifications');
type Notifications = Awaited<ReturnType<typeof load>>;

async function register(notifications: Notifications): Promise<void> {
  if (Platform.OS === 'android') {
    // Android asks for permission only after there is a channel.
    await notifications.setNotificationChannelAsync('default', {
      name: 'Messages from Almafarms',
      importance: notifications.AndroidImportance.HIGH,
    });
  }
  const now = await notifications.getPermissionsAsync();
  const { granted } =
    now.granted || !now.canAskAgain ? now : await notifications.requestPermissionsAsync();
  if (!granted) return;
  const { data: token } = await notifications.getExpoPushTokenAsync({ projectId: projectId ?? '' });
  await session.request('me/push-token', { body: { token } });
}

async function start(open: (screen: Href) => void): Promise<() => void> {
  const notifications = await load();
  notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
  });
  const follow = ({ notification }: NotificationResponse) => {
    notifications.clearLastNotificationResponse();
    open(screenFor(notification.request.content.data as unknown as PushData));
  };
  // A tap that started the app, or that came while it was locked.
  const last = notifications.getLastNotificationResponse();
  if (last) follow(last);
  const subscription = notifications.addNotificationResponseReceivedListener(follow);
  // Without internet it is tried again the next time the app opens.
  register(notifications).catch((error: unknown) => Sentry.captureException(error));
  return () => {
    subscription.remove();
  };
}

/** Messages on the phone, for as long as the app is open and not locked. */
export function usePushMessages(active: boolean): void {
  const router = useRouter();
  useEffect(() => {
    if (!active || !projectId || Platform.OS === 'web') return;
    let stopped = false;
    let stop: (() => void) | undefined;
    start((screen) => {
      if (!stopped) router.push(screen);
    })
      .then((cleanUp) => {
        if (stopped) cleanUp();
        else stop = cleanUp;
      })
      .catch((error: unknown) => Sentry.captureException(error));
    return () => {
      stopped = true;
      stop?.();
    };
  }, [active, router]);
}
