export const SYSTEM_QUEUE = 'system';
export const HEARTBEAT_JOB = 'heartbeat';
export const HEARTBEAT_KEY = 'worker:heartbeat';
export const HEARTBEAT_EVERY_MS = 30_000;
/** Three missed beats count as a stopped worker. */
export const HEARTBEAT_TTL_SECONDS = 90;
