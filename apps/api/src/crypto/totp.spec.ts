import { describe, expect, it } from 'vitest';
import { matchTotp, newTotpSecret, totpCode, totpStep } from './totp.js';

// Test vectors from RFC 6238, appendix B (last 6 of the 8 digits). Secret "12345678901234567890".
const SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('totp', () => {
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1234567890, '005924'],
    [20000000000, '353130'],
  ])('matches the standard at %i seconds', (seconds, code) => {
    expect(totpCode(SECRET, totpStep(seconds * 1000))).toBe(code);
  });

  it('allows 30 seconds of clock drift and no more', () => {
    const now = 1_700_000_000_000;
    const code = totpCode(SECRET, totpStep(now));
    expect(matchTotp(SECRET, code, now + 30_000)).toBe(totpStep(now));
    expect(matchTotp(SECRET, code, now + 90_000)).toBeNull();
  });

  it('makes secrets authenticator apps can read', () => {
    expect(newTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
    expect(newTotpSecret()).not.toBe(newTotpSecret());
  });
});
