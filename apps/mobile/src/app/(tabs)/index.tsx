import { Badge } from '@/components/badge';
import { Icon } from '@/components/icon';
import { LoadState } from '@/components/load-state';
import { ReferenceCard } from '@/components/reference-card';
import { Body, Button, Card, Heading, Screen, Title } from '@/components/ui';
import { KYC_TEXT } from '@/lib/kyc';
import { useAppTheme } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';
import type { KycOverview, NotificationList } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

function greeting(name: string | null | undefined): string {
  const hour = new Date().getHours();
  const time = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const first = name?.split(' ')[0];
  return first ? `${time}, ${first}` : time;
}

export default function HomeScreen() {
  const router = useRouter();
  const { colors, extra } = useAppTheme();
  const { data: kyc, error, reload } = useLoad<KycOverview>('me/kyc');
  const inbox = useLoad<NotificationList>('me/notifications');
  const unread = inbox.data?.unread ?? 0;
  const text = kyc && KYC_TEXT[kyc.status];

  return (
    <Screen tab onRefresh={() => Promise.all([reload(), inbox.reload()])}>
      <View style={styles.top}>
        <View style={styles.fill}>
          <Title>{greeting(kyc?.profile.fullName)}</Title>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread > 0 ? `Messages, ${unread} new` : 'Messages'}
          onPress={() => {
            router.push('/notifications');
          }}
          style={[styles.bell, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Icon name="bell" color={colors.text} />
          {unread > 0 && <View style={[styles.dot, { backgroundColor: extra.accent }]} />}
        </Pressable>
      </View>

      {!text && <LoadState error={error} retry={reload} />}
      {kyc?.depositReference && <ReferenceCard reference={kyc.depositReference} />}
      {kyc && text && (
        <Card>
          <Badge tone={text.tone}>{text.label}</Badge>
          <Heading>Identity check</Heading>
          {kyc.reason && <Body>{kyc.reason}</Body>}
          <Body muted>{text.message}</Body>
          {text.action && (
            <Button
              label={text.action}
              onPress={() => {
                router.push('/verify');
              }}
            />
          )}
        </Card>
      )}
      <Card>
        <Heading>Your investments</Heading>
        <Body muted>Your balance and investments will appear here.</Body>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bell: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 22,
  },
  dot: { position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5 },
});
