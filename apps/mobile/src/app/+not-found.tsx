import { PlaceholderScreen } from '@/components/placeholder-screen';
import { Stack } from 'expo-router';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <PlaceholderScreen message="This screen does not exist." />
    </>
  );
}
