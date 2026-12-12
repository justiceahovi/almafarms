import { Badge } from '@/components/badge';
import { LoadState } from '@/components/load-state';
import { Row } from '@/components/row';
import { Body, Button, Card, Heading, Screen, Title } from '@/components/ui';
import { formatDay } from '@/lib/input';
import { TICKET_TEXT } from '@/lib/support';
import { useLoad } from '@/lib/use-load';
import { TICKET_KIND_LABELS, type Ticket, ticketNumber } from '@almafarms/shared';
import { useRouter } from 'expo-router';

export default function SupportScreen() {
  const router = useRouter();
  const { data, error, reload } = useLoad<Ticket[]>('me/support');
  return (
    <Screen onRefresh={reload}>
      <Title>Help</Title>
      <Body muted>Ask us anything, or tell us when something went wrong. We answer here.</Body>
      <Button
        label="Write to us"
        onPress={() => {
          router.push('/support/new');
        }}
      />
      {!data && <LoadState error={error} retry={reload} />}
      {data && data.length > 0 && (
        <Card>
          <Heading>Your questions and complaints</Heading>
          {data.map(({ id, number, kind, subject, status, createdAt }) => (
            <Row
              key={id}
              title={subject}
              detail={`${TICKET_KIND_LABELS[kind]} ${ticketNumber(number)}, ${formatDay(createdAt)}`}
              status={TICKET_TEXT[status].label}
              onPress={() => {
                router.push({ pathname: '/support/[id]', params: { id } });
              }}
            >
              <Badge tone={TICKET_TEXT[status].tone}>{TICKET_TEXT[status].label}</Badge>
            </Row>
          ))}
        </Card>
      )}
    </Screen>
  );
}
