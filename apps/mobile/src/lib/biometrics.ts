import * as LocalAuthentication from 'expo-local-authentication';
import { Alert, Platform } from 'react-native';
import { session } from './session';

export const BIOMETRICS_NAME =
  Platform.OS === 'ios' ? 'Face ID or Touch ID' : 'your fingerprint or face';

export async function biometricsReady(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG;
}

/** The phone's PIN does not count: families often share it. The account password does. */
export async function confirmOwner(promptMessage: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Use password',
    fallbackLabel: '',
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'strong',
  });
  return result.success;
}

/** Asked once, right after signing in. It can be changed later under Profile. */
export async function offerBiometrics(): Promise<void> {
  if (session.getState().biometrics || !(await biometricsReady())) return;
  Alert.alert('Open Almafarms faster?', `Use ${BIOMETRICS_NAME} instead of your password.`, [
    { text: 'Not now', style: 'cancel' },
    {
      text: 'Turn on',
      onPress: () => {
        void confirmOwner('Turn on for Almafarms').then((confirmed) =>
          confirmed ? session.setBiometrics(true) : undefined,
        );
      },
    },
  ]);
}
