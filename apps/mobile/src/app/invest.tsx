import { LoadState } from '@/components/load-state';
import { PlanRow } from '@/components/plan-row';
import { SignOrder } from '@/components/sign-order';
import { Stepper } from '@/components/stepper';
import { Body, Button, Card, Heading, Notice, Screen, Title } from '@/components/ui';
import { type Counts, orderTotal, returnText } from '@/lib/invest';
import { session } from '@/lib/session';
import { useLoad } from '@/lib/use-load';
import { useSubmit } from '@/lib/use-submit';
import {
  type Investing,
  MAX_INVESTMENTS_PER_ORDER,
  type PlanTerms,
  formatGhs,
  limitProblem,
  personalRoom,
} from '@almafarms/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

/** Choose plans, then read and sign. */
export default function InvestScreen() {
  const router = useRouter();
  const { plan } = useLocalSearchParams<{ plan?: string }>();
  const { data, error: loadError, reload } = useLoad<Investing>('me/investing');
  const [counts, setCounts] = useState<Counts>(plan ? { [plan]: 1 } : {});
  const [agreements, setAgreements] = useState<PlanTerms[] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, submit } = useSubmit();

  if (done) {
    return (
      <Screen key="done">
        <Title>You have invested {done}</Title>
        <Body>
          Your investments are active. Each one has its own signed agreement, which is also your
          receipt.
        </Body>
        <Button
          label="See your portfolio"
          onPress={() => {
            router.replace('/portfolio');
          }}
        />
        <Button
          label="Done"
          kind="secondary"
          onPress={() => {
            router.dismissTo('/');
          }}
        />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        <Title>Invest</Title>
        <LoadState error={loadError} retry={reload} />
      </Screen>
    );
  }
  if (!data.limits || !data.fullName) {
    return (
      <Screen onRefresh={reload}>
        <Title>Invest</Title>
        <Notice tone="warn">
          {data.fullName
            ? 'No cycle is open right now. You can invest when the next one opens.'
            : 'You can invest once we have approved your identity.'}
        </Notice>
      </Screen>
    );
  }
  if (agreements) {
    return (
      <SignOrder
        plans={agreements}
        counts={counts}
        fullName={data.fullName}
        onBack={() => {
          setAgreements(null);
          void reload();
        }}
        onDone={setDone}
      />
    );
  }

  const { limits } = data;
  const chosen = data.plans.filter(({ id }) => (counts[id] ?? 0) > 0);
  const total = orderTotal(chosen, counts);
  const free =
    MAX_INVESTMENTS_PER_ORDER - chosen.reduce((sum, { id }) => sum + (counts[id] ?? 0), 0);
  const problem = total > 0 ? limitProblem(limits, total) : null;
  const read = () =>
    submit(async () => {
      setAgreements(
        await Promise.all(chosen.map(({ id }) => session.request<PlanTerms>(`me/plans/${id}`))),
      );
    });
  return (
    <Screen key="choose" onRefresh={reload}>
      <Title>Invest</Title>
      <Body muted>
        Choose one or more plans. You can take the same plan more than once, and each one gets its
        own agreement.
      </Body>
      <Card>
        {data.plans.map(({ id, name, amountPesewas, returnBasisPoints }) => (
          <View key={id} style={styles.plan}>
            <View style={styles.fill}>
              <PlanRow
                title={name}
                detail={[formatGhs(amountPesewas), returnText({ returnBasisPoints })]
                  .filter(Boolean)
                  .join('\n')}
                unitPesewas={amountPesewas}
              />
            </View>
            <Stepper
              label={name}
              value={counts[id] ?? 0}
              max={(counts[id] ?? 0) + free}
              onChange={(count) => {
                setCounts({ ...counts, [id]: count });
              }}
            />
          </View>
        ))}
      </Card>
      <Card>
        <Heading>Total {formatGhs(total)}</Heading>
        <Body>From your balance of {formatGhs(limits.balancePesewas)}</Body>
        {total > 0 && !problem && (
          <Body muted>
            {formatGhs(limits.balancePesewas - total)} stays available, and you can invest{' '}
            {formatGhs(personalRoom(limits) - total)} more in this cycle. No fees.
          </Body>
        )}
      </Card>
      {problem && <Notice tone="bad">{problem.message}</Notice>}
      {error && <Notice tone="bad">{error}</Notice>}
      {problem?.code === 'balance_too_low' && (
        <Button
          label="Make a deposit"
          kind="secondary"
          onPress={() => {
            router.push('/deposit');
          }}
        />
      )}
      {total > 0 && !problem && (
        <Button label="Review and sign" busy={busy} onPress={() => void read()} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Not inside the row: a screen reader takes a row as one piece, buttons and all.
  plan: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
});
