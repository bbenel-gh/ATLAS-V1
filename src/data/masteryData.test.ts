/**
 * Tests for reading the pupil's mastery row and the celebrations already shown
 * (runbook S32 item 3; D-70). Written before the code.
 */
import { addSeenKey, parseMasteryRow, parseSeenKeys } from './masteryData';

describe('parseMasteryRow', () => {
  test('maps the row to the record the celebration rule reads', () => {
    expect(parseMasteryRow({ status: 'achieved', exam_attempt_id: 'a1', achieved_at: '2026-12-09T10:15:00+00:00' })).toEqual({
      status: 'achieved',
      examAttemptId: 'a1',
      achievedAt: '2026-12-09T10:15:00+00:00',
    });
  });

  test('no row is no mastery', () => {
    expect(parseMasteryRow(null)).toBeNull();
    expect(parseMasteryRow(undefined)).toBeNull();
  });

  test('a row in revision, or with no paper, is kept as it is', () => {
    expect(parseMasteryRow({ status: 'revision', exam_attempt_id: null, achieved_at: null })).toEqual({
      status: 'revision',
      examAttemptId: null,
      achievedAt: null,
    });
  });

  test('anything else is treated as no mastery, never a crash', () => {
    expect(parseMasteryRow({ status: 'mastered', exam_attempt_id: 'a1', achieved_at: 'x' })).toBeNull();
    expect(parseMasteryRow('achieved')).toBeNull();
  });
});

describe('seen celebration keys on the phone', () => {
  test('reads a stored list, and anything unreadable as none', () => {
    expect(parseSeenKeys('["a@1","b@2"]')).toEqual(['a@1', 'b@2']);
    expect(parseSeenKeys(null)).toEqual([]);
    expect(parseSeenKeys('not json')).toEqual([]);
    expect(parseSeenKeys('{"a":1}')).toEqual([]);
    expect(parseSeenKeys('[1, "a@1"]')).toEqual(['a@1']);
  });

  test('adds a key once, and keeps only the latest 20', () => {
    expect(addSeenKey(['a@1'], 'a@1')).toEqual(['a@1']);
    expect(addSeenKey(['a@1'], 'b@2')).toEqual(['a@1', 'b@2']);
    const many = Array.from({ length: 20 }, (_, i) => `k${i}`);
    const next = addSeenKey(many, 'new');
    expect(next).toHaveLength(20);
    expect(next[0]).toBe('k1');
    expect(next[19]).toBe('new');
  });
});
