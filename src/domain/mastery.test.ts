import {
  celebrationKey,
  isMastered,
  MASTERY_THRESHOLD,
  masteryBlockers,
  RECHECK_PASS_COUNT,
  RECHECK_SNOOZE_MS,
  recheckDueAt,
  recheckOutcome,
  shouldCelebrate,
  shouldPromptRecheck,
  snoozeUntil,
} from './mastery';

const part = (code: string, status: 'not_started' | 'in_progress' | 'complete' | 'moved_on') => ({ code, status });
const allComplete = ['1A', '1B', '1C', '1D', '1E'].map((c) => part(c, 'complete'));

describe('MASTERY_THRESHOLD', () => {
  it('is the draft 80 from specs/framework.md stage 8', () => {
    expect(MASTERY_THRESHOLD).toBe(80);
  });
});

describe('isMastered', () => {
  it('is not mastered at 79', () => {
    expect(isMastered({ examPercent: 79, anyProvisional: false, segments: allComplete })).toBe(false);
  });

  it('is mastered at exactly 80', () => {
    expect(isMastered({ examPercent: 80, anyProvisional: false, segments: allComplete })).toBe(true);
  });

  it('is mastered at 100', () => {
    expect(isMastered({ examPercent: 100, anyProvisional: false, segments: allComplete })).toBe(true);
  });

  it('a provisional mark blocks mastery, even at 100', () => {
    expect(isMastered({ examPercent: 100, anyProvisional: true, segments: allComplete })).toBe(false);
  });

  it('the same paper is mastered once the provisional mark is approved', () => {
    const before = { examPercent: 85, anyProvisional: true, segments: allComplete };
    expect(isMastered(before)).toBe(false);
    expect(isMastered({ ...before, anyProvisional: false })).toBe(true);
  });

  it('a segment left at moved_on blocks mastery, even at 85', () => {
    const segments = [...allComplete.slice(0, 4), part('1E', 'moved_on')];
    expect(isMastered({ examPercent: 85, anyProvisional: false, segments })).toBe(false);
  });

  it('a moved_on segment later completed no longer blocks', () => {
    const before = [...allComplete.slice(0, 4), part('1E', 'moved_on')];
    const after = [...allComplete.slice(0, 4), part('1E', 'complete')];
    expect(isMastered({ examPercent: 85, anyProvisional: false, segments: before })).toBe(false);
    expect(isMastered({ examPercent: 85, anyProvisional: false, segments: after })).toBe(true);
  });

  it('a part being revised after the exam (in progress again) does not block', () => {
    const segments = [...allComplete.slice(0, 4), part('1E', 'in_progress')];
    expect(isMastered({ examPercent: 90, anyProvisional: false, segments })).toBe(true);
  });

  it('the overview is never counted as a segment', () => {
    const segments = [part('OV', 'moved_on'), ...allComplete];
    expect(isMastered({ examPercent: 90, anyProvisional: false, segments })).toBe(true);
  });

  it('a missing or impossible percentage is not mastered', () => {
    for (const examPercent of [Number.NaN, -1, 101, Number.POSITIVE_INFINITY]) {
      expect(isMastered({ examPercent, anyProvisional: false, segments: allComplete })).toBe(false);
    }
  });

  it('79.9 is not rounded up to 80', () => {
    expect(isMastered({ examPercent: 79.9, anyProvisional: false, segments: allComplete })).toBe(false);
  });
});

describe('masteryBlockers', () => {
  it('lists every reason, in a fixed order, and the parts still moved on', () => {
    const segments = [part('1A', 'moved_on'), part('1B', 'complete'), part('1C', 'moved_on')];
    expect(masteryBlockers({ examPercent: 60, anyProvisional: true, segments })).toEqual({
      belowThreshold: true,
      provisional: true,
      movedOn: ['1A', '1C'],
    });
  });

  it('is empty when mastered', () => {
    expect(masteryBlockers({ examPercent: 80, anyProvisional: false, segments: allComplete })).toEqual({
      belowThreshold: false,
      provisional: false,
      movedOn: [],
    });
  });
});

describe('recheckDueAt', () => {
  it('is the start of the day 3 days later in Africa/Accra (UTC+0, no daylight saving)', () => {
    expect(recheckDueAt(new Date('2026-12-09T10:15:00Z')).toISOString()).toBe('2026-12-12T00:00:00.000Z');
  });

  it('just before midnight still counts from that day', () => {
    expect(recheckDueAt(new Date('2026-12-09T23:59:59.999Z')).toISOString()).toBe('2026-12-12T00:00:00.000Z');
  });

  it('exactly midnight counts from the new day', () => {
    expect(recheckDueAt(new Date('2026-12-10T00:00:00Z')).toISOString()).toBe('2026-12-13T00:00:00.000Z');
  });

  it('crosses a month and a year end', () => {
    expect(recheckDueAt(new Date('2026-12-30T08:00:00Z')).toISOString()).toBe('2027-01-02T00:00:00.000Z');
  });

  it('crosses February in a non-leap year', () => {
    expect(recheckDueAt(new Date('2027-02-27T12:00:00Z')).toISOString()).toBe('2027-03-02T00:00:00.000Z');
  });

  it('does not change the date it was given', () => {
    const at = new Date('2026-12-09T10:15:00Z');
    recheckDueAt(at);
    expect(at.toISOString()).toBe('2026-12-09T10:15:00.000Z');
  });

  it('refuses an invalid date', () => {
    expect(() => recheckDueAt(new Date('nope'))).toThrow();
  });
});

