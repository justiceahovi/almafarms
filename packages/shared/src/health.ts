import { z } from 'zod';

const serviceState = z.enum(['up', 'down']);

export const healthSchema = z.object({
  status: z.enum(['ok', 'error']),
  version: z.string(),
  checks: z.object({
    database: serviceState,
    redis: serviceState,
    /** Reported for monitoring, but a stopped worker does not make the API unhealthy. */
    worker: serviceState,
  }),
});

export type Health = z.infer<typeof healthSchema>;
