import { formatDay } from '@/lib/input';
import { type Investment, formatGhs, investmentNumber } from '@almafarms/shared';
import { Badge } from './badge';
import { PlanRow } from './plan-row';

interface InvestmentRowsProps {
  investments: Investment[];
  hidden: boolean;
  onPress?: (investment: Investment) => void;
}

export function InvestmentRows({ investments, hidden, onPress }: InvestmentRowsProps) {
  return investments.map((investment) => {
    const { id, number, planName, amountPesewas, status, signedAt } = investment;
    const label = status === 'active' ? 'Active' : 'Cancelled';
    return (
      <PlanRow
        key={id}
        title={hidden ? planName : `${planName}\n${formatGhs(amountPesewas)}`}
        detail={`${investmentNumber(number)}, ${formatDay(signedAt)}`}
        unitPesewas={amountPesewas}
        status={label}
        onPress={
          onPress &&
          (() => {
            onPress(investment);
          })
        }
      >
        <Badge tone={status === 'active' ? 'good' : 'bad'}>{label}</Badge>
      </PlanRow>
    );
  });
}
