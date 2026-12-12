import { formatDay } from '@/lib/input';
import { raisedPercent } from '@/lib/invest';
import { useAppTheme } from '@/lib/theme';
import { type Investing, formatGhs } from '@almafarms/shared';
import { StyleSheet, View } from 'react-native';
import { Badge } from './badge';
import { Body, Card, Heading } from './ui';

/** Whether people can invest now, and how full the cycle is. */
export function CycleCard({ cycle }: Pick<Investing, 'cycle'>) {
  const { colors, extra } = useAppTheme();
  if (!cycle) {
    return (
      <Card>
        <Badge tone="warn">No cycle open</Badge>
        <Body muted>You can look at the plans now and invest when the next cycle opens.</Body>
      </Card>
    );
  }
  const percent = raisedPercent(cycle);
  return (
    <Card>
      <Badge tone="good">Cycle open</Badge>
      <Heading>{cycle.name}</Heading>
      <View style={[styles.track, { backgroundColor: colors.background }]} aria-hidden>
        <View style={[styles.bar, { backgroundColor: extra.accent, width: `${percent}%` }]} />
      </View>
      <Body muted>
        {percent}% of the {formatGhs(cycle.targetPesewas)} target. Open until{' '}
        {formatDay(cycle.closesOn)}.
      </Body>
    </Card>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 999, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 999 },
});
