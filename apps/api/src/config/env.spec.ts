import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:secret@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_SECRET: Buffer.alloc(32, 1).toString('base64'),
  ENCRYPTION_KEY: Buffer.alloc(32, 2).toString('base64'),
};

describe('validateEnv', () => {
  it('fills defaults and splits origins', () => {
    const env = validateEnv({ ...valid, CORS_ORIGINS: 'https://a.test, https://b.test' });
    expect(env.PORT).toBe(4000);
    expect(env.CORS_ORIGINS).toEqual(['https://a.test', 'https://b.test']);
  });

  it('names the missing setting', () => {
    expect(() => validateEnv({ REDIS_URL: valid.REDIS_URL })).toThrow(/DATABASE_URL/);
  });

  it('does not leak a bad value into the error', () => {
    let message = '';
    try {
      validateEnv({ ...valid, DATABASE_URL: 'mysql://user:secret@host/db' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('secret');
  });

  it('refuses to reveal one-time codes in production', () => {
    const env = { ...valid, SMS_PROVIDER: 'console' };
    expect(validateEnv(env).SMS_PROVIDER).toBe('console');
    expect(() => validateEnv({ ...env, NODE_ENV: 'production' })).toThrow(/SMS_PROVIDER/);
  });

  it('refuses a short key', () => {
    expect(() => validateEnv({ ...valid, AUTH_SECRET: 'c2hvcnQ=' })).toThrow(/AUTH_SECRET/);
  });
});
