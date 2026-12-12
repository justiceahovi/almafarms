import { fonts } from '@/lib/theme';
import { setStringAsync } from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Icon } from './icon';

interface CopyButtonProps {
  value: string;
  /** What is copied, for people who cannot see the screen. */
  label: string;
  color: string;
  borderColor: string;
}

export function CopyButton({ value, label, color, borderColor }: CopyButtonProps) {
  const [copied, setCopied] = useState<string>();
  const done = copied === value;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Copy ${label}`}
      onPress={() => {
        void setStringAsync(value).then(() => {
          setCopied(value);
        });
      }}
      style={[styles.button, { borderColor }]}
    >
      <Icon name={done ? 'check' : 'copy'} color={color} size={18} />
      <Text accessibilityLiveRegion="polite" style={[styles.label, { color }]}>
        {done ? 'Copied' : 'Copy'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 999,
  },
  label: { fontFamily: fonts.strong, fontSize: 14 },
});
