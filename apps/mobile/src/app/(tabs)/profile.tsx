import { Badge } from '@/components/badge';
import { Row } from '@/components/row';
import { Body, Button, Card, Heading, Notice, Screen, Title } from '@/components/ui';
import { BIOMETRICS_NAME, biometricsReady, confirmOwner } from '@/lib/biometrics';
import { KYC_TEXT } from '@/lib/kyc';
import { session, useSession } from '@/lib/session';
import { useAppTheme } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import type { KycOverview } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

export default function ProfileScreen() {
  const router = useRouter();
  const { account, biometrics } = useSession();
  const { extra } = useAppTheme();
  const { data: kyc, error: loadError } = useLoad<KycOverview>('me/kyc');
  const text = kyc && KYC_TEXT[kyc.status];
  const { busy, error, submit } = useSubmit();
  const [canUseBiometrics, setCanUseBiometrics] = useState(false);

  useEffect(() => void biometricsReady().then(setCanUseBiometrics), []);

  const toggle = async (on: boolean) => {
    // Confirmed first, so someone else holding the phone cannot turn it on.
    if (!on || (await confirmOwner('Turn on for Almafarms'))) await session.setBiometrics(on);
  };

  return (
    <Screen tab>
      <Title>Profile</Title>
      <Card>
        <Heading>{kyc?.profile.fullName ?? 'Your details'}</Heading>
        <Body muted>{account?.phone}</Body>
        <Body muted>{account?.email}</Body>
        {loadError && <Notice tone="bad">{loadError}</Notice>}
        <Row
          title="Identity check"
          icon="profile"
          onPress={() => {
            router.push('/verify');
          }}
        >
          {text && <Badge tone={text.tone}>{text.label}</Badge>}
        </Row>
        {kyc?.status === 'approved' && (
          <Row
            title="Address, work and next of kin"
            icon="home"
            onPress={() => {
              router.push('/verify/details');
            }}
          />
        )}
      </Card>
      {kyc?.status === 'approved' && (
        <Card>
          <Heading>Getting paid</Heading>
          <Row
            title="Payout account"
            detail="Where we send your money"
            icon="bank"
            onPress={() => {
              router.push('/payout-account');
            }}
          />
          <Row
            title="Earnings and payouts"
            icon="activity"
            onPress={() => {
              router.push('/payouts');
            }}
          />
        </Card>
      )}
      <Card>
        <Heading>Help</Heading>
        <Row
          title="Questions and complaints"
          detail="Write to us and read our answers"
          icon="help"
          onPress={() => {
            router.push('/support');
          }}
        />
        <Row
          title="Farm reports"
          icon="file"
          onPress={() => {
            router.push('/reports');
          }}
        />
      </Card>
      <Card>
        <Heading>Security</Heading>
        {canUseBiometrics ? (
          <View style={styles.row}>
            <View style={styles.fill}>
              <Body>Open with {BIOMETRICS_NAME}</Body>
            </View>
            <Switch
              accessibilityLabel={`Open with ${BIOMETRICS_NAME}`}
              value={biometrics}
              onValueChange={(on) => void toggle(on)}
              trackColor={{ true: extra.accent }}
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
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
});
