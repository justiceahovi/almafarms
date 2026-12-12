import { CodeNotes } from '@/components/code-notes';
import { Body, Button, Checkbox, CodeField, Field, Notice, Screen, Title } from '@/components/ui';
import { offerBiometrics } from '@/lib/biometrics';
import { session } from '@/lib/session';
import { fonts, navy } from '@/lib/theme';
import { check, useSubmit } from '@/lib/use-submit';
import {
  type CodeSent,
  type SessionTokens,
  signUpSchema,
  verifyCodeSchema,
} from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function WelcomeScreen() {
  const router = useRouter();
  const { busy, error, fields, submit } = useSubmit();
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState('');

  const sendCode = () =>
    submit(async () => {
      const acceptTerms = accepted as true;
      const body = check(signUpSchema, { phone, email, password, acceptTerms });
      setSent(await session.send<CodeSent>('auth/sign-up', { body }));
      setCode('');
    });

  const verify = (challengeId: string) =>
    submit(async () => {
      const body = check(verifyCodeSchema, { challengeId, code });
      await session.start(await session.send<SessionTokens>('auth/sign-up/verify', { body }));
      void offerBiometrics();
    });

  if (sent) {
    return (
      <Screen header={<Banner />}>
        <Title>Enter your code</Title>
        <CodeNotes sent={sent} phone={phone} certain />
        <CodeField value={code} onChangeText={setCode} error={fields.code} autoFocus />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button
          label="Create my account"
          busy={busy}
          onPress={() => void verify(sent.challengeId)}
        />
        <Button label="Send a new code" kind="link" busy={busy} onPress={() => void sendCode()} />
        <Button
          label="Change my details"
          kind="link"
          onPress={() => {
            setSent(null);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen header={<Banner />}>
      <Title>Create your account</Title>
      <Field
        label="Phone number"
        value={phone}
        onChangeText={setPhone}
        error={fields.phone}
        hint="We send a code to this number by SMS"
        placeholder="024 555 0142"
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={fields.email}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={fields.password}
        hint="At least 10 characters. A few words together work well."
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
      />
      <Checkbox checked={accepted} onChange={setAccepted} error={fields.acceptTerms}>
        I agree to the terms and privacy notice, and understand that investing carries risk.
      </Checkbox>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Send me a code" busy={busy} onPress={() => void sendCode()} />
      <Button
        label="I already have an account"
        kind="link"
        onPress={() => {
          router.push('/sign-in');
        }}
      />
      <Body muted>Almafarms is a service of AlmaCarmen.</Body>
    </Screen>
  );
}

function Banner() {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.banner, { paddingTop: top + 32 }]}>
      <StatusBar style="light" />
      <Text style={styles.headline}>Invest in Ghana’s farms with Almafarms</Text>
      <Text style={styles.tagline}>
        Back maize, sorghum, soybean and yam fields. Your money and reports in one place.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { alignItems: 'center', gap: 12, padding: 28, backgroundColor: navy.fill },
  headline: {
    maxWidth: 464,
    color: navy.text,
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  tagline: {
    maxWidth: 464,
    color: navy.muted,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
