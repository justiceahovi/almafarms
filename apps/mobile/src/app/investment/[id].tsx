import { Badge } from '@/components/badge';
import { GrowthChart } from '@/components/growth-chart';
import { LoadState } from '@/components/load-state';
import { ProgressBar } from '@/components/progress-bar';
import { Row } from '@/components/row';
import { Body, Button, Card, Heading, Notice, Screen, Title } from '@/components/ui';
import { formatDay } from '@/lib/input';
import { openFile } from '@/lib/open-file';
import { fonts, useAppTheme } from '@/lib/theme';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import {
  type Growth,
  type Investing,
  type Investment,
  formatGhs,
  formatRate,
  growthOn,
  investmentNumber,
  today,
} from '@almafarms/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

const HIDDEN = 'GHS ••••';

export default function InvestmentScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error: loadError, reload } = useLoad<Investing>('me/investing');
  const { busy, error, submit } = useSubmit();
  const investment = data?.investments.find((item) => item.id === id);

  if (!investment) {
    return (
      <Screen onRefresh={reload}>
        <LoadState
          error={loadError ?? (data ? 'This investment was not found.' : undefined)}
          retry={reload}
        />
      </Screen>
    );
  }
  const { growth, status } = investment;
  return (
    <Screen onRefresh={reload}>
      <View>
        <Title>{investment.planName}</Title>
        <Body muted>{`${investmentNumber(investment.number)}, ${investment.cycleName}`}</Body>
      </View>
      {growth && status === 'active' ? (
        <GrowthCards investment={investment} growth={growth} />
      ) : (
        <Card>
          <Heading>{formatGhs(investment.amountPesewas)}</Heading>
          <Body muted>
            {status === 'matured'
              ? 'This investment has ended. It was paid back with its earnings, which are in your statements.'
              : status === 'cancelled'
                ? 'This investment was cancelled, and the money went back to your balance.'
                : 'Signed on ' + formatDay(investment.signedAt) + '. Your agreement has the terms.'}
          </Body>
          {status === 'matured' && (
            <Button
              label="See earnings and payouts"
              kind="secondary"
              onPress={() => {
                router.push('/payouts');
              }}
            />
          )}
        </Card>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button
        label="Open the signed agreement"
        kind="secondary"
        busy={busy}
        onPress={() => void submit(() => openFile(`me/investments/${investment.id}/agreement`))}
      />
    </Screen>
  );
}

function GrowthCards({ investment, growth }: { investment: Investment; growth: Growth }) {
  const { colors, extra } = useAppTheme();
  const [hidden] = useHiddenBalance();
  const now = growthOn(investment.amountPesewas, growth, today());
  const show = (pesewas: number) => (hidden ? HIDDEN : formatGhs(pesewas));
  const daysLeft = now.days - now.day;
  return (
    <>
      <Card>
        <Text style={[styles.label, { color: extra.muted }]}>Earned so far</Text>
        <View style={styles.amountRow}>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            accessibilityLabel={hidden ? 'Amount hidden' : undefined}
            style={[styles.amount, { color: colors.text }]}
          >
            {show(now.earnedPesewas)}
          </Text>
          {!hidden && now.todayPesewas > 0 && (
            <Badge tone="good">{`+${formatGhs(now.todayPesewas)} today`}</Badge>
          )}
        </View>
        <GrowthChart day={now.day} days={now.days} />
        <View style={styles.ends}>
          <Text style={[styles.small, { color: extra.muted }]}>{formatDay(growth.startsOn)}</Text>
          <Text style={[styles.small, { color: extra.muted }]}>{formatDay(growth.endsOn)}</Text>
        </View>
      </Card>
      <Card>
        <Row title={show(investment.amountPesewas)} detail="You invested" icon="leaf" />
        <Row
          title={`${formatRate(growth.rateBasisPoints)} for the whole cycle`}
          detail={hidden ? 'Your return' : `Your return, ${formatGhs(now.totalPesewas)} in all`}
          icon="activity"
        />
        <Row
          title={show(investment.amountPesewas + now.totalPesewas)}
          detail={`Paid to your balance after ${formatDay(growth.endsOn)}`}
          icon="bank"
        />
      </Card>
      <Card>
        <View style={styles.ends}>
          <Text style={[styles.label, { color: colors.text }]}>
            {`Day ${now.day} of ${now.days}`}
          </Text>
          <Text style={[styles.small, { color: extra.muted }]}>
            {daysLeft === 0 ? 'Last day' : daysLeft === 1 ? '1 day left' : `${daysLeft} days left`}
          </Text>
        </View>
        <ProgressBar share={now.days > 0 ? now.day / now.days : 0} />
        <Body muted>
          Your return builds up a little every day. It is paid together with your investment when
          the cycle ends, after our team has checked it. Until then it is not in your balance.
        </Body>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20 },
  amountRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  amount: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  ends: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
});
