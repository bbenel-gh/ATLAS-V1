/**
 * A re-check that falls due while the phone is offline (S38 known gap, D-76
 * (9); runbook S39). Written before src/domain/recheckDue.ts.
 */
import { localRecheckDue } from './recheckDue';

const NOW = Date.parse('2026-12-04T09:00:00Z');
const m = (over: Partial<Parameters<typeof localRecheckDue>[0][number]> = {}) => ({
  topicCode: 'B7-MATERIALS',
  status: 'achieved' as const,
  recheckResult: null,
  recheckDueAt: '2026-12-04T00:00:00Z',
  ...over,
});

describe('localRecheckDue', () => {
  it('an achieved topic whose re-check date has passed is due, with that date', () => {
    expect(localRecheckDue([m()], NOW)).toEqual({ topicCode: 'B7-MATERIALS', dueAt: '2026-12-04T00:00:00Z' });
  });

  it('not before its date', () => {
    expect(localRecheckDue([m({ recheckDueAt: '2026-12-05T00:00:00Z' })], NOW)).toBeNull();
  });

  it('not once it has a result, nor for a topic not achieved', () => {
    expect(localRecheckDue([m({ recheckResult: 'pass' })], NOW)).toBeNull();
    expect(localRecheckDue([m({ status: 'confirmed' })], NOW)).toBeNull();
    expect(localRecheckDue([m({ status: 'revision' })], NOW)).toBeNull();
  });

  it('not without a readable date', () => {
    expect(localRecheckDue([m({ recheckDueAt: null })], NOW)).toBeNull();
    expect(localRecheckDue([m({ recheckDueAt: 'soon' })], NOW)).toBeNull();
  });

  it('the earliest due topic first', () => {
    const later = m({ topicCode: 'B7-OTHER', recheckDueAt: '2026-12-03T00:00:00Z' });
    expect(localRecheckDue([m(), later], NOW)?.topicCode).toBe('B7-OTHER');
  });
});
