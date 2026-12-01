/**
 * Tie-break and fallback rules for the phone (runbook S22 items 3 and 5;
 * specs/prd.md FR-17, FR-18, FR-22; CLAUDE.md rules 3, 5, 14; D-56).
 * Pure TypeScript, no React.
 *
 * The phone shows the outcome by the same rule the server saves:
 * finalVerdict runs resolveAttempt (src/domain/attempt.ts, D-29). The phone
 * never holds the accepted answers (D-55); it knows only which tap option is
 * correct (check_items.tap_correct, D-56), which is all a tap needs.
 *
 * Ask only what is open: an "unsure" side the pupil typed (FR-22), or after a
 * fallback every side the pupil typed (rule 5). A tapped side is already fixed.
 */
import type { CheckResult } from './aiSchemas.ts';
import { resolveAttempt } from './attempt.ts';
import {
  combineCheck,
  isTypedMode,
  judgeTapAnswer,
  judgeTapReason,
  tapReadBack,
  type CheckItem,
  type PhoneMode,
  type ReasonOption,
} from './check.ts';

/** A check item as the phone holds it: options, and which tap option is correct. */
export type PhoneCheckItem = {
  tapOptions: string[];
  /** One flag per tap option, in the same order. */
  tapCorrect: boolean[];
  reasonOptions: ReasonOption[];
};

/** The shape resolveAttempt takes. The accepted answers are the correct tap options only. */
export function phoneItem(item: PhoneCheckItem): CheckItem {
  return {
    question: '',
    acceptedAnswers: item.tapOptions.filter((_, i) => item.tapCorrect[i] === true),
    tapOptions: item.tapOptions,
    reasonOptions: item.reasonOptions,
    referenceReasoning: '',
  };
}

export type Ask = { answer: boolean; reason: boolean; why: 'unsure' | 'fallback' | null };

const none: Ask = { answer: false, reason: false, why: null };

/** Which tap options to show after the check. check null: the AI gave no result (fallback). */
export function sidesToAsk(check: CheckResult | null, answerMode: PhoneMode, reasonMode: PhoneMode): Ask {
  if (check === null) {
    const answer = isTypedMode(answerMode);
    const reason = isTypedMode(reasonMode);
    return answer || reason ? { answer, reason, why: 'fallback' } : none;
  }
  if (check.safeguarding) return none;
  const answer = isTypedMode(answerMode) && check.answerCorrect === 'unsure';
  const reason = isTypedMode(reasonMode) && check.reasoningSound === 'unsure';
  return answer || reason ? { answer, reason, why: 'unsure' } : none;
}

/**
 * Two taps are judged on the phone, with no AI and no network (as ai-check does
 * on the server). null when either side was typed, or a tap is not an option.
 */
export function twoTapCheck(
  item: PhoneCheckItem,
  answerText: string,
  answerMode: PhoneMode,
  reasonText: string,
  reasonMode: PhoneMode,
): CheckResult | null {
  if (answerMode !== 'tap' || reasonMode !== 'tap') return null;
  const full = phoneItem(item);
  const tapAnswer = judgeTapAnswer(answerText, full.tapOptions, full.acceptedAnswers);
  const tapReason = judgeTapReason(reasonText, full.reasonOptions);
  if (tapAnswer === 'invalid' || tapReason === 'invalid') return null;
  return combineCheck({ ai: null, tapAnswer, tapReason, readBack: tapReadBack(answerText, reasonText) });
}

export type FinalVerdict =
  | { kind: 'judged'; answerCorrect: boolean; reasoningSound: boolean; codes: string[]; borderline: boolean }
  /** No try is used: safeguarding (rule 14), or a side still has nothing to judge it by. */
  | { kind: 'unjudged'; safeguarding: boolean }
  | { kind: 'invalid' };

export function finalVerdict(input: {
  item: PhoneCheckItem;
  answerText: string;
  answerMode: PhoneMode;
  reasonText: string;
  reasonMode: PhoneMode;
  check: CheckResult | null;
  tapAnswer: string | null;
  tapReason: string | null;
}): FinalVerdict {
  const r = resolveAttempt({
    item: phoneItem(input.item),
    answerText: input.answerText,
    answerMode: input.answerMode,
    reasonText: input.reasonText,
    reasonMode: input.reasonMode,
    check: input.check,
    tapAnswer: input.tapAnswer,
    tapReason: input.tapReason,
  });
  if (!r.ok) return { kind: 'invalid' };
  if (r.safeguarding) return { kind: 'unjudged', safeguarding: true };
  if (r.answerVerdict === null || r.reasoningVerdict === null) return { kind: 'unjudged', safeguarding: false };
  return {
    kind: 'judged',
    answerCorrect: r.answerVerdict === 'yes',
    reasoningSound: r.reasoningVerdict === 'yes',
    codes: r.codes,
    borderline: r.borderline,
  };
}
