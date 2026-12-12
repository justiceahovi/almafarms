import { Badge } from '@/components/badge';
import { LoadState } from '@/components/load-state';
import { Body, Button, Card, Field, Heading, Notice, Screen, Title } from '@/components/ui';
import { session } from '@/lib/session';
import { TICKET_TEXT } from '@/lib/support';
import { useLoad } from '@/lib/use-load';
import { check, useSubmit } from '@/lib/use-submit';
import {
  TICKET_KIND_LABELS,
  type TicketDetail,
  ticketMessageSchema,
  ticketNumber,
} from '@almafarms/shared';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

export default function TicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `me/support/${encodeURIComponent(id)}`;
  const { data, error: loadError, reload, replace } = useLoad<TicketDetail>(path);
  const { busy, error, fields, submit } = useSubmit();
  const [text, setText] = useState('');

  const send = () =>
    submit(async () => {
      const body = check(ticketMessageSchema, { body: text });
      replace(await session.request<TicketDetail>(`${path}/messages`, { body }));
      setText('');
    });

  if (!data) {
    return (
      <Screen>
        <LoadState error={loadError} retry={reload} />
      </Screen>
    );
  }
  const status = TICKET_TEXT[data.status];
  return (
    <Screen onRefresh={reload}>
      <Title>{data.subject}</Title>
      <Body muted>
        {TICKET_KIND_LABELS[data.kind]} {ticketNumber(data.number)}
      </Body>
      <Badge tone={status.tone}>{status.label}</Badge>
      {data.messages.map((message) => (
        <Card key={message.id}>
          <Heading>{message.fromStaff ? 'Almafarms' : 'You'}</Heading>
          <Body>{message.body}</Body>
          <Body muted>{new Date(message.at).toLocaleString()}</Body>
        </Card>
      ))}
      <Field
        label={data.status === 'closed' ? 'Write again, which opens it' : 'Write back'}
        value={text}
        onChangeText={setText}
        error={fields.body}
        maxLength={5_000}
        multiline
      />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Send" kind="secondary" busy={busy} onPress={() => void send()} />
    </Screen>
  );
}
