/**
 * Progress made on the phone counts before the server hears of it (runbook
 * S38 item 5; CLAUDE.md rule 5). A part finished in airplane mode shows as
 * done on Home and counts for the exam unlock at once. A status never goes
 * down (FR-26a, src/domain/examUnlock.ts), so the further of the server copy
 * and the phone copy is the true one.
 */
import type { SegmentState } from './home.ts';

const RANK: Record<SegmentState, number> = { not_started: 0, in_progress: 1, moved_on: 2, complete: 3 };

/**
 * `server` is keyed by segment id, `phone` by segment code (as the phone
 * keeps it). Returns a new map keyed by segment id.
 */
export function withPhoneProgress(
  server: Readonly<Record<string, SegmentState>>,
  segments: readonly { id: string; code: string }[],
  phone: Readonly<Record<string, SegmentState>>,
): Record<string, SegmentState> {
  const out: Record<string, SegmentState> = { ...server };
  for (const s of segments) {
    const mine = phone[s.code];
    if (!mine) continue;
    const theirs = out[s.id];
    if (!theirs || RANK[mine] > RANK[theirs]) out[s.id] = mine;
  }
  return out;
}
