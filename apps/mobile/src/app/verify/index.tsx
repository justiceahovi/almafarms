import { Badge } from '@/components/badge';
import { LoadState } from '@/components/load-state';
import { ReferenceCard } from '@/components/reference-card';
import { Row } from '@/components/row';
import { Body, Button, Card, Checkbox, Field, Notice, Screen, Title } from '@/components/ui';
import { KYC_TEXT, stepsDone } from '@/lib/kyc';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import { check, useSubmit } from '@/lib/use-submit';
import { type KycOverview, submitKycSchema } from '@almafarms/shared';
import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';

export default function VerifyScreen() {
  const router = useRouter();
  const { data: kyc, error, reload, replace } = useLoad<KycOverview>('me/kyc');
  if (!kyc) {
    return (
      <Screen>
        <Title>Verify your identity</Title>
        <LoadState error={error} retry={reload} />
      </Screen>
    );
  }

  const { status, reason, depositReference, ghanaCardMasked } = kyc;
  const text = KYC_TEXT[status];
  const sent = status === 'pending' || status === 'approved';
  const done = stepsDone(kyc);
  const open = (href: Href) =>
    sent
      ? undefined
      : () => {
          router.push(href);
        };

  return (
    <Screen onRefresh={reload}>
      <Title>{status === 'approved' ? 'You are verified' : 'Verify your identity'}</Title>
      <Badge tone={text.tone}>{text.label}</Badge>
      {reason && <Notice tone={text.tone}>{reason}</Notice>}
      <Body muted>{text.message}</Body>
      {depositReference && <ReferenceCard reference={depositReference} />}
      <Card>
        <Row
          title="Personal details"
          detail="Name, address and next of kin"
          icon="profile"
          done={done.details}
          onPress={open('/verify/details')}
        />
        <Row
          title="Income"
          detail="What you earn and where it comes from"
          icon="activity"
          done={done.income}
          onPress={open('/verify/income')}
        />
        <Row
          title="Photos"
          detail="Ghana Card and a selfie"
          icon="camera"
          done={done.photos}
          onPress={open('/verify/photos')}
        />
        <Row
          title="Review by our team"
          detail={sent && ghanaCardMasked ? `Ghana Card ${ghanaCardMasked}` : 'After you send it'}
          icon="file"
          done={status === 'approved'}
        />
      </Card>
      {!sent &&
        (done.details && done.income && done.photos ? (
          <SendForm onSent={replace} />
        ) : (
          <Body muted>Finish the first three steps to send your details.</Body>
        ))}
    </Screen>
  );
}

function SendForm({ onSent }: { onSent: (kyc: KycOverview) => void }) {
  const { busy, error, fields, submit } = useSubmit();
  const [ghanaCardNumber, setGhanaCardNumber] = useState('');
  const [consent, setConsent] = useState(false);

  const send = () =>
    submit(async () => {
      // The form accepts an unticked box, which the rules then refuse with a message.
      const body = check(submitKycSchema, { ghanaCardNumber, consent: consent as true });
      onSent(await session.request<KycOverview>('me/kyc/submit', { body }));
    });

  return (
    <Card>
      <Field
        label="Ghana Card number"
        value={ghanaCardNumber}
        onChangeText={setGhanaCardNumber}
        error={fields.ghanaCardNumber}
        hint="On the front of your card"
        placeholder="GHA-000000000-0"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={20}
      />
      <Checkbox checked={consent} onChange={setConsent} error={fields.consent}>
        I agree that Almafarms and its identity provider check my Ghana Card and compare it with my
        selfie.
      </Checkbox>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Send for review" busy={busy} onPress={() => void send()} />
      <Body muted>
        Your photos are encrypted. Only the staff who check identities can open them.
      </Body>
    </Card>
  );
}