describe('shouldCelebrate (shown once after results, runbook S32 item 3)', () => {
  const row = { status: 'achieved' as const, examAttemptId: 'att-1', achievedAt: '2026-12-09T10:15:00.000Z' };

  it('celebrates the paper that reached mastery, once its results are final', () => {
    expect(shouldCelebrate({ attemptId: 'att-1', resultsState: 'final', mastery: row, seenKeys: [] })).toBe(true);
  });

  it('not again once seen for that achievement', () => {
    const seenKeys = [celebrationKey(row)];
    expect(shouldCelebrate({ attemptId: 'att-1', resultsState: 'final', mastery: row, seenKeys })).toBe(false);
  });

  it('a new achievement (after revision, a later paper) celebrates again', () => {
    const seenKeys = [celebrationKey(row)];
    const again = { status: 'achieved' as const, examAttemptId: 'att-3', achievedAt: '2026-12-20T09:00:00.000Z' };
    expect(shouldCelebrate({ attemptId: 'att-3', resultsState: 'final', mastery: again, seenKeys })).toBe(true);
  });

  it('not while the paper is still marking or provisional', () => {
    expect(shouldCelebrate({ attemptId: 'att-1', resultsState: 'marking', mastery: row, seenKeys: [] })).toBe(false);
    expect(shouldCelebrate({ attemptId: 'att-1', resultsState: 'provisional', mastery: row, seenKeys: [] })).toBe(false);
  });

  it("not on another paper's results (an older or later paper)", () => {
    expect(shouldCelebrate({ attemptId: 'att-2', resultsState: 'final', mastery: row, seenKeys: [] })).toBe(false);
  });

  it('not without mastery, or in revision', () => {
    expect(shouldCelebrate({ attemptId: 'att-1', resultsState: 'final', mastery: null, seenKeys: [] })).toBe(false);
    expect(shouldCelebrate({ attemptId: 'att-1', resultsState: 'final', mastery: { ...row, status: 'revision' }, seenKeys: [] })).toBe(false);
  });

  it('not without an achieved date', () => {
    expect(shouldCelebrate({ attemptId: 'att-1', resultsState: 'final', mastery: { ...row, achievedAt: null }, seenKeys: [] })).toBe(false);
  });

  it('the key names the paper and the time, so a repeat achievement differs', () => {
    expect(celebrationKey(row)).toBe('att-1@2026-12-09T10:15:00.000Z');
  });
});

describe('RECHECK constants', () => {
  it('passes on 2 of 3, and "Later today" waits 4 hours', () => {
    expect(RECHECK_PASS_COUNT).toBe(2);
    expect(RECHECK_SNOOZE_MS).toBe(4 * 60 * 60 * 1000);
  });
});

describe('recheckOutcome (runbook S33 item 3)', () => {
  const a = (segmentCode: string, answerCorrect: boolean, reasoningSound: boolean) => ({ segmentCode, answerCorrect, reasoningSound });

  it('3 of 3 sound: passed, nothing missed', () => {
    expect(recheckOutcome([a('1B', true, true), a('1C', true, true), a('1D', true, true)])).toEqual({ passed: true, missedSegmentCodes: [] });
  });

  it('2 of 3 sound: passed, and the missed part is still named for the record', () => {
    expect(recheckOutcome([a('1B', true, true), a('1C', true, false), a('1D', true, true)])).toEqual({ passed: true, missedSegmentCodes: ['1C'] });
  });

  it('1 of 3: missed, with the parts of the items not passed', () => {
    expect(recheckOutcome([a('1B', false, true), a('1C', true, true), a('1D', false, false)])).toEqual({ passed: false, missedSegmentCodes: ['1B', '1D'] });
  });

  it('a correct answer with unsound reasoning does not count', () => {
    expect(recheckOutcome([a('1B', true, false), a('1C', true, false), a('1D', true, true)]).passed).toBe(false);
  });

  it('two items on one part name it once, in the order answered', () => {
    expect(recheckOutcome([a('1D', false, false), a('1B', false, true), a('1D', false, true)]).missedSegmentCodes).toEqual(['1D', '1B']);
  });

  it('fewer than 3 answers is not an outcome yet', () => {
    expect(() => recheckOutcome([a('1B', true, true), a('1C', true, true)])).toThrow();
  });
});

describe('shouldPromptRecheck ("Later today", runbook S33 item 1)', () => {
  const now = new Date('2026-12-12T09:00:00Z');

  it('asks before Home when due and never put off', () => {
    expect(shouldPromptRecheck({ due: true, snoozedUntil: null, now })).toBe(true);
  });

  it('never asks when not due', () => {
    expect(shouldPromptRecheck({ due: false, snoozedUntil: null, now })).toBe(false);
  });

  it('waits while put off, and asks again once the 4 hours are over', () => {
    const until = new Date(now.getTime() + RECHECK_SNOOZE_MS);
    expect(shouldPromptRecheck({ due: true, snoozedUntil: until, now })).toBe(false);
    expect(shouldPromptRecheck({ due: true, snoozedUntil: until, now: new Date(until.getTime() - 1) })).toBe(false);
    expect(shouldPromptRecheck({ due: true, snoozedUntil: until, now: until })).toBe(true);
  });

  it('snoozeUntil is 4 hours from now', () => {
    expect(snoozeUntil(now).toISOString()).toBe('2026-12-12T13:00:00.000Z');
  });
});
