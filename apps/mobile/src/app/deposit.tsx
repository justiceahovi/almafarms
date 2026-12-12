import { CopyButton } from '@/components/copy-button';
import { DepositRows, ReceiptRows } from '@/components/deposit-rows';
import { LoadState } from '@/components/load-state';
import { ReferenceCard } from '@/components/reference-card';
import { Row } from '@/components/row';
import { Body, Button, Card, Heading, Notice, Screen, Title } from '@/components/ui';
import { pickFile } from '@/lib/pick';
import { session } from '@/lib/session';
import { fonts, useAppTheme } from '@/lib/theme';
import { useHiddenBalance } from '@/lib/use-hidden-balance';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import { type BankAccount, type Funding, formatGhs } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function DepositScreen() {
  const router = useRouter();
  const { data: funding, error: loadError, reload, replace } = useLoad<Funding>('me/funding');
  const { busy, error, submit } = useSubmit();
  const [sent, setSent] = useState(false);
  const [hidden] = useHiddenBalance();

  const sendReceipt = () =>
    submit(async () => {
      setSent(false);
      const file = await pickFile();
      if (!file) return;
      replace(await session.request<Funding>('me/receipts', { file }));
      setSent(true);
    });

  return (
    <Screen onRefresh={reload}>
      <Title>Deposit</Title>
      <Body muted>
        Send a bank transfer. We credit it once our team has matched it, usually within a day.
      </Body>
      {!funding && <LoadState error={loadError} retry={reload} />}
      {funding && !funding.depositReference && (
        <Card>
          <Heading>Verify your identity first</Heading>
          <Body muted>You get your own deposit reference once we have approved it.</Body>
          <Button
            label="Go to identity check"
            onPress={() => {
              router.push('/verify');
            }}
          />
        </Card>
      )}
      {funding?.depositReference && (
        <>
          <ReferenceCard reference={funding.depositReference} />
          {funding.bankAccount ? (
            <>
              <BankCard account={funding.bankAccount} />
              <Steps reference={funding.depositReference} />
              {sent && (
                <Notice tone="good">
                  Receipt sent. We tell you as soon as the money is in your balance.
                </Notice>
              )}
              {error && <Notice tone="bad">{error}</Notice>}
              <Button
                label="I’ve sent it: upload receipt"
                busy={busy}
                onPress={() => void sendReceipt()}
              />
            </>
          ) : (
            <Notice tone="warn">
              Our bank details are not ready yet. Please wait before you send money.
            </Notice>
          )}
        </>
      )}
      {funding && (funding.depositReference ?? funding.balancePesewas > 0) && (
        <Card>
          <Heading>Your deposits</Heading>
          <Body>Balance: {hidden ? 'hidden' : formatGhs(funding.balancePesewas)}</Body>
          <ReceiptRows receipts={funding.receipts} />
          <DepositRows deposits={funding.deposits} />
          {funding.receipts.length + funding.deposits.length === 0 && (
            <Body muted>Nothing yet. Your transfers will appear here.</Body>
          )}
        </Card>
      )}
    </Screen>
  );
}

function BankCard({ account }: { account: BankAccount }) {
  const { colors, extra } = useAppTheme();
  return (
    <Card>
      <Heading>Send to this account</Heading>
      <View style={styles.number}>
        <View style={styles.fill}>
          <Text style={[styles.small, { color: extra.muted }]}>Account number</Text>
          <Text selectable style={[styles.digits, { color: colors.text }]}>
            {account.accountNumber}
          </Text>
        </View>
        <CopyButton
          value={account.accountNumber}
          label="account number"
          color={colors.text}
          borderColor={extra.fieldBorder}
        />
      </View>
      <Row title={account.accountName} detail="Account name" />
      <Row
        title={[account.bankName, account.branch].filter(Boolean).join(', ')}
        detail={account.branch ? 'Bank and branch' : 'Bank'}
      />
    </Card>
  );
}

function Steps({ reference }: { reference: string }) {
  const { colors } = useAppTheme();
  const steps = [
    'Make the transfer in your bank’s app or at a branch, from an account in your own name.',
    `Write ${reference} as the reference or reason, so we know it is yours.`,
    'Upload the receipt here. It helps us find the money faster.',
  ];
  return (
    <Card>
      {steps.map((step, index) => (
        <View key={step} style={styles.step}>
          <View style={[styles.bullet, { backgroundColor: colors.background }]}>
            <Text style={[styles.bulletText, { color: colors.text }]}>{index + 1}</Text>
          </View>
          <View style={styles.fill}>
            <Body>{step}</Body>
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  number: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  digits: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  step: { flexDirection: 'row', gap: 12 },
  bullet: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  bulletText: { fontFamily: fonts.strong, fontSize: 14 },
});
