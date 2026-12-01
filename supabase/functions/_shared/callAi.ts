/**
 * The one AI wrapper every Edge Function uses (runbook S25; CLAUDE.md rules
 * 1, 3, 5, 9, 13; D-63). ai-check and ai-overview use it now; ai-mark-theory
 * and ai-read-handwriting will. The runbook calls it callClaude.ts; it is
 * callAi.ts because it also runs the OpenRouter stand-in (D-50).
 *
 * The rule is runAiJob (src/domain/aiCall.ts, tested in Jest): JSON only,
 * zod parse, one retry with a reminder of the shape, 20 seconds across both
 * tries, no retry on an API error. This file runs it against the real model
 * and logs every attempt in ai_calls: job, the model that answered, pupil_id,
 * the input the caller passes (never a name), output or error, ok, latency.
 * The API key is never logged.
 *
 * S26 (rule 13, D-64): before each try, reserve_ai_call counts today's calls
 * under a database lock and inserts the try's row, or refuses with daily_cap
 * (120 for this pupil) or global_cap (the admin's cap) and logs a cap_reached
 * row. After the try, finish_ai_call fills the row in. Two calls at once can
 * never both pass the 120th.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';

import { runAiJob, type AiJob, type JobResult, type Reservation } from '../../../src/domain/aiCall.ts';
import type { Provider } from '../../../src/domain/aiProvider.ts';
import { PUPIL_DAILY_AI_CAP } from '../../../src/domain/overview.ts';
import { askModel } from './askModel.ts';

export type CallAiOptions<T> = {
  admin: SupabaseClient;
  job: 'check' | 'overview' | 'theory' | 'handwriting';
  provider: Provider;
  anthropic: Anthropic | null;
  openrouterKey: string;
  model: string;
  system: string;
  userMessage: string;
  /** What goes in ai_calls.input: the question and the pupil's words only (rule 2), never a name. */
  loggedInput: Record<string, unknown>;
  pupilId: string;
  effort: 'low' | 'medium' | 'high';
  maxTokens: number;
  jsonSchema?: Record<string, unknown>;
  /** S40: a photo for the model (ai-read-handwriting). Sent, never logged: loggedInput holds its size and hash only. */
  image?: { mediaType: 'image/jpeg' | 'image/png'; base64: string };
  parse: AiJob<T>['parse'];
  clean?: AiJob<T>['clean'];
};

/**
 * Rule 13, in the database: a counted row for this try, or the cap that refused it.
 * Throws when the database cannot answer; runAiJob then refuses the try (fail closed).
 */
export async function reserveAiCall(
  admin: SupabaseClient,
  r: { pupilId: string; job: CallAiOptions<unknown>['job']; model: string; input: Record<string, unknown> },
): Promise<Reservation> {
  const { data, error } = await admin.rpc('reserve_ai_call', {
    p_pupil_id: r.pupilId,
    p_job: DB_JOB[r.job],
    p_model: r.model,
    p_input: r.input,
    p_pupil_cap: PUPIL_DAILY_AI_CAP,
  });
  if (error) throw new Error(`reserve_ai_call failed: ${error.code ?? ''}`);
  const d = data as { allowed?: unknown; reason?: unknown; call_id?: unknown } | null;
  if (d?.allowed === true && typeof d.call_id === 'number') return { ok: true, id: d.call_id };
  if (d?.allowed === false && (d.reason === 'daily_cap' || d.reason === 'global_cap')) return { ok: false, reason: d.reason };
  throw new Error('reserve_ai_call gave an unknown answer');
}

/** Fills in a reserved row once. A failure is printed, never thrown: the pupil's reply comes first. */
export async function finishAiCall(
  admin: SupabaseClient,
  f: { callId: number; model: string; output: Record<string, unknown>; ok: boolean; ms: number; job: string; pupilId: string },
): Promise<void> {
  const { data, error } = await admin.rpc('finish_ai_call', {
    p_call_id: f.callId,
    p_model: f.model.slice(0, 80),
    p_output: f.output,
    p_ok: f.ok,
    p_latency_ms: Math.max(0, Math.round(f.ms)),
  });
  if (error || data !== true) console.error(JSON.stringify({ outcome: 'log_failed', job: f.job, pupil_id: f.pupilId, call_id: f.callId }));
}

/** The ai_job enum names (the database says mark_theory and read_handwriting). */
const DB_JOB = { check: 'check', overview: 'overview', theory: 'mark_theory', handwriting: 'read_handwriting' } as const;

export async function callAi<T>(o: CallAiOptions<T>): Promise<JobResult<T>> {
  const result = await runAiJob<T>({
    userMessage: o.userMessage,
    parse: o.parse,
    clean: o.clean,
    reserve: (i) => reserveAiCall(o.admin, { pupilId: o.pupilId, job: o.job, model: o.model, input: { ...o.loggedInput, try: i + 1 } }),
    ask: (message, remainingMs) =>
      askModel({
        provider: o.provider,
        anthropic: o.anthropic,
        openrouterKey: o.openrouterKey,
        model: o.model,
        system: o.system,
        userMessage: message,
        effort: o.effort,
        maxTokens: o.maxTokens,
        timeoutMs: remainingMs,
        jsonSchema: o.jsonSchema,
        image: o.image,
      }),
  });
  for (const a of result.attempts) {
    if (a.callId === undefined) continue;
    await finishAiCall(o.admin, { callId: a.callId, model: a.model, output: a.logged, ok: a.ok, ms: a.ms, job: o.job, pupilId: o.pupilId });
  }
  return result;
}
