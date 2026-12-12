import { z } from 'zod';
import type { StaffFile } from './funding.js';

export const reportSchema = z.object({
  cycleId: z.uuid('Choose a cycle'),
  title: z.string().trim().min(3, 'Enter a title').max(120, 'Use at most 120 characters'),
  body: z
    .string()
    .trim()
    .min(20, 'Write the report')
    .max(20_000, 'Use at most 20,000 characters. Put the rest in the PDF.'),
});
/** What was on the screen. Refused when someone has changed the report since. */
export const reportRevisionSchema = z.object({ revision: z.number().int().positive() });
export const reportEditSchema = reportSchema.extend(reportRevisionSchema.shape);

export const REPORT_STATUSES = ['draft', 'published', 'withdrawn'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export const reportQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).default('published'),
  after: z.uuid().optional(),
});

/** As investors see it. */
export interface Report {
  id: string;
  title: string;
  cycleName: string;
  publishedAt: string;
  hasPdf: boolean;
}
export interface ReportDetail extends Report {
  body: string;
}

export interface StaffReport {
  id: string;
  title: string;
  cycleId: string;
  cycleName: string;
  status: ReportStatus;
  createdBy: string;
  createdAt: string;
  publishedBy: string | null;
  publishedAt: string | null;
}
export interface StaffReportPage {
  items: StaffReport[];
  next: string | null;
  drafts: number;
}
export interface StaffReportDetail extends StaffReport {
  body: string;
  revision: number;
  pdf: StaffFile | null;
  /** How many people got a message about it, or will when it is published. */
  investors: number;
  withdrawReason: string | null;
  withdrawnAt: string | null;
}
