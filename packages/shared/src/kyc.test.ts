import { describe, expect, it } from 'vitest';
import { ageOn, normalizeGhanaCard, personalDetailsSchema, requiredDocuments } from './kyc.js';

describe('normalizeGhanaCard', () => {
  it.each(['GHA-123456789-0', 'gha 123456789 0', 'GHA1234567890'])('reads %s', (input) => {
    expect(normalizeGhanaCard(input)).toBe('GHA-123456789-0');
  });
  it.each(['', '1234567890', 'GHA-12345678-0', 'NGA-123456789-0'])('refuses "%s"', (input) => {
    expect(normalizeGhanaCard(input)).toBeNull();
  });
});

describe('ageOn', () => {
  it('turns on the birthday, not before', () => {
    expect(ageOn('2000-06-15', new Date('2018-06-14T23:59:00Z'))).toBe(17);
    expect(ageOn('2000-06-15', new Date('2018-06-15T00:00:00Z'))).toBe(18);
  });
});

describe('personalDetailsSchema', () => {
  const valid = {
    fullName: 'Ama Mensah',
    dateOfBirth: '1990-02-28',
    address: '12 Ring Road, Accra',
    occupation: 'Teacher',
    nextOfKinName: 'Kofi Mensah',
    nextOfKinRelationship: 'Brother',
    nextOfKinPhone: '024 555 0142',
  };
  it('accepts a complete form', () => {
    expect(personalDetailsSchema.parse(valid).nextOfKinPhone).toBe('+233245550142');
  });
  it.each([
    ['dateOfBirth', '1990-02-30'],
    ['dateOfBirth', `${new Date().getUTCFullYear() - 10}-01-01`],
    ['fullName', 'Ama'],
  ])('refuses %s %s', (field, value) => {
    const result = personalDetailsSchema.safeParse({ ...valid, [field]: value });
    expect(result.error?.issues[0]?.path).toEqual([field]);
  });
});

it('asks only qualified investors for proof', () => {
  expect(requiredDocuments('retail')).not.toContain('qualified_proof');
  expect(requiredDocuments('qualified')).toContain('qualified_proof');
});
