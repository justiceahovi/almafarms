import { Body, Button, Notice, Screen, Title } from '@/components/ui';
import { BIOMETRICS_NAME, biometricsReady, confirmOwner } from '@/lib/biometrics';
import { session, useSession } from '@/lib/session';
import { brand, useAppTheme } from '@/lib/theme';
import { useSubmit } from '@/lib/use-submit';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

export default function ProfileScreen() {
  const router = useRouter();
  const { account, biometrics } = useSession();
  const { colors } = useAppTheme();
  const { busy, error, submit } = useSubmit();
  const [canUseBiometrics, setCanUseBiometrics] = useState(false);

  useEffect(() => void biometricsReady().then(setCanUseBiometrics), []);

  const toggle = async (on: boolean) => {
    // Confirmed first, so someone else holding the phone cannot turn it on.
    if (!on || (await confirmOwner('Turn on for Almafarms'))) await session.setBiometrics(on);
  };

  return (
    <Screen>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Title>Your details</Title>
        <Body>{account?.phone}</Body>
        <Body>{account?.email}</Body>
        <Body muted>Your identity check will appear here.</Body>
      </View>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Title>Security</Title>
        {canUseBiometrics ? (
          <View style={styles.row}>
            <View style={styles.fill}>
              <Body>Open with {BIOMETRICS_NAME}</Body>
            </View>
            <Switch
              accessibilityLabel={`Open with ${BIOMETRICS_NAME}`}
              value={biometrics}
              onValueChange={(on) => void toggle(on)}
              trackColor={{ true: brand.fill }}
            />
          </View>
        ) : (
          <Body muted>
            To open the app with a fingerprint or face, first set one up in your phone’s settings.
          </Body>
        )}
        <Button
          label="Change password"
          kind="secondary"
          onPress={() => {
            router.push('/change-password');
          }}
        />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button
          label="Sign out of all devices"
          kind="secondary"
          busy={busy}
          onPress={() => void submit(() => session.signOutEverywhere())}
        />
        <Button label="Sign out" busy={busy} onPress={() => void submit(() => session.signOut())} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { gap: 12, padding: 18, borderWidth: 1, borderRadius: 14 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
