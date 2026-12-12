import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

// End-to-end tests use their own database and Redis number, never the development data.
const database = new URL(process.env.DATABASE_URL ?? '');
if (!database.pathname.endsWith('_test')) database.pathname += '_test';
process.env.DATABASE_URL = database.href;

const redis = new URL(process.env.REDIS_URL ?? '');
redis.pathname = '/15';
process.env.REDIS_URL = redis.href;

process.env.AUTH_SECRET = randomBytes(32).toString('base64');
process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.SMS_PROVIDER = 'console';
process.env.STAFF_TWO_FACTOR = 'on';
process.env.KYC_PROVIDER = 'test';
process.env.KYC_CALLBACK_URL = 'http://localhost:4999/v1/kyc/webhook';
process.env.KYC_WEBHOOK_SECRET = randomBytes(32).toString('base64');
process.env.DOCUMENTS_DIR = path.join(tmpdir(), 'almafarms-test-documents');
