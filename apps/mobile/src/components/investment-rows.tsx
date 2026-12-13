import { formatDay } from '@/lib/input';
import { growthOn, today } from '@almafarms/shared';
import { type Investment, formatGhs, investmentNumber } from '@almafarms/shared';
import type { Tone } from '@/lib/kyc';
import { Badge } from './badge';
import { PlanRow } from './plan-row';

const STATUS: Record<Investment['status'], { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'good' },
  matured: { label: 'Ended', tone: 'good' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
};

interface InvestmentRowsProps {
  investments: Investment[];
  hidden: boolean;
  onPress?: (investment: Investment) => void;
}

export function InvestmentRows({ investments, hidden, onPress }: InvestmentRowsProps) {
  return investments.map((investment) => {
    const { id, number, planName, amountPesewas, status, signedAt, growth } = investment;
    const { label, tone } = STATUS[status];
    return (
      <PlanRow
        key={id}
        title={hidden ? planName : `${planName}\n${formatGhs(amountPesewas)}`}
        detail={[
          `${investmentNumber(number)}, ${formatDay(signedAt)}`,
          growth &&
            !hidden &&
            `+${formatGhs(growthOn(amountPesewas, growth, today()).todayPesewas)} today`,
        ]
          .filter(Boolean)
          .join('\n')}
        unitPesewas={amountPesewas}
        status={label}
        onPress={
          onPress &&
          (() => {
            onPress(investment);
          })
        }
      >
        <Badge tone={tone}>{label}</Badge>
      </PlanRow>
    );
  });
}
