import { type BalanceLine, DAY_MS, RANGES, type Range, balanceLine } from '@/lib/balance';
import { fonts, useAppTheme } from '@/lib/theme';
import { type Funding, formatGhs } from '@almafarms/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Badge } from './badge';
import { Icon } from './icon';
import { Card } from './ui';

const HIDDEN = 'GHS ••••••';
const WIDTH = 320;
const HEIGHT = 110;

interface BalanceCardProps {
  funding: Funding;
  hidden: boolean;
  onHide: (hidden: boolean) => void;
}

export function BalanceCard({ funding, hidden, onHide }: BalanceCardProps) {
  const { colors, extra } = useAppTheme();
  const [range, setRange] = useState<Range>('ALL');
  // The moment of the first look is close enough: new data comes with a new visit.
  const [now] = useState(() => Date.now());
  const { points, changePesewas } = balanceLine(funding.history, range, now);
  // On the first day the line would be a single jump at the edge.
  const hasPast = now - Date.parse(funding.history[0]?.at ?? '') > DAY_MS;
  const show = (pesewas: number) => (hidden ? HIDDEN : formatGhs(pesewas));
  return (
    <Card>
      <View style={styles.top}>
        <Text style={[styles.label, { color: extra.muted }]}>Total in Almafarms</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show amounts' : 'Hide amounts'}
          hitSlop={12}
          onPress={() => {
            onHide(!hidden);
          }}
        >
          <Icon name={hidden ? 'eyeOff' : 'eye'} color={extra.muted} />
        </Pressable>
      </View>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        accessibilityLabel={hidden ? 'Amount hidden' : undefined}
        style={[styles.amount, { color: colors.text }]}
      >
        {show(funding.balancePesewas + funding.investedPesewas)}
      </Text>
      {!hidden && (changePesewas > 0 || funding.arrivingPesewas > 0) && (
        <View style={styles.badges}>
          {changePesewas > 0 && <Badge tone="good">{`+${formatGhs(changePesewas)} added`}</Badge>}
          {funding.arrivingPesewas > 0 && (
            <Badge tone="warn">{`${formatGhs(funding.arrivingPesewas)} arriving`}</Badge>
          )}
        </View>
      )}
      {hasPast && !hidden && (
        <>
          <Chart points={points} />
          <View accessibilityRole="radiogroup" accessibilityLabel="Period" style={styles.ranges}>
            {(Object.keys(RANGES) as Range[]).map((option) => {
              const checked = option === range;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked }}
                  aria-checked={checked}
                  hitSlop={{ top: 6, bottom: 6 }}
                  onPress={() => {
                    setRange(option);
                  }}
                  style={[styles.range, checked && { backgroundColor: extra.cta }]}
                >
                  <Text style={[styles.label, { color: checked ? extra.ctaText : extra.muted }]}>
                    {option}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </Card>
  );
}

/** Decoration: the amounts above say the same in words. */
function Chart({ points }: Pick<BalanceLine, 'points'>) {
  const { extra } = useAppTheme();
  const line = points
    .map(({ x, y }) => `${(x * WIDTH).toFixed(1)} ${(HEIGHT - 2 - y * (HEIGHT - 10)).toFixed(1)}`)
    .join('L');
  return (
    <Svg
      width="100%"
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
    >
      <Path d={`M0 ${HEIGHT}L${line}L${WIDTH} ${HEIGHT}Z`} fill={extra.accent} fillOpacity={0.12} />
      <Path d={`M${line}`} fill="none" stroke={extra.accent} strokeWidth={2.5} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20 },
  amount: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ranges: { flexDirection: 'row', gap: 4 },
  range: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
});
