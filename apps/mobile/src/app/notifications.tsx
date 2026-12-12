import { LoadState } from '@/components/load-state';
import { Body, Card, Heading, Screen, Title } from '@/components/ui';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import type { NotificationList } from '@almafarms/shared';
import { useEffect } from 'react';

export default function NotificationsScreen() {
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
          <Body muted>Nothing yet. News about your account will appear here.</Body>
        </Card>
      )}
      {data?.items.map((item) => (
        <Card key={item.id}>
          <Heading>{item.title}</Heading>
          <Body>{item.body}</Body>
          <Body muted>{new Date(item.createdAt).toLocaleString()}</Body>
        </Card>
      ))}
    </Screen>
  );
}
