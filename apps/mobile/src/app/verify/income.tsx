import { LoadState } from '@/components/load-state';
import { Body, Button, Choice, Field, Notice, Screen, Title } from '@/components/ui';
import { parsePesewas, pesewasInput } from '@/lib/input';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import { check, useSubmit } from '@/lib/use-submit';
import {
  INVESTOR_TYPES,
  INVESTOR_TYPE_LABELS,
  type InvestorType,
  type KycOverview,
  SOURCES_OF_FUNDS,
  SOURCE_OF_FUNDS_LABELS,
  type SourceOfFunds,
  incomeDetailsSchema,
} from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function IncomeScreen() {
  const { data, error, reload } = useLoad<KycOverview>('me/kyc');
  return (
    <Screen>
      <Title>Income</Title>
      {data ? <IncomeForm kyc={data} /> : <LoadState error={error} retry={reload} />}
    </Screen>
  );
}

function IncomeForm({ kyc: { profile } }: { kyc: KycOverview }) {
  const router = useRouter();
  const { busy, error, fields, invalid, submit } = useSubmit();
  const [income, setIncome] = useState(pesewasInput(profile.annualIncomePesewas));
  const [other, setOther] = useState(pesewasInput(profile.otherCrowdfundingPesewas));
  const [source, setSource] = useState<SourceOfFunds | null>(profile.sourceOfFunds);
  const [type, setType] = useState<InvestorType>(profile.investorType ?? 'retail');

  const save = () =>
    submit(async () => {
      const body = check(incomeDetailsSchema, {
        annualIncomePesewas: parsePesewas(income),
        otherCrowdfundingPesewas: parsePesewas(other),
        // Nothing chosen is refused with a message.
        sourceOfFunds: source as SourceOfFunds,
        investorType: type,
      });
      await session.request('me/profile/income', { body });
      router.back();
    });

  return (
    <>
      <Field
        label="Your yearly income"
        prefix="GHS"
        value={income}
        onChangeText={setIncome}
        error={fields.annualIncomePesewas}
        keyboardType="decimal-pad"
      />
      <Field
        label="Other crowdfunding in the last 12 months"
        prefix="GHS"
        value={other}
        onChangeText={setOther}
        error={fields.otherCrowdfundingPesewas}
        hint="Money you put into other crowdfunding. Enter 0 if none."
        keyboardType="decimal-pad"
      />
      <Choice
        label="Where does the money you invest come from?"
        options={SOURCES_OF_FUNDS}
        labels={SOURCE_OF_FUNDS_LABELS}
        value={source}
        onChange={setSource}
        error={fields.sourceOfFunds}
      />
      <Choice
        label="Type of investor"
        options={INVESTOR_TYPES}
        labels={INVESTOR_TYPE_LABELS}
        value={type}
        onChange={setType}
        error={fields.investorType}
      />
      <Body muted>
        {type === 'retail'
          ? 'Most people are retail investors. You can invest up to 10% of your yearly income.'
          : 'For investors who meet the official requirements. You will need to upload proof.'}
      </Body>
      {error && <Notice tone="bad">{error}</Notice>}
      {invalid && <Notice tone="bad">Check the fields marked in red above.</Notice>}
      <Button label="Save" busy={busy} onPress={() => void save()} />
    </>
  );
}
