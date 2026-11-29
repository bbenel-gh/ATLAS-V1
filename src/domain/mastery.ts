/**
 * The topic mastery rule (specs/prd.md FR-33 and FR-34, specs/framework.md
 * stage 8, runbook S32 item 1). Pure TypeScript, no React.
 *
 * The server decides mastery with the same rule in SQL (decide_mastery, S32
 * migration). `npm run try:mastery` checks the two agree on atlas-dev.
 */
import { OVERVIEW_SEGMENT_CODE } from './examUnlock.ts';
import type { SegmentState } from './home.ts';

/**
 * The exam percentage a pupil needs for mastery. A draft: Bright sets the final
 * value with teachers. Change it here only; decide_mastery in SQL reads the
 * same number from its own constant, so change both together (try:mastery
 * fails if they differ).
 */
export const MASTERY_THRESHOLD = 80;

/** Days from the day mastery is reached to the day the re-check is due. */
export const RECHECK_AFTER_DAYS = 3;

export type MasteryInput = {
  /** The paper's whole percentage (scoring.ts rounds down). */
  examPercent: number;
  /** True while any borderline mark still waits for a teacher. */
  anyProvisional: boolean;
  /** Every segment of the topic with the pupil's status. The overview is ignored. */
  segments: readonly { code: string; status: SegmentState }[];
};

export type MasteryBlockers = {
  belowThreshold: boolean;
  provisional: boolean;
  /** Parts left at three failed tries (moved on), in the order given. */
  movedOn: string[];
};

/** Why a paper is not mastery yet. All false and empty means mastered. */
export function masteryBlockers(input: MasteryInput): MasteryBlockers {
  const p = input.examPercent;
  const validPercent = Number.isFinite(p) && p >= 0 && p <= 100;
  return {
    belowThreshold: !validPercent || p < MASTERY_THRESHOLD,
    provisional: input.anyProvisional,
    movedOn: input.segments.filter((s) => s.code !== OVERVIEW_SEGMENT_CODE && s.status === 'moved_on').map((s) => s.code),
  };
}

/**
 * Mastery: the exam at or above the threshold, no mark still provisional, and
 * no segment left at moved on. A part being revised after the exam keeps its
 * earlier status (a new round never moves moved_on or complete back), so only
 * a part still at moved_on blocks.
 */
export function isMastered(input: MasteryInput): boolean {
  const b = masteryBlockers(input);
  return !b.belowThreshold && !b.provisional && b.movedOn.length === 0;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When the re-check is due: the start of the day RECHECK_AFTER_DAYS after the
 * day mastery was reached, in Africa/Accra. Accra is UTC+0 all year with no
 * daylight saving, so that day starts at 00:00 UTC.
 */
export function recheckDueAt(achievedAt: Date): Date {
  const t = achievedAt.getTime();
  if (!Number.isFinite(t)) throw new Error('recheckDueAt: invalid date');
  const startOfDay = Math.floor(t / DAY_MS) * DAY_MS;
  return new Date(startOfDay + RECHECK_AFTER_DAYS * DAY_MS);
}

/** The pupil's mastery row for a topic, as the phone reads it. */
export type MasteryRecord = {
  status: 'achieved' | 'confirmed' | 'revision';
  examAttemptId: string | null;
  achievedAt: string | null;
};

/** One achievement: the paper and the moment. A later achievement (after revision) has a new key. */
export function celebrationKey(m: { examAttemptId: string; achievedAt: string }): string {
  return `${m.examAttemptId}@${m.achievedAt}`;
}

/**
 * The celebration shows once, after the results of the paper that reached
 * mastery, when those results are final. seenKeys are the celebration keys
 * this phone has already shown.
 */
export function shouldCelebrate(input: {
  attemptId: string;
  resultsState: 'marking' | 'provisional' | 'final';
  mastery: MasteryRecord | null;
  seenKeys: readonly string[];
}): boolean {
  const m = input.mastery;
  if (!m || input.resultsState !== 'final') return false;
  if (m.status !== 'achieved' && m.status !== 'confirmed') return false;
  if (!m.achievedAt || m.examAttemptId !== input.attemptId) return false;
  return !input.seenKeys.includes(celebrationKey({ examAttemptId: m.examAttemptId, achievedAt: m.achievedAt }));
}

// Re-check (runbook S33; FR-35; D-71) -------------------------------------------

/** Re-check items to pass, of the 3. Bright may change it here (save-recheck uses this file). */
export const RECHECK_PASS_COUNT = 2;

/** Items in a re-check (the content file holds exactly 3). */
export const RECHECK_ITEM_COUNT = 3;

/** "Later today": the re-check is asked again before Home after this long. */
export const RECHECK_SNOOZE_MS = 4 * 60 * 60 * 1000;

export type RecheckAnswer = { segmentCode: string; answerCorrect: boolean; reasoningSound: boolean };

/**
 * The re-check outcome once every item is answered. An item counts only with a
 * correct answer and sound reasoning. The parts of items not passed are named,
 * once each, in the order answered (they go to Recommended after a miss).
 */
export function recheckOutcome(answers: readonly RecheckAnswer[]): { passed: boolean; missedSegmentCodes: string[] } {
  if (answers.length < RECHECK_ITEM_COUNT) throw new Error('recheckOutcome: every item must be answered first');
  const passedCount = answers.filter((a) => a.answerCorrect && a.reasoningSound).length;
  const missed: string[] = [];
  for (const a of answers) {
    if (!(a.answerCorrect && a.reasoningSound) && !missed.includes(a.segmentCode)) missed.push(a.segmentCode);
  }
  return { passed: passedCount >= RECHECK_PASS_COUNT, missedSegmentCodes: missed };
}

/** Ask before Home: due, and not put off with "Later today" (or the 4 hours are over). */
export function shouldPromptRecheck(input: { due: boolean; snoozedUntil: Date | null; now: Date }): boolean {
  if (!input.due) return false;
  return input.snoozedUntil === null || input.now.getTime() >= input.snoozedUntil.getTime();
}

export function snoozeUntil(now: Date): Date {
  return new Date(now.getTime() + RECHECK_SNOOZE_MS);
}
