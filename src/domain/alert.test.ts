/**
 * Safeguarding alert rules (runbook S27 item 1; CLAUDE.md rules 2 and 14; D-65).
 * Written before src/domain/alert.ts.
 */
import { ALERT_RETRY_MINUTES, ALERT_SUBJECT, afterAlertFailure, alertEmail, formatAccraTime } from './alert';

const CREATED = new Date('2026-12-09T10:00:00Z');
const minutes = (n: number) => new Date(CREATED.getTime() + n * 60_000).toISOString();

describe('retries: 3 over 10 minutes', () => {
  it('retries at 2, 5 and 10 minutes after the flag', () => {
    expect(ALERT_RETRY_MINUTES).toEqual([2, 5, 10]);
  });

  it('the first send fails: next try at +2 minutes', () => {
    expect(afterAlertFailure({ tries: 1, createdAt: CREATED.toISOString() })).toEqual({ status: 'pending', nextTryAt: minutes(2) });
  });

  it('the second and third sends fail: +5, then +10 minutes', () => {
    expect(afterAlertFailure({ tries: 2, createdAt: CREATED.toISOString() })).toEqual({ status: 'pending', nextTryAt: minutes(5) });
    expect(afterAlertFailure({ tries: 3, createdAt: CREATED.toISOString() })).toEqual({ status: 'pending', nextTryAt: minutes(10) });
  });

  it('the fourth send (third retry) fails: the alert is marked failed, never dropped', () => {
    expect(afterAlertFailure({ tries: 4, createdAt: CREATED.toISOString() })).toEqual({ status: 'failed' });
    expect(afterAlertFailure({ tries: 9, createdAt: CREATED.toISOString() })).toEqual({ status: 'failed' });
  });

  it('refuses a try count below 1', () => {
    expect(() => afterAlertFailure({ tries: 0, createdAt: CREATED.toISOString() })).toThrow();
  });
});

describe('the email (no name, no pupil text)', () => {
  it('says a flag needs review, with the time and the class', () => {
    const e = alertEmail({ flaggedAt: '2026-12-09T14:05:30Z', className: 'Basic 7A' });
    expect(e.subject).toBe(ALERT_SUBJECT);
    expect(ALERT_SUBJECT).toBe('A safeguarding flag needs review in the ATLAS dashboard');
    expect(e.text).toContain('A safeguarding flag needs review in the ATLAS dashboard.');
    expect(e.text).toContain('Time: 9 Dec 2026, 14:05 (Ghana time)');
    expect(e.text).toContain('Class: Basic 7A');
  });

  it('a pupil with no class says so', () => {
    expect(alertEmail({ flaggedAt: '2026-12-09T14:05:30Z', className: null }).text).toContain('Class: not in a class');
  });

  it('takes only the time and the class: other fields can never reach the email', () => {
    const sneaky = { flaggedAt: '2026-12-09T14:05:30Z', className: 'Basic 7A', name: 'Ama Test', text: 'I feel unsafe at home' };
    const e = alertEmail(sneaky);
    const all = `${e.subject}\n${e.text}`;
    expect(all).not.toContain('Ama');
    expect(all).not.toContain('unsafe');
  });

  it('copy rules: no exclamation marks, no em dashes', () => {
    const e = alertEmail({ flaggedAt: '2026-12-09T14:05:30Z', className: 'Basic 7A' });
    expect(`${e.subject}${e.text}`).not.toMatch(/[!—]/);
  });

  it('a class name is cut to one short line', () => {
    const e = alertEmail({ flaggedAt: '2026-12-09T14:05:30Z', className: `Basic 7A\nmore ${'x'.repeat(200)}` });
    const line = e.text.split('\n').find((l) => l.startsWith('Class: '))!;
    expect(line.length).toBeLessThanOrEqual(87);
    expect(line).not.toContain('more');
  });
});

describe('formatAccraTime (Africa/Accra is UTC all year)', () => {
  it('formats day, month, year and 24-hour time', () => {
    expect(formatAccraTime('2026-01-01T00:00:00Z')).toBe('1 Jan 2026, 00:00');
    expect(formatAccraTime('2026-12-31T23:59:59Z')).toBe('31 Dec 2026, 23:59');
  });

  it('an unreadable time says so instead of throwing', () => {
    expect(formatAccraTime('not a date')).toBe('time unknown');
  });
});
