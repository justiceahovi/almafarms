import {
  AuthScreen,
  AuthPrompt,
  AuthSubmit,
  authStyles,
  useCompactAuthLayout,
} from '@/components/auth';
import { Field } from '@/components/ui';
import { offerBiometrics } from '@/lib/biometrics';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import { type SessionTokens, investorSignInSchema } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function SignInScreen() {
  const router = useRouter();
  const compact = useCompactAuthLayout();
  const { busy, error, fields, submit, clearError } = useSubmit();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const signIn = () =>
    submit(async () => {
      const body = check(investorSignInSchema, { email, password });
      await session.start(await session.send<SessionTokens>('auth/sign-in', { body }));
      void offerBiometrics();
    });

  return (
    <AuthScreen mode="sign-in">
      <Field
        appearance="auth"
        label="Email"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          clearError('email');
        }}
        error={fields.email}
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        placeholder="you@example.com"
      />
      <View style={{ marginTop: compact ? 14 : 21 }}>
        <Field
          appearance="auth"
          label="Password"
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            clearError('password');
          }}
          error={fields.password}
          placeholder="••••••••"
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={() => void signIn()}
        />
      </View>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/reset-password')}
        style={({ pressed }) => [styles.forgot, pressed && authStyles.pressed]}
      >
        <Text style={authStyles.link}>Forgot password?</Text>
      </Pressable>
      {error && (
        <Text accessibilityRole="alert" style={authStyles.error}>
          {error}
        </Text>
      )}

      <View style={{ marginTop: compact ? 6 : 18 }}>
        <AuthSubmit label="Sign in" busy={busy} onPress={() => void signIn()} />
      </View>
      <AuthPrompt destination="sign-up" />
    </AuthScreen>
  );
}
const styles = StyleSheet.create({
  forgot: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-end' },
});
