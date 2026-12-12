import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { Env } from '../config/env.js';
import { CryptoService } from './crypto.service.js';

const config = { get: () => Buffer.alloc(32, 7).toString('base64') };
const crypto = new CryptoService(config as unknown as ConfigService<Env, true>);

describe('CryptoService', () => {
  it('encrypts differently each time and reads it back', () => {
    const value = crypto.encrypt('secret', 'user-1');
    expect(value).not.toContain('secret');
    expect(crypto.encrypt('secret', 'user-1')).not.toBe(value);
    expect(crypto.decrypt(value, 'user-1')).toBe('secret');
  });

  it('refuses a value moved to another row or changed', () => {
    const value = crypto.encrypt('secret', 'user-1');
    expect(() => crypto.decrypt(value, 'user-2')).toThrow();
    expect(() => crypto.decrypt(`${value.slice(0, -2)}AA`, 'user-1')).toThrow();
  });

  it('checks passwords and never accepts a missing one', async () => {
    const stored = await crypto.hashPassword('yam harvest in kumasi');
    expect(stored).toMatch(/^\$argon2id\$/);
    expect(await crypto.verifyPassword(stored, 'yam harvest in kumasi')).toBe(true);
    expect(await crypto.verifyPassword(stored, 'yam harvest in accra')).toBe(false);
    expect(await crypto.verifyPassword(null, 'anything')).toBe(false);
  });
});
