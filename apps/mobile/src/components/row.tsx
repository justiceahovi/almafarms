import { fonts, useAppTheme } from '@/lib/theme';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from './icon';

interface RowProps {
  title: string;
  detail?: string | undefined;
  icon?: IconName;
  /** Colours the icon tile. */
  tint?: 'good' | 'warn' | 'info' | undefined;
  /** Filled in green, with a tick. */
  done?: boolean;
  /** What the badge in `children` says, for people who cannot see it. */
  status?: string;
  /** Without it the row is only text. */
  onPress?: (() => void) | undefined;
  children?: ReactNode;
}

/** One line of a list, with an icon tile. */
export function Row(props: RowProps) {
  const { title, detail, icon, done = false, tint, status, onPress, children } = props;
  const { colors, extra } = useAppTheme();
  const tone = done ? 'good' : tint;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[title, detail, status, done && 'Done'].filter(Boolean).join(', ')}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      {icon && (
        <View
          style={[
            styles.tile,
            { backgroundColor: tone ? extra[`${tone}Fill`] : colors.background },
          ]}
        >
          <Icon name={done ? 'check' : icon} color={tone ? extra[`${tone}Text`] : colors.text} />
        </View>
      )}
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {detail && <Text style={[styles.detail, { color: extra.muted }]}>{detail}</Text>}
      </View>
      {children && <View>{children}</View>}
      {onPress && <Icon name="chevron" color={extra.muted} size={18} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  text: { flex: 1 },
  title: { fontFamily: fonts.strong, fontSize: 15, lineHeight: 22 },
  detail: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
});
