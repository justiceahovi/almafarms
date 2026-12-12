import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/api';
import type { CycleChoice } from '../report-fields';
import { NewReportForm } from './new-form';

export const metadata: Metadata = { title: 'New report' };

export default async function NewReportPage() {
  const cycles = await api<CycleChoice[]>('admin/reports/cycles');
  return (
    <>
      <div>
        <Link href="/reports">Back to reports</Link>
        <h1>New report</h1>
        <p className="muted">
          This saves a draft that only staff can see. You can add a PDF and publish it on the next
          page.
        </p>
      </div>
      {cycles.length > 0 ? (
        <NewReportForm cycles={cycles} />
      ) : (
        <p className="notice warn">A report belongs to a cycle, and there is none yet.</p>
      )}
    </>
  );
}
