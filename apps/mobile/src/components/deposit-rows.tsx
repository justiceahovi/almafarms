import { formatDay } from '@/lib/input';
import { type Funding, formatGhs } from '@almafarms/shared';
import { Badge } from './badge';
import { Row } from './row';

/** Money our team has found on the bank statement, newest first. */
export function DepositRows({ deposits }: Pick<Funding, 'deposits'>) {
  return deposits.map(({ id, amountPesewas, paidOn, status }) => (
    <Row
      key={id}
      title={formatGhs(amountPesewas)}
      detail={`Bank transfer, ${formatDay(paidOn)}`}
      icon="bank"
      status={status === 'confirmed' ? 'Credited' : 'Pending'}
    >
      <Badge tone={status === 'confirmed' ? 'good' : 'warn'}>
        {status === 'confirmed' ? 'Credited' : 'Pending'}
      </Badge>
    </Row>
  ));
}

/** Receipts that wait until our team finds the money. */
export function ReceiptRows({ receipts }: Pick<Funding, 'receipts'>) {
  return receipts.map(({ id, uploadedAt }) => (
    <Row
      key={id}
      title="Receipt sent"
      detail={formatDay(uploadedAt)}
      icon="file"
      status="Being matched"
    >
      <Badge tone="warn">Being matched</Badge>
    </Row>
  ));
}
