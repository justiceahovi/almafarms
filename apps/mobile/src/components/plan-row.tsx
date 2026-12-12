import { ghsToPesewas } from '@almafarms/shared';
import type { ReactNode } from 'react';
import { Row } from './row';

/** The leaf of a plan keeps its colour wherever the plan is shown. */
const tintOf = (unitPesewas: number) =>
  unitPesewas < ghsToPesewas(25_000)
    ? 'good'
    : unitPesewas < ghsToPesewas(50_000)
      ? 'warn'
      : 'info';

interface PlanRowProps {
  title: string;
  detail?: string | undefined;
  /** What one investment in the plan costs. */
  unitPesewas: number;
  status?: string;
  onPress?: (() => void) | undefined;
  children?: ReactNode;
}

export function PlanRow({ unitPesewas, ...row }: PlanRowProps) {
  return <Row icon="leaf" tint={tintOf(unitPesewas)} {...row} />;
}
