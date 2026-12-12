import { CodeNotes } from '@/components/code-notes';
import { Body, Button, CodeField, Field, Notice, Screen, Title } from '@/components/ui';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import { type CodeSent, passwordResetRequestSchema, passwordResetSchema } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { busy, error, fields, submit } = useSubmit();
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);

  const sendCode = () =>
    submit(async () => {
      const body = check(passwordResetRequestSchema, { phone });
      setSent(await session.send<CodeSent>('auth/password-reset', { body }));
    });

  const reset = (challengeId: string) =>
    submit(async () => {
      const body = check(passwordResetSchema, { challengeId, code, password });
      await session.send('auth/password-reset/confirm', { body });
      setDone(true);
    });

  if (done) {
    return (
      <Screen>
        <Title>Password changed</Title>
        <Body>You were signed out on all devices. Sign in with your new password.</Body>
        <Button
          label="Sign in"
          onPress={() => {
            router.back();
          }}
        />
      </Screen>
    );
  }

  if (sent) {
    return (
      <Screen>
        <Title>Enter your code</Title>
        <CodeNotes sent={sent} phone={phone} certain={false} />
        <CodeField value={code} onChangeText={setCode} error={fields.code} />
        <Field
          label="New password"
          value={password}
          onChangeText={setPassword}
          error={fields.password}
          hint="At least 10 characters. A few words together work well."
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
        />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button label="Save password" busy={busy} onPress={() => void reset(sent.challengeId)} />
        <Button label="Send a new code" kind="link" busy={busy} onPress={() => void sendCode()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title>Reset password</Title>
      <Body>Enter your phone number and we will send you a code.</Body>
      <Field
        label="Phone number"
        value={phone}
        onChangeText={setPhone}
        error={fields.phone}
        placeholder="024 555 0142"
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Send me a code" busy={busy} onPress={() => void sendCode()} />
    </Screen>
  );
}
