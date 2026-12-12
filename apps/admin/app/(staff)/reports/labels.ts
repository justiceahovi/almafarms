import type { ReportStatus } from '@almafarms/shared';

export const STATUS: Record<ReportStatus, { label: string; tone: string }> = {
  draft: { label: 'Draft', tone: 'warn' },
  published: { label: 'Published', tone: '' },
  withdrawn: { label: 'Withdrawn', tone: 'bad' },
};
