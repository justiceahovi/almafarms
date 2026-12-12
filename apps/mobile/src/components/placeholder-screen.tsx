import { Body, Card, Screen, Title } from './ui';

/** A tab whose content comes in a later phase. */
export function PlaceholderScreen({ title, message }: { title: string; message: string }) {
  return (
    <Screen tab>
      <Title>{title}</Title>
      <Card>
        <Body muted>{message}</Body>
      </Card>
    </Screen>
  );
}
