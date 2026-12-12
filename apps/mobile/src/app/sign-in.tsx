import { Button, Field, Notice, Screen, Title } from '@/components/ui';
import { offerBiometrics } from '@/lib/biometrics';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import { type SessionTokens, investorSignInSchema } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function SignInScreen() {
  const router = useRouter();
  const { busy, error, fields, submit } = useSubmit();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  const signIn = () =>
    submit(async () => {
      const body = check(investorSignInSchema, { phone, password });
      await session.start(await session.send<SessionTokens>('auth/sign-in', { body }));
      void offerBiometrics();
    });

  return (
    <Screen>
      <Title>Sign in</Title>
      <Field
        label="Phone number"
        value={phone}
        onChangeText={setPhone}
        error={fields.phone}
        placeholder="024 555 0142"
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={fields.password}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        onSubmitEditing={() => void signIn()}
      />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Sign in" busy={busy} onPress={() => void signIn()} />
      <Button
        label="I forgot my password"
        kind="link"
        onPress={() => {
          router.push('/reset-password');
        }}
      />
    </Screen>
  );
}
