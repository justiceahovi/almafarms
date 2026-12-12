import { Body, Button, Field, Notice, Screen, Title } from '@/components/ui';
import { BIOMETRICS_NAME, biometricsReady, confirmOwner } from '@/lib/biometrics';
import { session, useSession } from '@/lib/session';
import { useSubmit } from '@/lib/use-submit';
import { useCallback, useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View } from 'react-native';

export default function UnlockScreen() {
  const { account, biometrics } = useSession();
  const { top } = useSafeAreaInsets();
  const { busy, error, submit } = useSubmit();
  const [password, setPassword] = useState('');

  const askPhone = useCallback(async () => {
    if ((await biometricsReady()) && (await confirmOwner('Open Almafarms'))) session.open();
  }, []);

  // Asks straight away. Cancelling leaves the password field.
  useEffect(() => {
    if (biometrics) void askPhone();
  }, [biometrics, askPhone]);

  return (
    <Screen header={<View style={{ height: top + 24 }} />}>
      <Title>Welcome back</Title>
      <Body muted>{`Enter the password for ${account?.phone ?? 'your account'}.`}</Body>
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        onSubmitEditing={() => void submit(() => session.openWithPassword(password))}
      />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button
        label="Open"
        busy={busy}
        onPress={() => void submit(() => session.openWithPassword(password))}
      />
      {biometrics && (
        <Button label={`Use ${BIOMETRICS_NAME}`} kind="secondary" onPress={() => void askPhone()} />
      )}
      <Button
        label="Sign out, or use another account"
        kind="link"
        busy={busy}
        onPress={() => void submit(() => session.signOut())}
      />
    </Screen>
  );
}
