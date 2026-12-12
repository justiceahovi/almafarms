import { LoadState } from '@/components/load-state';
import { Row } from '@/components/row';
import { Body, Card, Screen, Title } from '@/components/ui';
import { MESSAGE_ICONS, screenFor } from '@/lib/messages';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import type { NotificationList } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

export default function NotificationsScreen() {
  const router = useRouter();
  const { data, error, reload } = useLoad<NotificationList>('me/notifications');
  const unread = data?.unread ?? 0;

  useEffect(() => {
    // Not worth an error message: they stay marked as new until the next visit.
    if (unread > 0) {
      session.request('me/notifications/read', { body: {} }).catch(() => undefined);
    }
  }, [unread]);

  return (
    <Screen onRefresh={reload}>
      <Title>Messages</Title>
      {!data && <LoadState error={error} retry={reload} />}
      {data?.items.length === 0 && (
        <Card>
          <Body muted>Nothing yet. News about your account and the farms will appear here.</Body>
        </Card>
      )}
      {data?.items.map((item) => (
        <Card key={item.id}>
          <Row
            title={item.title}
            detail={`${item.body}\n${new Date(item.createdAt).toLocaleString()}`}
            icon={MESSAGE_ICONS[item.kind]}
            tint={item.read ? undefined : 'good'}
            onPress={() => {
              router.push(screenFor(item));
            }}
          />
        </Card>
      ))}
    </Screen>
  );
}
