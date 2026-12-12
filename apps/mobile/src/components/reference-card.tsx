import { fonts, navy } from '@/lib/theme';
import { setStringAsync } from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from './icon';

/** The investor's own reference for bank transfers. */
export function ReferenceCard({ reference }: { reference: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => void setStringAsync(reference).then(setCopied);
  return (
    <View style={styles.card}>
      <Text style={styles.small}>Your deposit reference</Text>
      <View style={styles.row}>
        <Text selectable style={styles.reference}>
          {reference}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy deposit reference"
          onPress={copy}
          style={styles.copy}
        >
          <Icon name={copied ? 'check' : 'copy'} color={navy.text} size={18} />
          <Text accessibilityLiveRegion="polite" style={styles.copyLabel}>
            {copied ? 'Copied' : 'Copy'}
          </Text>
        </Pressable>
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
  copy: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: navy.muted,
    borderRadius: 999,
  },
  copyLabel: { fontFamily: fonts.strong, fontSize: 14, color: navy.text },
});
