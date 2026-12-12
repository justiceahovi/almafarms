import { fonts, useAppTheme } from '@/lib/theme';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface StepperProps {
  /** What is counted, for people who cannot see the row it is in. */
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}

export function Stepper({ label, value, max, onChange }: StepperProps) {
  const { colors, extra } = useAppTheme();
  const button = (sign: string, next: number, name: string) => {
    const disabled = next < 0 || next > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} ${label}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          onChange(next);
        }}
        style={[styles.button, { borderColor: extra.fieldBorder, opacity: disabled ? 0.4 : 1 }]}
      >
        <Text style={[styles.sign, { color: colors.text }]}>{sign}</Text>
      </Pressable>
    );
  };
  return (
    <View style={styles.row}>
      {button('−', value - 1, 'One less')}
      <Text
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${value} ${label}`}
        style={[styles.value, { color: colors.text }]}
      >
        {value}
      </Text>
      {button('+', value + 1, 'One more')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 22,
  },
  sign: { fontFamily: fonts.strong, fontSize: 20, lineHeight: 24 },
  value: {
    minWidth: 36,
    textAlign: 'center',
    fontFamily: fonts.strong,
    fontSize: 16,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  },
});
