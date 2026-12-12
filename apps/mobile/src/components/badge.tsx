import type { Tone } from '@/lib/kyc';
import { fonts, useAppTheme } from '@/lib/theme';
import { StyleSheet, Text } from 'react-native';

export function Badge({ tone, children }: { tone: Tone; children: string }) {
  const { extra } = useAppTheme();
  return (
    <Text
      style={[styles.badge, { color: extra[`${tone}Text`], backgroundColor: extra[`${tone}Fill`] }]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
    fontFamily: fonts.strong,
    fontSize: 13,
    lineHeight: 18,
  },
});
