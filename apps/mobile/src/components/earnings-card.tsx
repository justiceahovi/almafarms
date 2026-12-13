import { formatDay } from '@/lib/input';
import { earningsToday } from '@/lib/invest';
import { fonts, useAppTheme } from '@/lib/theme';
import { type Investment, formatGhs } from '@almafarms/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge } from './badge';
import { Icon } from './icon';
import { ProgressBar } from './progress-bar';

interface EarningsCardProps {
  investments: Investment[];
  hidden: boolean;
  /** Without it the card is only text. */
  onPress?: () => void;
}

/** What the running investments have earned so far. Shown only when returns are. */
export function EarningsCard({ investments, hidden, onPress }: EarningsCardProps) {
  const { colors, extra } = useAppTheme();
  const sum = earningsToday(investments);
  if (!sum) return null;
  const { earnedPesewas, todayPesewas, totalPesewas, endsOn } = sum;
  const label = hidden
    ? 'Earned so far, amount hidden'
    : `Earned so far ${formatGhs(earnedPesewas)}, ${formatGhs(todayPesewas)} today`;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={styles.top}>
        <Text style={[styles.label, { color: extra.muted }]}>Earned so far</Text>
        {onPress && <Icon name="chevron" color={extra.muted} size={18} />}
      </View>
      <View style={styles.amountRow}>
        <Text
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[styles.amount, { color: colors.text }]}
        >
          {hidden ? 'GHS ••••' : formatGhs(earnedPesewas)}
        </Text>
        {!hidden && todayPesewas > 0 && (
          <Badge tone="good">{`+${formatGhs(todayPesewas)} today`}</Badge>
        )}
      </View>
      <ProgressBar share={totalPesewas > 0 ? earnedPesewas / totalPesewas : 0} />
      <Text style={[styles.small, { color: extra.muted }]}>
        {hidden
          ? `Paid with your investment on ${formatDay(endsOn)}`
          : `${formatGhs(totalPesewas)} by ${formatDay(endsOn)}, paid with your investment`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 18, borderWidth: 1, borderRadius: 20 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20 },
  amount: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
});
