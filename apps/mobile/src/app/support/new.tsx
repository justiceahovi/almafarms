import { Body, Button, Choice, Field, Notice, Screen, Title } from '@/components/ui';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import {
  TICKET_KINDS,
  TICKET_KIND_LABELS,
  type TicketDetail,
  type TicketKind,
  newTicketSchema,
} from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function NewTicketScreen() {
  const router = useRouter();
  const { busy, error, fields, submit } = useSubmit();
  const [kind, setKind] = useState<TicketKind>('question');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');

  const send = () =>
    submit(async () => {
      const body = check(newTicketSchema, { kind, subject, body: text });
      const { id } = await session.request<TicketDetail>('me/support', { body });
      router.replace({ pathname: '/support/[id]', params: { id } });
    });

  return (
    <Screen>
      <Title>Write to us</Title>
      <Choice
        label="What is it?"
        options={TICKET_KINDS}
        labels={TICKET_KIND_LABELS}
        value={kind}
        onChange={setKind}
        error={fields.kind}
      />
      <Field
        label="What is it about?"
        value={subject}
        onChangeText={setSubject}
        error={fields.subject}
        maxLength={120}
      />
      <Field
        label="Your message"
        value={text}
        onChangeText={setText}
        error={fields.body}
        maxLength={5_000}
        multiline
      />
      <Body muted>Never write your password or a code here. We will not ask for them.</Body>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Send" busy={busy} onPress={() => void send()} />
    </Screen>
  );
}
