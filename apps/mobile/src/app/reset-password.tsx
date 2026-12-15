import {
  AuthAction,
  AuthCodeNote,
  AuthScreen,
  AuthSubmit,
  authStyles,
  useCompactAuthLayout,
} from '@/components/auth';
import { CodeField, Field } from '@/components/ui';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import { type CodeSent, passwordResetRequestSchema, passwordResetSchema } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const compact = useCompactAuthLayout();
  const { busy, error, fields, submit, clearError } = useSubmit();
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [resent, setResent] = useState(false);

  const signIn = () => router.dismissTo('/sign-in');
  const changePhone = () => {
    if (busy) return;
    clearError();
    setCode('');
    setPassword('');
    setSent(null);
  };

  const sendCode = () =>
    submit(async () => {
      const body = check(passwordResetRequestSchema, { phone });
      setSent(await session.send<CodeSent>('auth/password-reset', { body }));
      setResent(sent !== null);
      setCode('');
    });

  const reset = (challengeId: string) =>
    submit(async () => {
      const body = check(passwordResetSchema, { challengeId, code, password });
      await session.send('auth/password-reset/confirm', { body });
      setCode('');
      setPassword('');
      setSent(null);
      setDone(true);
    });

  const feedback = error && (
    <Text accessibilityRole="alert" style={authStyles.error}>
      {error}
    </Text>
  );

  if (done) {
    return (
      <AuthScreen key="changed" mode="changed" onBack={signIn}>
        <View style={{ gap: 24 }}>
          <Text style={authStyles.description} accessibilityLiveRegion="polite">
            You’ve been signed out on all devices. Sign in with your new password.
          </Text>
          <AuthSubmit label="Sign in" onPress={signIn} />
        </View>
      </AuthScreen>
    );
  }

  if (sent) {
    return (
      <AuthScreen key="reset" mode="reset" onBack={changePhone}>
        <View style={authStyles.verification}>
          <AuthCodeNote sent={sent}>
            If {phone} is linked to an account, {resent ? 'a new code' : 'a code'} is on its way.
          </AuthCodeNote>
          <CodeField
            appearance="auth"
            value={code}
            onChangeText={(value) => {
              setCode(value);
              clearError('code');
            }}
            error={fields.code}
            autoFocus
          />
          <Field
            appearance="auth"
            label="New password"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              clearError('password');
            }}
            error={fields.password}
            placeholder="At least 10 characters"
            accessibilityHint={fields.password ?? 'At least 10 characters'}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            returnKeyType="go"
            onSubmitEditing={() => void reset(sent.challengeId)}
          />
          {feedback}
          <AuthSubmit
            label="Save password"
            busy={busy}
            onPress={() => void reset(sent.challengeId)}
          />
        </View>
        <AuthAction label="Send a new code" busy={busy} onPress={() => void sendCode()} />
        <AuthAction label="Change phone number" busy={busy} onPress={changePhone} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen mode="forgot" onBack={signIn}>
      <View style={{ gap: compact ? 18 : 26, marginBottom: 12 }}>
        <Text style={authStyles.description}>
          We’ll text a reset code to the phone number linked to your account.
        </Text>
        <Field
          appearance="auth"
          label="Phone number"
          value={phone}
          onChangeText={(value) => {
            setPhone(value);
            clearError('phone');
          }}
          error={fields.phone}
          placeholder="024 555 0142"
          keyboardType="phone-pad"
          autoComplete="tel"
          returnKeyType="go"
          onSubmitEditing={() => void sendCode()}
        />
        {feedback}
        <AuthSubmit label="Send reset code" busy={busy} onPress={() => void sendCode()} />
      </View>
      <AuthAction label="Back to sign in" busy={busy} onPress={signIn} />
    </AuthScreen>
  );
}
