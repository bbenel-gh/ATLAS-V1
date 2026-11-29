import { AI_CLIENT_WAIT_MS, withDeadline } from '@/domain/aiCall';
import { checkReplySchema, isCapReason, type CheckResult } from '@/domain/aiSchemas';
import type { PhoneMode } from '@/domain/check';
import type { ForceKind } from '@/domain/forceKinds';

import { postAiFunction } from './aiClient';
import { withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/**
 * The phone side of ai-check (runbook S22 item 3, S25 item 4; CLAUDE.md rules
 * 2, 3, 5).
 *
 * Sends only the pupil id, the question id and the pupil's two texts (rule 2),
 * with the attempt id so save-attempt can use the result (D-54). The reply is
 * parsed with zod (rule 3). After 22 seconds (S25: the server gives up after
 * 20), with no network, on { fallback: true } or on any reply of the wrong
 * shape, the answer is { fallback: true } and the screen offers tap options
 * (rule 5). Never throws. A daily cap (S26, rule 13) is a fallback too, marked
 * capped so the screen says "Let's use the choices for now." instead.
 *
 * Dev builds only (S24, D-59): a forced kind skips the AI. Fallback answers at
 * once, timeout after the real wait; the others ask ai-check to build the
 * result. In a release build the force is never used.
 */
export const CHECK_WAIT_MS = AI_CLIENT_WAIT_MS;

export type CheckRequest = {
  attemptId: string;
  segmentCode: string;
  tryNumber: number;
  questionId: string;
  answerText: string;
  answerMode: PhoneMode;
  reasonText: string;
  reasonMode: PhoneMode;
  /** S33 (D-71): the question is a re-check item (always try 1). */
  recheck?: boolean;
};

export type CheckOutcome = { ok: true; result: CheckResult } | { fallback: true; capped?: true };

const FALLBACK: CheckOutcome = { fallback: true };

/** The whole call, pupil lookup included, is over in 22 seconds at most. */
export async function requestCheck(req: CheckRequest, force: ForceKind | null = null): Promise<CheckOutcome> {
  if (__DEV__ && force) {
    console.info('atlas-dev-force-check', force);
    if (force === 'fallback') return FALLBACK;
    if (force === 'timeout') return new Promise((resolve) => setTimeout(() => resolve(FALLBACK), CHECK_WAIT_MS));
  }
  const devForce = __DEV__ && force ? force : undefined;
  const started = Date.now();
  return withDeadline(send(req, started, devForce), CHECK_WAIT_MS, FALLBACK);
}

async function send(req: CheckRequest, started: number, force?: ForceKind): Promise<CheckOutcome> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const userId = data.session?.user.id;
  if (!token || !userId) return FALLBACK;
  const pupil = await withTimeout((signal) =>
    supabase.from('pupils').select('id').eq('user_id', userId).abortSignal(signal).maybeSingle(),
  );
  if (pupil.error || !pupil.data) return FALLBACK;

  // What is left of the 22 seconds after the pupil lookup.
  const left = Math.max(1, CHECK_WAIT_MS - (Date.now() - started));
  const reply = await postAiFunction(
    'ai-check',
    token,
    {
      pupil_id: pupil.data.id,
      segment_code: req.segmentCode,
      try_number: req.tryNumber,
      question_id: req.questionId,
      answer_text: req.answerText,
      answer_mode: req.answerMode,
      reason_text: req.reasonText,
      reason_mode: req.reasonMode,
      attempt_id: req.attemptId,
      ...(req.recheck ? { recheck: true } : {}),
      ...(force ? { force } : {}),
    },
    left,
  );
  if (reply.kind === 'offline') return FALLBACK;
  const parsed = checkReplySchema.safeParse(reply.body);
  if (parsed.success && 'result' in parsed.data) return { ok: true, result: parsed.data.result };
  if (parsed.success && 'fallback' in parsed.data && isCapReason(parsed.data.reason)) return { fallback: true, capped: true };
  if (!parsed.success || 'error' in parsed.data) {
    // Never the pupil's words: only that the check could not be used.
    console.warn('ai-check gave no usable result', reply.status);
  }
  return FALLBACK;
}
