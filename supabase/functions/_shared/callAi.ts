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
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';

import { runAiJob, type AiJob, type JobResult } from '../../../src/domain/aiCall.ts';
import type { Provider } from '../../../src/domain/aiProvider.ts';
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
  parse: AiJob<T>['parse'];
  clean?: AiJob<T>['clean'];
  beforeTry?: AiJob<T>['beforeTry'];
};

export async function callAi<T>(o: CallAiOptions<T>): Promise<JobResult<T>> {
  const result = await runAiJob<T>({
    userMessage: o.userMessage,
    parse: o.parse,
    clean: o.clean,
    beforeTry: o.beforeTry,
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
      }),
  });
  for (const a of result.attempts) {
    const log = await o.admin.from('ai_calls').insert({
      job: o.job,
      model: a.model,
      pupil_id: o.pupilId,
      input: { ...o.loggedInput, try: a.try },
      output: a.logged,
      ok: a.ok,
      latency_ms: a.ms,
    });
    if (log.error) console.error(JSON.stringify({ outcome: 'log_failed', job: o.job, pupil_id: o.pupilId }));
  }
  return result;
}
