import {
  AuthAction,
  AuthCodeNote,
  AuthScreen,
  AuthPrompt,
  AuthSubmit,
  authStyles,
  useCompactAuthLayout,
} from '@/components/auth';
import { CodeField, Field } from '@/components/ui';
import { offerBiometrics } from '@/lib/biometrics';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import {
  type CodeSent,
  type SessionTokens,
  signUpSchema,
  verifyCodeSchema,
} from '@almafarms/shared';
import { useState } from 'react';
import { Text, View } from 'react-native';

export default function SignUpScreen() {
  const compact = useCompactAuthLayout('sign-up');
  const { busy, error, fields, submit, clearError } = useSubmit();
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState('');

  const sendCode = () =>
    submit(async () => {
      const body = check(signUpSchema, { phone, email, password });
      setSent(await session.send<CodeSent>('auth/sign-up', { body }));
      setCode('');
    });

  const verify = (challengeId: string) =>
    submit(async () => {
      const body = check(verifyCodeSchema, { challengeId, code });
      await session.start(await session.send<SessionTokens>('auth/sign-up/verify', { body }));
      void offerBiometrics();
    });

  const changeDetails = () => {
    if (busy) return;
    clearError();
    setSent(null);
    setCode('');
  };

  const feedback = error && (
    <Text accessibilityRole="alert" style={authStyles.error}>
      {error}
    </Text>
  );

  if (sent) {
    return (
      <AuthScreen key="verify" mode="verify" onBack={changeDetails}>
        <View style={authStyles.verification}>
          <AuthCodeNote sent={sent}>We sent a code to {phone}.</AuthCodeNote>
          <CodeField
            appearance="auth"
            value={code}
            onChangeText={(value) => {
              setCode(value);
              clearError('code');
            }}
            error={fields.code}
            autoFocus
            returnKeyType="go"
            onSubmitEditing={() => void verify(sent.challengeId)}
          />
          {feedback}
          <AuthSubmit
            label="Create my account"
            busy={busy}
            onPress={() => void verify(sent.challengeId)}
          />
        </View>
        <AuthAction label="Send a new code" busy={busy} onPress={() => void sendCode()} />
        <AuthAction label="Change my details" busy={busy} onPress={changeDetails} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen mode="sign-up">
      <View style={{ gap: compact ? 12 : 16 }}>
        <Field
          appearance="auth"
          label="Phone number"
          value={phone}
          onChangeText={(value) => {
            setPhone(value);
            clearError('phone');
          }}
          error={fields.phone}
          hint="We’ll text you a verification code."
          placeholder="024 555 0142"
          keyboardType="phone-pad"
          autoComplete="tel"
        />
        <Field
          appearance="auth"
          label="Email"
          value={email}
          onChangeText={(value) => {
            setEmail(value);
            clearError('email');
          }}
          error={fields.email}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
        />
        <Field
          appearance="auth"
          label="Password"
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
        />
        {feedback}
        <View style={{ marginTop: compact ? 0 : 8 }}>
          <AuthSubmit label="Sign up" busy={busy} onPress={() => void sendCode()} />
        </View>
      </View>
      <AuthPrompt destination="sign-in" />
    </AuthScreen>
  );
}
