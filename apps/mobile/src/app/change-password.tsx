import { Body, Button, Field, Notice, Screen, Title } from '@/components/ui';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import { passwordChangeSchema } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { busy, error, fields, submit } = useSubmit();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const save = () =>
    submit(async () => {
      const body = check(passwordChangeSchema, { currentPassword, newPassword });
      await session.request('auth/password', { body });
      router.back();
    });

  return (
    <Screen>
      <Title>Change password</Title>
      <Field
        label="Current password"
        value={currentPassword}
        onChangeText={setCurrentPassword}
        error={fields.currentPassword}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
      />
      <Field
        label="New password"
        value={newPassword}
        onChangeText={setNewPassword}
        error={fields.newPassword}
        hint="At least 10 characters. A few words together work well."
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
      />
      <Body muted>Your other devices are signed out when you save.</Body>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Save" busy={busy} onPress={() => void save()} />
    </Screen>
  );
}
