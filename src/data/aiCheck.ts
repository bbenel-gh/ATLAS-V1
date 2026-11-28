import { checkReplySchema, type CheckResult } from '@/domain/aiSchemas';
import type { PhoneMode } from '@/domain/check';
import type { ForceKind } from '@/domain/forceKinds';

import { getEnv } from './env';
import { withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/**
 * The phone side of ai-check (runbook S22 item 3; CLAUDE.md rules 2, 3, 5).
 *
 * Sends only the pupil id, the question id and the pupil's two texts (rule 2),
 * with the attempt id so save-attempt can use the result (D-54). The reply is
 * parsed with zod (rule 3). After 20 seconds, with no network, on
 * { fallback: true } or on any reply of the wrong shape, the answer is
 * { fallback: true } and the screen offers tap options (rule 5). Never throws.
 *
 * Dev builds only (S24, D-59): a forced kind skips the AI. Fallback answers at
 * once, timeout after the real 20 seconds; the others ask ai-check to build
 * the result. In a release build the force is never used.
 */
export const CHECK_WAIT_MS = 20_000;

export type CheckRequest = {
  attemptId: string;
  segmentCode: string;
  tryNumber: number;
  questionId: string;
  answerText: string;
  answerMode: PhoneMode;
  reasonText: string;
  reasonMode: PhoneMode;
};

export type CheckOutcome = { ok: true; result: CheckResult } | { fallback: true };

const FALLBACK: CheckOutcome = { fallback: true };

/** The whole call, pupil lookup included, is over in 20 seconds at most. */
export async function requestCheck(req: CheckRequest, force: ForceKind | null = null): Promise<CheckOutcome> {
  if (__DEV__ && force) {
    console.info('atlas-dev-force-check', force);
    if (force === 'fallback') return FALLBACK;
    if (force === 'timeout') return new Promise((resolve) => setTimeout(() => resolve(FALLBACK), CHECK_WAIT_MS));
  }
  const devForce = __DEV__ && force ? force : undefined;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<CheckOutcome>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(FALLBACK);
    }, CHECK_WAIT_MS);
  });
  try {
    return await Promise.race([send(req, controller.signal, devForce), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function send(req: CheckRequest, signal: AbortSignal, force?: ForceKind): Promise<CheckOutcome> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const userId = data.session?.user.id;
    if (!token || !userId) return FALLBACK;
    const pupil = await withTimeout((signal) =>
      supabase.from('pupils').select('id').eq('user_id', userId).abortSignal(signal).maybeSingle(),
    );
    if (pupil.error || !pupil.data) return FALLBACK;

    const { supabaseUrl, supabaseAnonKey } = getEnv();
    const res = await fetch(`${supabaseUrl}/functions/v1/ai-check`, {
      method: 'POST',
      headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pupil_id: pupil.data.id,
        segment_code: req.segmentCode,
        try_number: req.tryNumber,
        question_id: req.questionId,
        answer_text: req.answerText,
        answer_mode: req.answerMode,
        reason_text: req.reasonText,
        reason_mode: req.reasonMode,
        attempt_id: req.attemptId,
        ...(force ? { force } : {}),
      }),
      signal,
    });
    const reply = checkReplySchema.safeParse(await res.json());
    if (reply.success && 'ok' in reply.data) return { ok: true, result: reply.data.result };
    if (!reply.success || 'error' in reply.data) {
      // Never the pupil's words: only that the check could not be used.
      console.warn('ai-check gave no usable result', res.status);
    }
    return FALLBACK;
  } catch {
    return FALLBACK;
  }
}
