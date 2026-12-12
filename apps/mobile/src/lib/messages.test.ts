import { describe, expect, it } from 'vitest';
import { screenFor } from './messages';

describe('screenFor', () => {
  it('opens the report or question that the message is about', () => {
    expect(screenFor({ kind: 'report_published', subjectId: 'r1' })).toEqual({
      pathname: '/report/[id]',
      params: { id: 'r1' },
    });
    expect(screenFor({ kind: 'support_reply', subjectId: 's1' })).toEqual({
      pathname: '/support/[id]',
      params: { id: 's1' },
    });
  });

  it('has an answer for a message without a subject and for one it does not know', () => {
    expect(screenFor({ kind: 'report_published', subjectId: null })).toBe('/reports');
    expect(screenFor({ kind: 'from_the_future' as 'kyc_approved', subjectId: null })).toBe(
      '/notifications',
    );
  });
});
