import { type Counts, orderItems, orderTotal } from '@/lib/invest';
import { session } from '@/lib/session';
import { check, useSubmit } from '@/lib/use-submit';
import {
  type CodeSent,
  type PlanTerms,
  formatGhs,
  orderSchema,
  sameName,
  verifyCodeSchema,
} from '@almafarms/shared';
import { useState } from 'react';
import { CodeNotes } from './code-notes';
import { TermsCard } from './terms-card';
import {
  Body,
  Button,
  Card,
  Checkbox,
  CodeField,
  Field,
  Heading,
  Notice,
  Screen,
  Title,
} from './ui';

interface SignOrderProps {
  /** As shown to the investor. The server refuses to sign any other version. */
  plans: PlanTerms[];
  counts: Counts;
  fullName: string;
  onBack: () => void;
  /** With the amount that was invested. */
  onDone: (amount: string) => void;
}

/** Read the terms, accept them, type your name, then confirm with a code. */
export function SignOrder({ plans, counts, fullName, onBack, onDone }: SignOrderProps) {
  const { busy, error, fields, submit } = useSubmit();
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const [signedName, setSignedName] = useState('');
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState('');
  const amount = formatGhs(orderTotal(plans, counts));
  const allAccepted = plans.every(({ id }) => accepted[id]);
  const nameError =
    tried && !sameName(signedName, fullName) ? `Type your name as ${fullName}` : undefined;

  const sendCode = () => {
    setTried(true);
    if (!allAccepted || !sameName(signedName, fullName)) return;
    void submit(async () => {
      const body = check(orderSchema, { items: orderItems(plans, counts), signedName });
      setSent(await session.request<CodeSent>('me/investments/code', { body }));
      setCode('');
    });
  };
  const sign = (challengeId: string) =>
    submit(async () => {
      const body = check(verifyCodeSchema, { challengeId, code });
      await session.request('me/investments', { body });
      onDone(amount);
    });

  if (sent) {
    return (
      <Screen key="code">
        <Title>Enter your code to sign</Title>
        <Body>The code signs your agreements and takes {amount} from your balance.</Body>
        <CodeNotes sent={sent} phone="your phone" certain />
        <CodeField value={code} onChangeText={setCode} error={fields.code} />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button
          label={`Sign and invest ${amount}`}
          busy={busy}
          onPress={() => void sign(sent.challengeId)}
        />
        <Button label="Send a new code" kind="link" busy={busy} onPress={sendCode} />
        <Button label="Go back" kind="link" busy={busy} onPress={onBack} />
      </Screen>
    );
  }

  return (
    <Screen key="sign">
      <Title>Read and sign</Title>
      <Card>
        <Heading>You invest {amount}</Heading>
        {plans.map(({ id, name, amountPesewas }) => (
          <Body key={id}>
            {counts[id]} x {name}, {formatGhs(amountPesewas)} each
          </Body>
        ))}
      </Card>
      {plans.map((plan) => (
        <TermsCard key={plan.id} plan={plan} />
      ))}
      <Card>
        <Heading>Your signature</Heading>
        {plans.map(({ id, name }) => (
          <Checkbox
            key={id}
            checked={accepted[id] ?? false}
            error={tried && !accepted[id] ? 'Read and accept this to continue' : undefined}
            onChange={(checked) => {
              setAccepted({ ...accepted, [id]: checked });
            }}
          >
            {`I have read and accept the terms and the risks of the ${name} plan`}
          </Checkbox>
        ))}
        <Field
          label="Type your full name to sign"
          value={signedName}
          onChangeText={setSignedName}
          error={nameError ?? fields.signedName}
          hint={fullName}
          autoCapitalize="words"
          autoCorrect={false}
        />
      </Card>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Send me a code to sign" busy={busy} onPress={sendCode} />
      <Button label="Change my plans" kind="link" busy={busy} onPress={onBack} />
    </Screen>
  );
}
