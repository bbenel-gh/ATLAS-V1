/**
 * The admin's AI usage page (S37, D-75; CLAUDE.md rule 13; runbook S26 item 4).
 * Written before aiUsage.ts.
 */
import {
  GLOBAL_CAP_MAX,
  callsToday,
  latencyLabel,
  parseGlobalCap,
  todayLine,
  usageLines,
  utcDay,
  type UsageRow,
} from './aiUsage';

const NOW = new Date('2026-12-10T09:30:00Z');

const row = (over: Partial<UsageRow>): UsageRow => ({
  day: '2026-12-10',
  job: 'check',
  calls: 10,
  failures: 0,
  avg_latency_ms: 1200,
  pupils_at_cap: 0,
  ...over,
});

describe('utcDay', () => {
  it('is the UTC date, which is the Accra date', () => {
    expect(utcDay(new Date('2026-12-10T23:59:59Z'))).toBe('2026-12-10');
    expect(utcDay(new Date('2026-12-11T00:00:00Z'))).toBe('2026-12-11');
  });
});

describe('usageLines', () => {
  it('lists the last 14 days, newest first, and drops older days', () => {
    const lines = usageLines(
      [row({ day: '2026-11-26' }), row({ day: '2026-11-27' }), row({ day: '2026-12-09' }), row({ day: '2026-12-10' })],
      NOW,
    );
    expect(lines.map((l) => l.day)).toEqual(['2026-12-10', '2026-12-09', '2026-11-27']);
  });

  it('puts the jobs of one day in a fixed order, refusals last, unknown jobs after them', () => {
    const lines = usageLines(
      [row({ job: 'zeta' }), row({ job: 'cap_reached' }), row({ job: 'read_handwriting' }), row({ job: 'mark_theory' }), row({ job: 'check' }), row({ job: 'overview' }), row({ job: 'alpha' })],
      NOW,
    );
    expect(lines.map((l) => l.job)).toEqual(['overview', 'check', 'mark_theory', 'read_handwriting', 'cap_reached', 'alpha', 'zeta']);
  });

  it('names each job in words', () => {
    const lines = usageLines([row({ job: 'overview' }), row({ job: 'check' }), row({ job: 'mark_theory' }), row({ job: 'read_handwriting' }), row({ job: 'cap_reached' }), row({ job: 'other' })], NOW);
    expect(lines.map((l) => l.jobLabel)).toEqual([
      'Overview listening',
      'Answer check',
      'Theory marking',
      'Handwriting',
      'Refused at a cap',
      'other',
    ]);
  });

  it('says how many calls failed, in words', () => {
    const [line] = usageLines([row({ calls: 40, failures: 2 })], NOW);
    expect(line?.failedLine).toBe('2 of 40');
  });

  it('does not count refusals as failures', () => {
    const [line] = usageLines([row({ job: 'cap_reached', calls: 5, failures: 5 })], NOW);
    expect(line?.failedLine).toBe('Not calls');
    expect(line?.calls).toBe(5);
  });

  it('treats missing numbers as zero and skips rows with no day or job', () => {
    const lines = usageLines(
      [row({ calls: null, failures: null, pupils_at_cap: null, avg_latency_ms: null }), row({ day: null }), row({ job: null })],
      NOW,
    );
    expect(lines).toEqual([
      { day: '2026-12-10', job: 'check', jobLabel: 'Answer check', calls: 0, failedLine: '0 of 0', latency: 'None', pupilsAtCap: 0 },
    ]);
  });
});

describe('latencyLabel', () => {
  it('shows seconds with one decimal', () => {
    expect(latencyLabel(1234)).toBe('1.2 s');
    expect(latencyLabel(0)).toBe('0.0 s');
    expect(latencyLabel(20000)).toBe('20.0 s');
  });

  it('says None when there is no latency', () => {
    expect(latencyLabel(null)).toBe('None');
  });
});

describe('callsToday', () => {
  it('counts today\'s calls the way the server cap does: every job except refusals', () => {
    const rows = [
      row({ job: 'check', calls: 30 }),
      row({ job: 'overview', calls: 12 }),
      row({ job: 'cap_reached', calls: 7 }),
      row({ day: '2026-12-09', job: 'check', calls: 500 }),
      row({ job: 'mark_theory', calls: null }),
    ];
    expect(callsToday(rows, NOW)).toBe(42);
  });

  it('is zero with no rows', () => {
    expect(callsToday([], NOW)).toBe(0);
  });
});

describe('todayLine', () => {
  it('sets today against the cap', () => {
    expect(todayLine(312, 2000)).toBe('312 of 2000 calls today');
    expect(todayLine(1, 1)).toBe('1 of 1 call today');
  });
});

describe('parseGlobalCap', () => {
  it.each([
    ['2000', 2000],
    [' 1 ', 1],
    ['0500', 500],
    [String(GLOBAL_CAP_MAX), GLOBAL_CAP_MAX],
  ])('accepts "%s"', (text, value) => {
    expect(parseGlobalCap(text)).toEqual({ ok: true, value });
  });

  it.each(['', '   ', 'abc', '20.5', '-5', '2,000', '1e3', '+10'])('asks for a whole number for "%s"', (text) => {
    expect(parseGlobalCap(text)).toEqual({ ok: false, reason: 'Type a whole number, like 2000.' });
  });

  it.each(['0', String(GLOBAL_CAP_MAX + 1), '99999999999999999999'])('keeps "%s" inside the range', (text) => {
    expect(parseGlobalCap(text)).toEqual({ ok: false, reason: `Choose a number from 1 to ${GLOBAL_CAP_MAX}.` });
  });

  it('has a ceiling of 20000', () => {
    expect(GLOBAL_CAP_MAX).toBe(20000);
  });
});
