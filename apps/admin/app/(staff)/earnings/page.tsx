import { type EarningsOverview, formatGhs } from '@almafarms/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { api, currentStaff } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { CalculateForm } from './calculate-form';
import { STATUS } from './labels';

export const metadata: Metadata = { title: 'Earnings' };

export default async function EarningsPage() {
  const [staff, { ready, runs }] = await Promise.all([
    currentStaff(),
    api<EarningsOverview>('admin/earnings'),
  ]);
  return (
    <>
      <div>
        <h1>Earnings</h1>
        <p className="muted">
          At the end of a cycle, one person calculates what everyone gets and another approves it.
          Only then do investors see it.
        </p>
      </div>
      {ready.map((cycle) => (
        <CalculateForm key={cycle.cycleId} cycle={cycle} finance={staff.role === 'finance'} />
      ))}
      {ready.length === 0 && (
        <p className="notice">
          No cycle is waiting. One appears here after a super admin closes it, if people invested in
          it.
        </p>
      )}
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Cycle</th>
              <th scope="col">Status</th>
              <th scope="col">Investors</th>
              <th scope="col">Invested</th>
              <th scope="col">Earnings</th>
              <th scope="col">Calculated</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => (
              <tr key={run.id}>
                <td>
                  <Link href={`/earnings/${run.id}`}>{run.cycleName}</Link>
                </td>
                <td>
                  <span className={`badge ${STATUS[run.status].tone}`}>
                    {STATUS[run.status].label}
                  </span>
                </td>
                <td>{run.investors}</td>
                <td>{formatGhs(run.capitalPesewas)}</td>
                <td>{formatGhs(run.earningsPesewas)}</td>
                <td>
                  {run.calculatedBy}
                  <br />
                  <span className="muted">{formatDateTime(run.calculatedAt)}</span>
                </td>
              </tr>
            ))}
            {runs.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  Nothing calculated yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
