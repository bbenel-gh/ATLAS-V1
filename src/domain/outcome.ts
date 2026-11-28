/**
 * What the pupil sees after each judged try (runbook S23; specs/prd.md FR-19
 * to FR-26a; specs/framework.md stage 5; specs/B6.md with D-48; D-57).
 * Pure TypeScript, no React. Worked out from the segment state alone, so the
 * same screen shows after the app is closed and opened again.
 */
import type { HomeTopic, SegmentState as StoredStatus } from './home.ts';
import type { TryPlan } from './segmentScreen.ts';
import { MAX_TRIES, type SegmentState } from './tries.ts';

export type Outcome =
  /** Try 1 of a round: no line. */
  | { kind: 'none' }
  /** Try 2 or 3 after a failed try: "Let's look at it another way." */
  | { kind: 'anotherWay' }
  /** The round ended with a correct answer and sound reasoning on this try (FR-19). */
  | { kind: 'complete'; tryNumber: number }
  /** The round ended after 3 failed tries (FR-24). */
  | { kind: 'comeBack' };

export function outcomeOf(state: SegmentState, plan: TryPlan): Outcome {
  if (plan.kind === 'ended') {
    // A correct try never uses a try, so a round that ended with tries left was complete.
    return state.triesUsed >= MAX_TRIES ? { kind: 'comeBack' } : { kind: 'complete', tryNumber: state.triesUsed + 1 };
  }
  return plan.tryNumber > 1 ? { kind: 'anotherWay' } : { kind: 'none' };
}

export type NextPart = { kind: 'segment'; code: string } | { kind: 'exam' } | { kind: 'topic' };

/** Where "Next part" goes: the next segment, the exam after the last one, else back to the topic. */
export function nextPart(segmentCodes: readonly string[], code: string): NextPart {
  const parts = segmentCodes.filter((c) => c !== 'OV');
  const i = parts.indexOf(code);
  if (i < 0) return { kind: 'topic' };
  const next = parts[i + 1];
  return next === undefined ? { kind: 'exam' } : { kind: 'segment', code: next };
}

/**
 * A moved-on segment opened from Recommended starts a fresh 3 tries at once
 * (FR-26). An open round carries on; a complete segment is not in Recommended.
 */
export function returnOnOpen(state: SegmentState, fromRecommended: boolean): boolean {
  return fromRecommended && state.status === 'moved_on' && (state.phase === 'ended' || state.phase === 'away');
}

export type PartStatus = 'done' | 'inProgress' | 'waiting' | 'notStarted';

/** The quiet status word for a part on the topic screen. Moved on is "Waiting for you". */
export function partStatus(status: StoredStatus | undefined): PartStatus {
  switch (status) {
    case 'complete':
      return 'done';
    case 'in_progress':
      return 'inProgress';
    case 'moved_on':
      return 'waiting';
    default:
      return 'notStarted';
  }
}

export type TopicPart = { code: string; title: string; status: PartStatus };

/** The topic's parts in lesson order, the overview left out. status is keyed by segment id. */
export function topicParts(topic: HomeTopic, status: Readonly<Record<string, StoredStatus>>): TopicPart[] {
  return [...topic.segments]
    .filter((s) => s.code !== 'OV')
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((s) => ({ code: s.code, title: s.title, status: partStatus(status[s.id]) }));
}
