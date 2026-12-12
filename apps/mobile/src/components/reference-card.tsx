import { fonts, navy } from '@/lib/theme';
import { StyleSheet, Text, View } from 'react-native';
import { CopyButton } from './copy-button';

/** The investor's own reference for bank transfers. */
export function ReferenceCard({ reference }: { reference: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.small}>Your deposit reference</Text>
      <View style={styles.row}>
        <Text selectable style={styles.reference}>
          {reference}
        </Text>
        <CopyButton
          value={reference}
          label="deposit reference"
          color={navy.text}
          borderColor={navy.muted}
        />
      </View>
      <Text style={styles.small}>Quote it on every bank transfer.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6, padding: 20, borderRadius: 20, backgroundColor: navy.fill },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: navy.muted },
  reference: {
    flexGrow: 1,
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
    color: navy.text,
  },
});
