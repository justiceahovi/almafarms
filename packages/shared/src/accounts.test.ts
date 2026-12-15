import { describe, expect, it } from 'vitest';
import { newPasswordSchema, normalizeGhanaPhone, signUpSchema } from './accounts.js';

describe('normalizeGhanaPhone', () => {
  it.each(['024 555 0142', '+233 24 555 0142', '233245550142', '00233245550142', '024-555-0142'])(
    'accepts %s',
    (input) => expect(normalizeGhanaPhone(input)).toBe('+233245550142'),
  );

  it.each(['', '24555', '+44 7700 900123', '0302123456', '02455501421', '+2330245550142'])(
    'refuses %s',
    (input) => expect(normalizeGhanaPhone(input)).toBeNull(),
  );
});

describe('newPasswordSchema', () => {
  it.each(['short', 'Password123', 'aaaaaaaaaaaa'])('refuses %s', (value) =>
    expect(newPasswordSchema.safeParse(value).success).toBe(false),
  );

  it('accepts a phrase without symbols', () =>
    expect(newPasswordSchema.safeParse('yam harvest in kumasi').success).toBe(true));
});

it('allows sign-up by continuing or explicit acceptance, but rejects a refusal', () => {
  const form = { phone: '0245550142', email: 'A@B.com ', password: 'yam harvest in kumasi' };
  expect(signUpSchema.safeParse({ ...form, acceptTerms: false }).success).toBe(false);
  expect(signUpSchema.safeParse({ ...form, acceptTerms: true }).success).toBe(true);
  expect(signUpSchema.parse(form)).toMatchObject({
    phone: '+233245550142',
    email: 'a@b.com',
  });
});
