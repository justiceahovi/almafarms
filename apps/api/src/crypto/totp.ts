import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// RFC 6238 with the settings every authenticator app supports: SHA-1, 6 digits, 30 seconds.
const STEP_SECONDS = 30;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newTotpSecret(): string {
  // 20 bytes is 32 base32 characters exactly, so no padding is needed.
  let bits = '';
  for (const byte of randomBytes(20)) bits += byte.toString(2).padStart(8, '0');
  return bits.replace(/.{5}/g, (five) => ALPHABET.charAt(parseInt(five, 2)));
}

function decodeBase32(secret: string): Buffer {
  const bits = [...secret].map((c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)));
}

export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = mac.readUInt8(mac.length - 1) & 0x0f;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export const totpStep = (now = Date.now()): number => Math.floor(now / 1000 / STEP_SECONDS);

/**
 * Returns the time step the code belongs to, or null. Allows one step either side for clock
 * drift. The caller must refuse a step that is not later than the last one used.
 */
export function matchTotp(secret: string, code: string, now = Date.now()): number | null {
  const given = Buffer.from(code);
  for (const step of [totpStep(now), totpStep(now) - 1, totpStep(now) + 1]) {
    const expected = Buffer.from(totpCode(secret, step));
    if (given.length === expected.length && timingSafeEqual(given, expected)) return step;
  }
  return null;
}

export function totpUri(secret: string, email: string): string {
  const label = encodeURIComponent(`Almafarms admin:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent('Almafarms admin')}`;
}
