import { ActivityIndicator } from 'react-native';
import { Button, Notice } from './ui';

/** Shown until the data arrives. */
export function LoadState({ error, retry }: { error: string | undefined; retry: () => unknown }) {
  if (!error) return <ActivityIndicator accessibilityLabel="Loading" />;
  return (
    <>
      <Notice tone="bad">{error}</Notice>
      <Button label="Try again" kind="secondary" onPress={() => void retry()} />
    </>
  );
}
