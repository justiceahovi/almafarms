import type { Cycle, StaffReportDetail } from '@almafarms/shared';

export type CycleChoice = Pick<Cycle, 'id' | 'name'>;

interface ReportFieldsProps {
  cycles: CycleChoice[];
  report?: Pick<StaffReportDetail, 'cycleId' | 'title' | 'body'>;
}

export function ReportFields({ cycles, report }: ReportFieldsProps) {
  return (
    <>
      <label className="field">
        Cycle
        <select name="cycleId" defaultValue={report?.cycleId ?? cycles[0]?.id} required>
          {cycles.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Title. Investors see it in the message on their phone.
        <input name="title" defaultValue={report?.title} maxLength={120} required />
      </label>
      <label className="field">
        Report
        <textarea name="body" rows={14} defaultValue={report?.body} maxLength={20_000} required />
      </label>
      <p className="muted">
        Write what happened on the farms: work done, harvest, weather, sales and problems. Do not
        promise or predict returns.
      </p>
    </>
  );
}
