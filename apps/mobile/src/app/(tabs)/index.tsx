import { Badge } from '@/components/badge';
import { BalanceCard } from '@/components/balance-card';
import { EarningsCard } from '@/components/earnings-card';
import { Icon } from '@/components/icon';
import { LoadState } from '@/components/load-state';
import { PlanRow } from '@/components/plan-row';
import { ReportRows } from '@/components/report-rows';
import { Row } from '@/components/row';
import { Body, Button, Card, Heading, Screen, Title } from '@/components/ui';
import { formatDay } from '@/lib/input';
import { heldPlans } from '@/lib/invest';
import { KYC_TEXT } from '@/lib/kyc';
import { useAppTheme } from '@/lib/theme';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import {
  type Funding,
  type Investing,
  type KycOverview,
  type NotificationList,
  type Report,
  formatGhs,
} from '@almafarms/shared';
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
  const { data: funding, ...money } = useLoad<Funding>('me/funding');
  const { data: investing, ...plans } = useLoad<Investing>('me/investing');
  const held = heldPlans(investing?.investments ?? []);
  const [hidden, setHidden] = useHiddenBalance();
  const inbox = useLoad<NotificationList>('me/notifications');
  const reports = useLoad<Report[]>('me/reports');
  const unread = inbox.data?.unread ?? 0;
  const text = kyc && KYC_TEXT[kyc.status];

  return (
    <Screen
      tab
      onRefresh={() =>
        Promise.all([reload(), money.reload(), plans.reload(), inbox.reload(), reports.reload()])
      }
    >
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
      {funding && (funding.depositReference ?? funding.history.length > 0) && (
        <>
          <BalanceCard funding={funding} hidden={hidden} onHide={setHidden} />
          {investing && (
            <EarningsCard
              investments={investing.investments}
              hidden={hidden}
              onPress={() => {
                router.push('/portfolio');
              }}
            />
          )}
          <View style={styles.buttons}>
            {investing?.limits && (
              <View style={styles.fill}>
                <Button
                  label="Invest"
                  onPress={() => {
                    router.push('/invest');
                  }}
                />
              </View>
            )}
            <View style={styles.fill}>
              <Button
                label="Deposit"
                kind={investing?.limits ? 'secondary' : 'primary'}
                onPress={() => {
                  router.push('/deposit');
                }}
              />
            </View>
          </View>
          <Card>
            <Heading>Your plans</Heading>
            {held.map(({ planId, planName, count, amountPesewas, unitPesewas }) => (
              <PlanRow
                key={planId}
                title={count === 1 ? planName : `${planName} x ${count}`}
                detail={hidden ? 'Amount hidden' : formatGhs(amountPesewas)}
                unitPesewas={unitPesewas}
              />
            ))}
            <Row
              title="Ready to invest"
              detail={[
                hidden ? 'Amount hidden' : formatGhs(funding.balancePesewas),
                funding.cycle
                  ? `${funding.cycle.name} is open until ${formatDay(funding.cycle.closesOn)}`
                  : 'no cycle is open right now',
              ].join(', ')}
              icon="activity"
            />
            {investing && investing.investments.length > 0 && (
              <Button
                label="See your portfolio"
                kind="link"
                onPress={() => {
                  router.push('/portfolio');
                }}
              />
            )}
          </Card>
        </>
      )}
      {text && !funding && money.error && <LoadState error={money.error} retry={money.reload} />}
      {kyc && text && kyc.status !== 'approved' && (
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
      {reports.data && reports.data.length > 0 && (
        <Card>
          <Heading>Latest farm report</Heading>
          <ReportRows reports={reports.data.slice(0, 1)} />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  buttons: { flexDirection: 'row', gap: 12 },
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
