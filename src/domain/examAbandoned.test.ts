/**
 * A paper whose phone never came back (BL-17, D-80). Written before
 * src/domain/examAbandoned.ts. The SQL in
 * supabase/migrations/*_close_abandoned_exams.sql keeps the same 7 days.
 */
import { ABANDONED_AFTER_DAYS, abandonedFrom, isAbandoned } from './examAbandoned';

const startedAt = '2026-12-09T09:00:00.000Z';
const durationSeconds = 1800; // time runs out at 09:30
const T = (iso: string) => Date.parse(iso);

describe('ABANDONED_AFTER_DAYS', () => {
  it('is 7 days, so a phone offline for less than a week never loses its answers', () => {
    expect(ABANDONED_AFTER_DAYS).toBe(7);
  });
});

describe('abandonedFrom', () => {
  it('is 7 days after the time ran out', () => {
    expect(abandonedFrom(startedAt, durationSeconds)).toBe('2026-12-16T09:30:00.000Z');
  });

  it('refuses a start time it cannot read', () => {
    expect(() => abandonedFrom('not a time', durationSeconds)).toThrow();
  });

  it('refuses a paper time that is not a whole number of seconds above 0', () => {
    expect(() => abandonedFrom(startedAt, 0)).toThrow();
    expect(() => abandonedFrom(startedAt, -60)).toThrow();
    expect(() => abandonedFrom(startedAt, 12.5)).toThrow();
  });
});

describe('isAbandoned', () => {
  const open = { startedAt, durationSeconds, submittedAt: null };

  it('is not abandoned while the exam is still running', () => {
    expect(isAbandoned(open, T('2026-12-09T09:10:00Z'))).toBe(false);
  });

  it('is not abandoned just after the time ran out (the phone may still be offline)', () => {
    expect(isAbandoned(open, T('2026-12-09T10:00:00Z'))).toBe(false);
  });

  it('is not abandoned one second before the 7 days are up', () => {
    expect(isAbandoned(open, T('2026-12-16T09:29:59Z'))).toBe(false);
  });

  it('is abandoned once 7 days have passed since the time ran out', () => {
    expect(isAbandoned(open, T('2026-12-16T09:30:00Z'))).toBe(true);
    expect(isAbandoned(open, T('2027-01-20T00:00:00Z'))).toBe(true);
  });

  it('is never abandoned once handed in', () => {
    expect(isAbandoned({ ...open, submittedAt: '2026-12-09T09:25:00.000Z' }, T('2027-01-20T00:00:00Z'))).toBe(false);
  });
});
