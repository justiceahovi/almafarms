import { Badge } from '@/components/badge';
import { CodeNotes } from '@/components/code-notes';
import { LoadState } from '@/components/load-state';
import { Row } from '@/components/row';
import {
  Body,
  Button,
  Card,
  Choice,
  CodeField,
  Field,
  Heading,
  Notice,
  Screen,
  Title,
} from '@/components/ui';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import { check, useSubmit } from '@/lib/use-submit';
import {
  type CodeSent,
  MOMO_NETWORKS,
  type MyPayouts,
  type PayoutAccount,
  payoutAccountSchema,
  verifyCodeSchema,
} from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

type Network = (typeof MOMO_NETWORKS)[number];

const TYPES = ['momo', 'bank'] as const;
const TYPE_LABELS = { momo: 'Mobile Money', bank: 'Bank account' };
const NETWORK_LABELS = Object.fromEntries(MOMO_NETWORKS.map((name) => [name, name])) as Record<
  Network,
  string
>;

export default function PayoutAccountScreen() {
  const router = useRouter();
  const { data, error, reload, replace } = useLoad<MyPayouts>('me/payouts');
  const [changing, setChanging] = useState(false);

  if (!data) {
    return (
      <Screen onRefresh={reload}>
        <Title>Payout account</Title>
        <LoadState error={error} retry={reload} />
      </Screen>
    );
  }
  if (changing) {
    return (
      <AccountForm
        onBack={() => {
          setChanging(false);
        }}
        onSaved={(saved) => {
          replace(saved);
          setChanging(false);
        }}
      />
    );
  }
  const { account, next } = data;
  return (
    <Screen onRefresh={reload}>
      <Title>Payout account</Title>
      <Body muted>
        We send your money to this account. It has to be in your own name, and our team checks it
        before we use it.
      </Body>
      {account && <AccountCard title="We pay you here" account={account} />}
      {next && (
        <AccountCard
          title={next.status === 'rejected' ? 'Not accepted' : 'New account'}
          account={next}
        />
      )}
      {next?.status === 'pending' && account && (
        <Body muted>Until we have checked the new account, payments go to the one above.</Body>
      )}
      {data.canAdd ? (
        <Button
          label={account || next ? 'Use another account' : 'Add an account'}
          onPress={() => {
            setChanging(true);
          }}
        />
      ) : (
        <Card>
          <Heading>Verify your identity first</Heading>
          <Body muted>You can add an account once we have approved it.</Body>
          <Button
            label="Go to identity check"
            onPress={() => {
              router.push('/verify');
            }}
          />
        </Card>
      )}
    </Screen>
  );
}

function AccountCard({ title, account }: { title: string; account: PayoutAccount }) {
  const { status, reason } = account;
  const [tone, label] =
    status === 'verified'
      ? (['good', 'Checked'] as const)
      : status === 'rejected'
        ? (['bad', 'Not accepted'] as const)
        : (['warn', 'Being checked'] as const);
  return (
    <Card>
      <Heading>{title}</Heading>
      <Row
        title={account.number}
        detail={`${account.provider}, ${account.accountName}`}
        icon="bank"
        status={label}
      >
        <Badge tone={tone}>{label}</Badge>
      </Row>
      {reason && <Notice tone="bad">{reason}</Notice>}
    </Card>
  );
}

interface AccountFormProps {
  onBack: () => void;
  onSaved: (payouts: MyPayouts) => void;
}

/** The details first, then a code, so someone with only the open phone cannot change it. */
function AccountForm({ onBack, onSaved }: AccountFormProps) {
  const { busy, error, fields, submit } = useSubmit();
  const [type, setType] = useState<(typeof TYPES)[number]>('momo');
  const [network, setNetwork] = useState<Network>('MTN MoMo');
  const [bank, setBank] = useState('');
  const [accountName, setAccountName] = useState('');
  const [number, setNumber] = useState('');
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState('');

  const sendCode = () =>
    submit(async () => {
      const details = { accountName, number };
      const body = check(
        payoutAccountSchema,
        type === 'momo'
          ? { type, provider: network, ...details }
          : { type, provider: bank, ...details },
      );
      setSent(await session.request<CodeSent>('me/payout-account/code', { body }));
      setCode('');
    });
  const save = (challengeId: string) =>
    submit(async () => {
      const body = check(verifyCodeSchema, { challengeId, code });
      onSaved(await session.request<MyPayouts>('me/payout-account', { body }));
    });

  if (sent) {
    return (
      <Screen key="code">
        <Title>Enter your code</Title>
        <Body>
          The code confirms that you want to be paid on {number}, {type === 'momo' ? network : bank}
          .
        </Body>
        <CodeNotes sent={sent} phone="your phone" certain />
        <CodeField value={code} onChangeText={setCode} error={fields.code} />
        {error && <Notice tone="bad">{error}</Notice>}
        <Button label="Save account" busy={busy} onPress={() => void save(sent.challengeId)} />
        <Button label="Send a new code" kind="link" busy={busy} onPress={() => void sendCode()} />
        <Button
          label="Change the details"
          kind="link"
          busy={busy}
          onPress={() => {
            setSent(null);
          }}
        />
      </Screen>
    );
  }
  return (
    <Screen key="details">
      <Title>Where should we pay you?</Title>
      <Choice
        label="Type of account"
        options={TYPES}
        labels={TYPE_LABELS}
        value={type}
        onChange={setType}
      />
      {type === 'momo' ? (
        <Choice
          label="Network"
          options={MOMO_NETWORKS}
          labels={NETWORK_LABELS}
          value={network}
          onChange={setNetwork}
          error={fields.provider}
        />
      ) : (
        <Field
          label="Bank and branch"
          value={bank}
          onChangeText={setBank}
          error={fields.provider}
          maxLength={80}
        />
      )}
      <Field
        label={type === 'momo' ? 'Mobile Money number' : 'Account number'}
        value={number}
        onChangeText={setNumber}
        error={fields.number}
        keyboardType={type === 'momo' ? 'phone-pad' : 'number-pad'}
      />
      <Field
        label="Name on the account"
        value={accountName}
        onChangeText={setAccountName}
        error={fields.accountName}
        hint="Your own name, as your network or bank has it"
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={120}
      />
      {error && <Notice tone="bad">{error}</Notice>}
      <Button label="Send me a code" busy={busy} onPress={() => void sendCode()} />
      <Button label="Go back" kind="link" busy={busy} onPress={onBack} />
    </Screen>
  );
}
