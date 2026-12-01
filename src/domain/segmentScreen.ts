/**
 * Rules for the segment screen, part 1 (runbook S21; specs/prd.md FR-14,
 * FR-15, FR-23; specs/video-board.md P9; D-55). Pure TypeScript, no React.
 *
 * Which version or card to show for the next try, the question for that try,
 * the "Part 2 of 5" label, and the answer draft: what was typed or tapped,
 * how long it took and whether the pupil changed their answer.
 * Nothing here judges the answer.
 */
import { ATTEMPT_TIME_MAX_MS } from './attempt.ts';
import { CHECK_TEXT_MAX, type PhoneMode } from './check.ts';
import { chooseFirstVersion, chooseNextVersion, chooseRelearnVersion, type RoutableVersion } from './routing.ts';
import type { SegmentState } from './tries.ts';

export type TryPlan =
  | { kind: 'video'; tryNumber: number; label: string }
  | { kind: 'workedExample'; tryNumber: number }
  | { kind: 'ended' };

/**
 * What the next try shows. Try 1 of round 1: the first version by interests.
 * Try 1 of a later round: the Relearn rule, with the time each version was
 * last seen (S23, D-55(4)); a version with no time counts as seen longest ago.
 * Tries 2 and 3: an unseen version from the last codes, else the worked example.
 * Deterministic, so coming back to the screen shows the same thing.
 */
export function planTry(
  state: SegmentState,
  versions: readonly RoutableVersion[],
  interests: readonly string[],
  lastSeenAt: Readonly<Record<string, number>> = {},
): TryPlan {
  if (state.phase === 'ended' || state.phase === 'away') return { kind: 'ended' };
  const tryNumber = state.phase === 'before' ? 1 : state.triesUsed + 1;
  if (tryNumber === 1) {
    const label =
      state.round <= 1
        ? chooseFirstVersion(versions, interests)
        : chooseRelearnVersion(versions, state.versionsSeen, state.lastCodes, interests, lastSeenAt);
    return { kind: 'video', tryNumber, label };
  }
  const next = chooseNextVersion(versions, state.versionsSeen, state.lastCodes, interests);
  return next.kind === 'version' ? { kind: 'video', tryNumber, label: next.label } : { kind: 'workedExample', tryNumber };
}

/** The question for exactly this try, or null. Never another try's question (runbook S21 item 8). */
export function itemForTry<T extends { tryNumber: number }>(items: readonly T[], tryNumber: number): T | null {
  return items.find((i) => i.tryNumber === tryNumber) ?? null;
}

/** "Part n of total", counting lesson segments only (not the overview). */
export function journey(segmentCodes: readonly string[], code: string): { position: number; total: number } | null {
  const parts = segmentCodes.filter((c) => c !== 'OV');
  const i = parts.indexOf(code);
  return i < 0 ? null : { position: i + 1, total: parts.length };
}

// Answer draft ---------------------------------------------------------------------

export type AnswerDraft = {
  mode: PhoneMode;
  text: string;
  tap: string | null;
  /** When the question first appeared (epoch ms). "Watch again" keeps it. */
  shownAt: number | null;
  /** The last answer the pupil settled on, normalised; null before any. */
  settled: string | null;
  changed: boolean;
};

export type DraftEvent =
  | { type: 'shown'; at: number }
  | { type: 'typed'; text: string }
  | { type: 'blurred' }
  | { type: 'showTaps' }
  | { type: 'showTyping' }
  | { type: 'tapped'; option: string }
  /** S40: text the pupil confirmed from a photo of their writing. */
  | { type: 'photoText'; text: string };

export const emptyDraft: AnswerDraft = { mode: 'typing', text: '', tap: null, shownAt: null, settled: null, changed: false };

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * D-55: an answer is settled when the field is left with text in it, when an
 * option is tapped, and when the pupil switches mode. Settling on something
 * different from the last settled answer is a change. Typing and fixing typos
 * before any of that is not.
 */
function settle(d: AnswerDraft, value: string): AnswerDraft {
  if (value === '') return d;
  return { ...d, settled: value, changed: d.changed || (d.settled !== null && d.settled !== value) };
}

function current(d: AnswerDraft): string {
  return d.mode === 'tap' ? (d.tap === null ? '' : norm(d.tap)) : norm(d.text);
}

export function draftReducer(d: AnswerDraft, e: DraftEvent): AnswerDraft {
  switch (e.type) {
    case 'shown':
      return d.shownAt === null ? { ...d, shownAt: e.at } : d;
    case 'typed':
      return { ...d, text: e.text.slice(0, CHECK_TEXT_MAX) };
    case 'blurred':
      return d.mode === 'tap' ? d : settle(d, current(d));
    case 'tapped':
      return { ...settle(d, norm(e.option)), tap: e.option };
    case 'showTaps':
      return d.mode === 'tap' ? d : { ...settle(d, current(d)), mode: 'tap' };
    case 'showTyping':
      return d.mode === 'typing' ? d : { ...settle(d, current(d)), mode: 'typing' };
    case 'photoText': {
      const text = e.text.slice(0, CHECK_TEXT_MAX);
      return { ...settle(d, norm(text)), mode: 'photo', text };
    }
  }
}

export function canGoNext(d: AnswerDraft): boolean {
  return current(d) !== '';
}

export type AnswerRecord = {
  answer_text: string;
  answer_mode: PhoneMode;
  changed_answer: boolean;
  time_taken_ms: number;
};

/** The answer fields of the attempt (FR-23), or null when there is no answer yet. */
export function toAnswerRecord(d: AnswerDraft, now: number): AnswerRecord | null {
  if (!canGoNext(d)) return null;
  const final = settle(d, current(d));
  const answer = d.mode === 'tap' ? (d.tap as string) : d.text.trim();
  const elapsed = d.shownAt === null ? 0 : now - d.shownAt;
  return {
    answer_text: answer,
    answer_mode: d.mode,
    changed_answer: final.changed,
    time_taken_ms: Math.min(ATTEMPT_TIME_MAX_MS, Math.max(0, Math.round(elapsed))),
  };
}
