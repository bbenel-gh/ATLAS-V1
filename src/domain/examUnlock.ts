/**
 * Exam unlock (runbook S28 item 3; specs/prd.md FR-27 and FR-26a; D-66).
 *
 * The exam opens when every lesson segment of the topic is complete or moved
 * on. The overview (code OV) is not a lesson segment, so it does not count. A
 * segment with no status row has not been started. Relearn never lowers a
 * status (FR-26a), so the stored status is the pupil's best.
 */
import type { SegmentState } from './home.ts';

export const OVERVIEW_SEGMENT_CODE = 'OV';

const DONE: ReadonlySet<SegmentState> = new Set<SegmentState>(['complete', 'moved_on']);

export function examUnlocked(segments: { id: string; code: string }[], status: Record<string, SegmentState | undefined>): boolean {
  const lessons = segments.filter((s) => s.code !== OVERVIEW_SEGMENT_CODE);
  return lessons.length > 0 && lessons.every((s) => {
    const st = status[s.id];
    return st !== undefined && DONE.has(st);
  });
}
