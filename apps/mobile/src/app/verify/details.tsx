import { LoadState } from '@/components/load-state';
import { Body, Button, Field, Heading, Notice, Screen, Title } from '@/components/ui';
import { formatDateInput, fromIsoDate, toIsoDate } from '@/lib/input';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import { check, useSubmit } from '@/lib/use-submit';
import { type KycOverview, contactDetailsSchema, personalDetailsSchema } from '@almafarms/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';

export default function DetailsScreen() {
  const { data, error, reload } = useLoad<KycOverview>('me/kyc');
  return (
    <Screen>
      <Title>Personal details</Title>
      {data ? <DetailsForm kyc={data} /> : <LoadState error={error} retry={reload} />}
    </Screen>
  );
}

function DetailsForm({ kyc: { profile, status } }: { kyc: KycOverview }) {
  const router = useRouter();
  const { busy, error, fields, invalid, submit } = useSubmit();
  const verified = status === 'approved';
  const [form, setForm] = useState(() => ({
    fullName: profile.fullName ?? '',
    dateOfBirth: fromIsoDate(profile.dateOfBirth),
    address: profile.address ?? '',
    occupation: profile.occupation ?? '',
    nextOfKinName: profile.nextOfKinName ?? '',
    nextOfKinRelationship: profile.nextOfKinRelationship ?? '',
    nextOfKinPhone: profile.nextOfKinPhone ?? '',
  }));
  const field = (name: keyof typeof form) => ({
    value: form[name],
    error: fields[name],
    onChangeText: (value: string) => {
      setForm((current) => ({ ...current, [name]: value }));
    },
  });

  const save = () =>
    submit(async () => {
      const input = { ...form, dateOfBirth: toIsoDate(form.dateOfBirth) };
      if (verified) {
        const body = check(contactDetailsSchema, input);
        await session.request('me/profile/contact', { body });
      } else {
        const body = check(personalDetailsSchema, input);
        await session.request('me/profile/details', { body });
      }
      router.back();
    });

  return (
    <>
      {verified ? (
        <Body muted>
          {profile.fullName}, born {fromIsoDate(profile.dateOfBirth)}. These are verified and cannot
          be changed here.
        </Body>
      ) : (
        <>
          <Field
            label="Full name"
            hint="As on your Ghana Card"
            autoComplete="name"
            {...field('fullName')}
          />
          <Field
            label="Date of birth"
            placeholder="DD/MM/YYYY"
            keyboardType="number-pad"
            maxLength={10}
            {...field('dateOfBirth')}
            onChangeText={(value) => {
              setForm((current) => ({ ...current, dateOfBirth: formatDateInput(value) }));
            }}
          />
        </>
      )}
      <Field label="Home address" autoComplete="street-address" {...field('address')} />
      <Field label="Occupation" {...field('occupation')} />
      <Heading>Next of kin</Heading>
      <Body muted>The person we contact if we cannot reach you.</Body>
      <Field label="Their full name" {...field('nextOfKinName')} />
      <Field
        label="How you are related"
        placeholder="For example: Sister"
        {...field('nextOfKinRelationship')}
      />
      <Field
        label="Their phone number"
        placeholder="024 555 0142"
        keyboardType="phone-pad"
        {...field('nextOfKinPhone')}
      />
      {error && <Notice tone="bad">{error}</Notice>}
      {invalid && <Notice tone="bad">Check the fields marked in red above.</Notice>}
      <Button label="Save" busy={busy} onPress={() => void save()} />
    </>
  );
}
