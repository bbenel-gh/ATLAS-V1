/**
 * Exam unlock (runbook S28 item 3; specs/prd.md FR-27 and FR-26a; CLAUDE.md rule 10; D-66).
 * Written before src/domain/examUnlock.ts.
 *
 * Unlocked when every lesson segment of the topic is complete or moved on.
 * The overview (code OV) is not a lesson segment and does not count. Relearn
 * never lowers a status (FR-26a), so the stored status is the best one.
 */
import { examUnlocked } from './examUnlock';

const SEGMENTS = [{ id: 'ov', code: 'OV' }, { id: 'a', code: '1A' }, { id: 'b', code: '1B' }, { id: 'c', code: '1C' }];

describe('examUnlocked', () => {
  it('every segment complete: unlocked', () => {
    expect(examUnlocked(SEGMENTS, { a: 'complete', b: 'complete', c: 'complete' })).toBe(true);
  });

  it('a mix of complete and moved on: unlocked', () => {
    expect(examUnlocked(SEGMENTS, { a: 'complete', b: 'moved_on', c: 'moved_on' })).toBe(true);
  });

  it('one segment still in progress: locked', () => {
    expect(examUnlocked(SEGMENTS, { a: 'complete', b: 'in_progress', c: 'complete' })).toBe(false);
  });

  it('one segment never started (no status row): locked', () => {
    expect(examUnlocked(SEGMENTS, { a: 'complete', b: 'complete' })).toBe(false);
    expect(examUnlocked(SEGMENTS, { a: 'complete', b: 'complete', c: 'not_started' })).toBe(false);
  });

  it('the overview is not counted, whatever its status', () => {
    expect(examUnlocked(SEGMENTS, { ov: 'not_started', a: 'complete', b: 'complete', c: 'complete' })).toBe(true);
  });

  it('a topic with no lesson segments stays locked', () => {
    expect(examUnlocked([], {})).toBe(false);
    expect(examUnlocked([{ id: 'ov', code: 'OV' }], { ov: 'complete' })).toBe(false);
  });

  it('statuses for segments of another topic change nothing', () => {
    expect(examUnlocked(SEGMENTS, { a: 'complete', b: 'complete', c: 'in_progress', other: 'complete' })).toBe(false);
  });
});
