import { fonts, useAppTheme } from '@/lib/theme';
import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './icon';

/** How much of a page the floating tab bar covers. */
export const TAB_BAR_HEIGHT = 64;

interface ScreenProps {
  header?: ReactNode;
  /** On a tab: no title bar above, and the floating tab bar below. */
  tab?: boolean;
  /** Pulling the page down loads it again. */
  onRefresh?: () => Promise<unknown>;
  children: ReactNode;
}

/** A scrolling page that stays above the keyboard. */
export function Screen({ header, tab = false, onRefresh, children }: ScreenProps) {
  const { top, bottom } = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    void onRefresh?.().finally(() => {
      setRefreshing(false);
    });
  };
  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        refreshControl={
          onRefresh && (
            <RefreshControl refreshing={refreshing} onRefresh={refresh} progressViewOffset={top} />
          )
        }
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.grow}
      >
        {header}
        <View
          style={[
            styles.page,
            { paddingBottom: bottom + 24 },
            tab && { paddingTop: top + 16, paddingBottom: bottom + TAB_BAR_HEIGHT + 40 },
          ]}
        >
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
      {children}
    </Text>
  );
}

/** A heading inside a page or card. */
export function Heading({ children }: { children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>
      {children}
    </Text>
  );
}

export function Card({ style, ...props }: ViewProps) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, style]}
      {...props}
    />
  );
}

export function Body({ muted, children }: { muted?: boolean; children: ReactNode }) {
  const { colors, extra } = useAppTheme();
  return (
    <Text style={[styles.body, { color: muted ? extra.muted : colors.text }]}>{children}</Text>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  error?: string | undefined;
  hint?: string;
  /** Fixed text before the input, such as a currency. */
  prefix?: string;
  appearance?: 'auth';
}

export function Field({
  label,
  error,
  hint,
  prefix,
  appearance,
  secureTextEntry,
  ...input
}: FieldProps) {
  const { colors, extra } = useAppTheme();
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  const auth = appearance === 'auth';
  const ink = auth ? '#073f29' : colors.text;
  const invalid = auth ? '#a22820' : extra.badText;
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: ink }, auth && { fontSize: 16 }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: auth ? 'transparent' : colors.card,
            borderColor: error ? invalid : auth ? (focused ? ink : '#879889') : extra.fieldBorder,
          },
          auth && { borderRadius: 13 },
          auth &&
            focused &&
            Platform.OS === 'web' && {
              outlineWidth: 2,
              outlineColor: error ? invalid : ink,
              outlineOffset: 2,
              outlineStyle: 'solid',
            },
        ]}
      >
        {prefix && <Text style={[styles.prefix, { color: extra.muted }]}>{prefix}</Text>}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={auth ? '#637869' : extra.muted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          secureTextEntry={secureTextEntry && !shown}
          style={[
            styles.input,
            input.multiline && styles.multiline,
            { color: ink },
            auth &&
              Platform.OS === 'web' && {
                outlineWidth: 0,
                outlineStyle: 'solid',
                outlineColor: 'transparent',
              },
          ]}
          {...input}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
            onPress={() => {
              setShown(!shown);
            }}
            style={styles.reveal}
          >
            {auth ? (
              <Icon name={shown ? 'eyeOff' : 'eye'} color={ink} size={25} />
            ) : (
              <Text style={[styles.label, { color: colors.primary }]}>
                {shown ? 'Hide' : 'Show'}
              </Text>
            )}
          </Pressable>
        )}
      </View>
      {(error ?? hint) && (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.small, { color: error ? invalid : auth ? '#395841' : extra.muted }]}
        >
          {error ?? hint}
        </Text>
      )}
    </View>
  );
}

export function CodeField(props: Omit<FieldProps, 'label'> & { label?: string }) {
  return (
    <Field
      label="6-digit code"
      keyboardType="number-pad"
      autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
      textContentType="oneTimeCode"
      maxLength={6}
      {...props}
    />
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  busy?: boolean;
  kind?: 'primary' | 'secondary' | 'link';
}

export function Button({ label, onPress, busy = false, kind = 'primary' }: ButtonProps) {
  const { colors, extra } = useAppTheme();
  const color = { primary: extra.ctaText, secondary: colors.text, link: colors.primary }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && { backgroundColor: extra.cta },
        kind === 'secondary' && {
          backgroundColor: colors.card,
          borderColor: extra.fieldBorder,
          borderWidth: 1,
        },
        { opacity: pressed || busy ? 0.7 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={[styles.buttonLabel, { color }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Notice({ tone, children }: { tone: 'bad' | 'warn' | 'good'; children: ReactNode }) {
  const { extra } = useAppTheme();
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, { backgroundColor: extra[`${tone}Fill`] }]}
    >
      <Text style={[styles.body, { color: extra[`${tone}Text`] }]}>{children}</Text>
    </View>
  );
}

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | undefined;
  children: string;
}

export function Checkbox({ checked, onChange, error, children }: CheckboxProps) {
  const { colors, extra } = useAppTheme();
  return (
    <View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={children}
        aria-checked={checked}
        onPress={() => {
          onChange(!checked);
        }}
        style={styles.checkRow}
      >
        <View
          style={[
            styles.box,
            { borderColor: error ? extra.badText : extra.fieldBorder },
            checked && { backgroundColor: extra.cta, borderColor: extra.cta },
          ]}
        >
          {checked && <Icon name="check" color={extra.ctaText} size={16} stroke={2.5} />}
        </View>
        <Text style={[styles.small, styles.fill, { color: colors.text }]}>{children}</Text>
      </Pressable>
      {error && <Text style={[styles.small, { color: extra.badText }]}>{error}</Text>}
    </View>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: T | null;
  onChange: (value: T) => void;
  error?: string | undefined;
}

/** Pick one of a few. */
export function Choice<T extends string>(props: ChoiceProps<T>) {
  const { label, options, labels, value, onChange, error } = props;
  const { colors, extra } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.choices}>
        {options.map((option) => {
          const checked = option === value;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              aria-checked={checked}
              onPress={() => {
                onChange(option);
              }}
              style={[
                styles.choice,
                { backgroundColor: colors.card, borderColor: extra.fieldBorder },
                checked && { backgroundColor: extra.cta, borderColor: extra.cta },
              ]}
            >
              <Text style={[styles.label, { color: checked ? extra.ctaText : colors.text }]}>
                {labels[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error && <Text style={[styles.small, { color: extra.badText }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 20, gap: 16 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, letterSpacing: -0.8 },
  heading: { fontFamily: fonts.display, fontSize: 17, lineHeight: 24, letterSpacing: -0.2 },
  card: {
    gap: 12,
    padding: 18,
    borderWidth: 1,
    borderRadius: 20,
    boxShadow: '0 1px 2px rgba(17, 24, 39, 0.04)',
  },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20 },
  field: { gap: 6 },
  inputRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 16,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  multiline: { minHeight: 132, paddingVertical: 14, lineHeight: 22, textAlignVertical: 'top' },
  prefix: { paddingLeft: 16, fontFamily: fonts.strong, fontSize: 16 },
  reveal: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  button: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 999,
  },
  buttonLabel: { fontFamily: fonts.strong, fontSize: 16, textAlign: 'center' },
  notice: { padding: 16, borderRadius: 16 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 999,
  },
  checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 8,
  },
});
