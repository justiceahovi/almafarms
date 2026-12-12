import { brand, fonts, useAppTheme } from '@/lib/theme';
import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

/** A scrolling page that stays above the keyboard. */
export function Screen({ header, children }: { header?: ReactNode; children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.grow}
      >
        {header}
        <View style={styles.page}>{children}</View>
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
}

export function Field({ label, error, hint, secureTextEntry, ...input }: FieldProps) {
  const { colors, extra } = useAppTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          { backgroundColor: colors.card, borderColor: error ? extra.badText : extra.fieldBorder },
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={extra.muted}
          secureTextEntry={secureTextEntry && !shown}
          style={[styles.input, { color: colors.text }]}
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
            <Text style={[styles.label, { color: colors.primary }]}>{shown ? 'Hide' : 'Show'}</Text>
          </Pressable>
        )}
      </View>
      {(error ?? hint) && (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.small, { color: error ? extra.badText : extra.muted }]}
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
  const { colors } = useAppTheme();
  const color = kind === 'primary' ? '#ffffff' : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && { backgroundColor: brand.fill },
        kind === 'secondary' && { borderColor: colors.primary, borderWidth: 1.5 },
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

export function Notice({ tone, children }: { tone: 'bad' | 'warn'; children: ReactNode }) {
  const { extra } = useAppTheme();
  const [text, fill] =
    tone === 'bad' ? [extra.badText, extra.badFill] : [extra.warnText, extra.warnFill];
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: fill }]}>
      <Text style={[styles.body, { color: text }]}>{children}</Text>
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
            checked && { backgroundColor: brand.fill, borderColor: brand.fill },
          ]}
        >
          {checked && <Text style={styles.tick}>✓</Text>}
        </View>
        <Text style={[styles.small, styles.fill, { color: colors.text }]}>{children}</Text>
      </Pressable>
      {error && <Text style={[styles.small, { color: extra.badText }]}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 24, gap: 16 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.strong, fontSize: 14, lineHeight: 20 },
  field: { gap: 6 },
  inputRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 10,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 14,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  reveal: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  buttonLabel: { fontFamily: fonts.strong, fontSize: 16, textAlign: 'center' },
  notice: { padding: 14, borderRadius: 10 },
  checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 6,
  },
  tick: { color: '#ffffff', fontSize: 15, lineHeight: 18, fontWeight: '700' },
});
