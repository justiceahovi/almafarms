import { useAppTheme } from '@/lib/theme';
import { StyleSheet, View } from 'react-native';

/** A thin bar for how far something is. The text next to it says the same. */
export function ProgressBar({ share }: { share: number }) {
  const { colors, extra } = useAppTheme();
  const width = `${Math.round(Math.min(Math.max(share, 0), 1) * 100)}%` as const;
  return (
    <View style={[styles.track, { backgroundColor: colors.border }]} aria-hidden>
      <View style={[styles.fill, { width, backgroundColor: extra.accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
});
