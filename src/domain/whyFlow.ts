/**
 * The steps after "Next" on the segment screen (runbook S22 items 1 to 6;
 * specs/prd.md FR-15 to FR-18, FR-22; CLAUDE.md rules 3, 5, 14; D-56).
 * Pure TypeScript, no React.
 *
 *   sure -> reason -> checking -> readBack -> (pick) -> done
 *                                 readBack -> edit -> checking -> (pick) -> done   (one edit only)
 *                     checking -> pick or done     (fallback: no read-back, fresh attempt id)
 *                     checking -> safeguarding     (no verdict, no try used)
 *
 * An event that does not fit the step returns the same state.
 */
import type { CheckResult } from './aiSchemas.ts';
import { CHECK_TEXT_MAX, type PhoneMode } from './check.ts';
import { sidesToAsk, type Ask } from './tieBreak.ts';

export type WhyStep = 'sure' | 'reason' | 'checking' | 'readBack' | 'edit' | 'pick' | 'safeguarding' | 'done';

export type ReasonDraft = { mode: PhoneMode; text: string; tap: string | null };

export type WhyState = {
  step: WhyStep;
  answerMode: PhoneMode;
  sure: boolean | null;
  reason: ReasonDraft;
  /** Made on the phone; a fallback gets a fresh one (D-56). */
  attemptId: string;
  /** "Not quite" was used (once at most). */
  edited: boolean;
  /** The latest check result; null before a check and after a fallback. */
  check: CheckResult | null;
  fallback: boolean;
  /** S26: the fallback came from the daily cap (rule 13): a calmer line, same picks. */
  capped: boolean;
  /** true: "Yes". false: "Not quite", then edited. null: no read-back answered. */
  readBackConfirmed: boolean | null;
  ask: Ask;
  tapAnswer: string | null;
  tapReason: string | null;
  /** S33 (D-71): false on the re-check, where the read-back is shown with no "Not quite". */
  readBackEdit: boolean;
};

export type WhyEvent =
  | { type: 'sure'; sure: boolean }
  | { type: 'reasonTyped'; text: string }
  | { type: 'reasonTapped'; option: string }
  | { type: 'reasonMode'; mode: PhoneMode }
  /** S40: the reason confirmed from a photo of the pupil's writing. */
  | { type: 'reasonPhoto'; text: string }
  | { type: 'submit' }
  | { type: 'checked'; result: CheckResult }
  | { type: 'fallback'; attemptId: string; capped?: boolean }
  | { type: 'readBackYes' }
  | { type: 'readBackNotQuite' }
  | { type: 'pickAnswer'; option: string }
  | { type: 'pickReason'; option: string }
  | { type: 'pickDone' };

export function initialWhy(attemptId: string, answerMode: PhoneMode, options: { readBackEdit?: boolean } = {}): WhyState {
  return {
    step: 'sure',
    answerMode,
    sure: null,
    reason: { mode: 'typing', text: '', tap: null },
    attemptId,
    edited: false,
    check: null,
    fallback: false,
    capped: false,
    readBackConfirmed: null,
    ask: { answer: false, reason: false, why: null },
    tapAnswer: null,
    tapReason: null,
    readBackEdit: options.readBackEdit ?? true,
  };
}

/** The reason as it will be sent, or null when there is none yet. */
export function reasonOf(s: WhyState): { text: string; mode: PhoneMode } | null {
  const text = s.reason.mode === 'tap' ? (s.reason.tap ?? '') : s.reason.text.trim();
  return text === '' ? null : { text, mode: s.reason.mode };
}

const editing = (s: WhyState) => s.step === 'reason' || s.step === 'edit';

export function canSubmit(s: WhyState): boolean {
  return editing(s) && s.sure !== null && reasonOf(s) !== null;
}

export function canFinishPick(s: WhyState): boolean {
  return s.step === 'pick' && (!s.ask.answer || s.tapAnswer !== null) && (!s.ask.reason || s.tapReason !== null);
}

/** After the read-back (or straight after a second result or a fallback): tie-break picks, or done. */
function toPickOrDone(s: WhyState, check: CheckResult | null): WhyState {
  const ask = sidesToAsk(check, s.answerMode, s.reason.mode);
  return { ...s, ask, tapAnswer: null, tapReason: null, step: ask.answer || ask.reason ? 'pick' : 'done' };
}

export function reduceWhy(s: WhyState, e: WhyEvent): WhyState {
  switch (e.type) {
    case 'sure':
      return s.step === 'sure' || s.step === 'reason' ? { ...s, sure: e.sure, step: 'reason' } : s;
    case 'reasonTyped':
      return editing(s) ? { ...s, reason: { ...s.reason, text: e.text.slice(0, CHECK_TEXT_MAX) } } : s;
    case 'reasonTapped':
      return editing(s) ? { ...s, reason: { ...s.reason, tap: e.option } } : s;
    case 'reasonMode':
      return editing(s) ? { ...s, reason: { ...s.reason, mode: e.mode } } : s;
    case 'reasonPhoto':
      return editing(s) ? { ...s, reason: { ...s.reason, mode: 'photo', text: e.text.slice(0, CHECK_TEXT_MAX) } } : s;
    case 'submit':
      return canSubmit(s) ? { ...s, step: 'checking' } : s;
    case 'checked': {
      if (s.step !== 'checking') return s;
      const next = { ...s, check: e.result, fallback: false, capped: false };
      if (e.result.safeguarding) return { ...next, step: 'safeguarding' };
      // The second result after the one edit is accepted without asking again.
      if (s.edited) return toPickOrDone({ ...next, readBackConfirmed: false }, e.result);
      return { ...next, step: 'readBack' };
    }
    case 'fallback':
      if (s.step !== 'checking') return s;
      return toPickOrDone(
        { ...s, check: null, fallback: true, capped: e.capped === true, attemptId: e.attemptId, readBackConfirmed: s.edited ? false : null },
        null,
      );
    case 'readBackYes':
      return s.step === 'readBack' ? toPickOrDone({ ...s, readBackConfirmed: true }, s.check) : s;
    case 'readBackNotQuite':
      return s.step === 'readBack' && !s.edited && s.readBackEdit ? { ...s, step: 'edit', edited: true } : s;
    case 'pickAnswer':
      return s.step === 'pick' && s.ask.answer ? { ...s, tapAnswer: e.option } : s;
    case 'pickReason':
      return s.step === 'pick' && s.ask.reason ? { ...s, tapReason: e.option } : s;
    case 'pickDone':
      return canFinishPick(s) ? { ...s, step: 'done' } : s;
  }
}
