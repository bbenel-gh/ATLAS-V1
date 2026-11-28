/**
 * Dev-only forced verdicts (runbook S24 item 1, D-59). Pure TypeScript.
 *
 * A tester picks a kind on the segment screen (dev builds only). The next
 * check then gives that result with no AI call: ai-check builds it with
 * forcedCheck and keeps it like a real result, so save-attempt, the flags
 * and Recommended behave as for a real check. ai-check accepts a force only
 * when the atlas-dev secret ATLAS_DEV_FORCE is set. Fallback and timeout
 * never reach the server: the phone gives the fallback itself.
 */
import type { CheckResult } from './aiSchemas.ts';
import { tapReadBack } from './check.ts';
import type { ForceKind } from './forceKinds.ts';

export { FORCE_KINDS, SERVER_FORCE_KINDS, isServerForce, type ForceKind, type ServerForceKind } from './forceKinds.ts';

type Verdicts = Pick<CheckResult, 'answerCorrect' | 'reasoningSound'> & { code: boolean; safeguarding?: true };

const RESULTS: Record<Exclude<ForceKind, 'fallback' | 'timeout'>, Verdicts> = {
  correctSound: { answerCorrect: 'yes', reasoningSound: 'yes', code: false },
  correctWrongReason: { answerCorrect: 'yes', reasoningSound: 'no', code: true },
  wrongSound: { answerCorrect: 'no', reasoningSound: 'yes', code: true },
  wrongWrong: { answerCorrect: 'no', reasoningSound: 'no', code: true },
  unsureAnswer: { answerCorrect: 'unsure', reasoningSound: 'yes', code: false },
  unsureReasoning: { answerCorrect: 'yes', reasoningSound: 'unsure', code: false },
  safeguarding: { answerCorrect: 'no', reasoningSound: 'no', code: false, safeguarding: true },
};

/** The forced result, or null for fallback and timeout. Codes only from this segment. */
export function forcedCheck(
  kind: ForceKind,
  c: { segmentCodes: readonly string[]; answerText: string; reasonText: string },
): CheckResult | null {
  if (kind === 'fallback' || kind === 'timeout') return null;
  const v = RESULTS[kind];
  const first = c.segmentCodes[0];
  return {
    answerCorrect: v.answerCorrect,
    reasoningSound: v.reasoningSound,
    misconceptionCodes: v.code && first ? [first] : [],
    readBack: tapReadBack(c.answerText, c.reasonText || 'no reason given'),
    safeguarding: v.safeguarding === true,
  };
}
