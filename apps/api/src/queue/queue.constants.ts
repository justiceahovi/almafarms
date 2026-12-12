export const SYSTEM_QUEUE = 'system';
export const HEARTBEAT_JOB = 'heartbeat';
export const HEARTBEAT_KEY = 'worker:heartbeat';
export const HEARTBEAT_EVERY_MS = 30_000;
/** Three missed beats count as a stopped worker. */
export const HEARTBEAT_TTL_SECONDS = 90;

export const KYC_QUEUE = 'kyc';
export const KYC_SEND_JOB = 'send';
export const KYC_SWEEP_JOB = 'sweep';
export const KYC_SWEEP_EVERY_MS = 60_000;
