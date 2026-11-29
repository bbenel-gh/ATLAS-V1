/**
 * Marks the theory answers of one handed-in paper (runbook S30; FR-30;
 * CLAUDE.md rules 2, 3, 9, 13, 14; D-68). Used by submit-exam (in the
 * background after it replies) and by ai-mark-theory (the pg_cron sweep and
 * scripts). The rules are src/domain/theoryMark.ts; the call is callAi.ts, so
 * every try is capped, limited to 20 seconds and logged in ai_calls.
 *
 * Each answer is claimed in the database first (claim_theory_answers), so two
 * markers never mark it at once, and saved only if it still has no mark
 * (save_theory_mark), so a stored mark is never replaced by a machine. An empty
 * answer is 0 with no AI call; a failed call is 0 provisional and borderline.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { callAi } from './callAi.ts';
import { kickAlerts } from './kickAlerts.ts';
import { pickProvider } from '../../../src/domain/aiProvider.ts';
import {
  buildTheoryUserMessage,
  fallbackMark,
  markFromModel,
  markWithoutAi,
  parseTheoryOutput,
  theoryLoggedInput,
  THEORY_MODEL,
  THEORY_SYSTEM_PROMPT,
  type TheoryItem,
  type TheoryMark,
} from '../../../src/domain/theoryMark.ts';

const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const openrouterKey = Deno.env.get('OPENROUTER_API_KEY') ?? '';
const provider = pickProvider({ anthropicKey: apiKey, openrouterKey, openrouterModels: Deno.env.get('OPENROUTER_MODELS') });
const anthropic = provider.kind === 'anthropic' ? new Anthropic({ apiKey, maxRetries: 0 }) : null;

/** For Claude structured outputs; parseTheoryOutput still checks the reply. */
const OUTPUT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    points: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, awarded: { type: 'number' }, evidence: { type: 'string' } },
        required: ['id', 'awarded', 'evidence'],
        additionalProperties: false,
      },
    },
    total: { type: 'number' },
    borderline: { type: 'boolean' },
    credited: { type: 'array', items: { type: 'string' } },
    missing: { type: 'array', items: { type: 'string' } },
    safeguarding: { type: 'boolean' },
  },
  required: ['points', 'total', 'borderline', 'credited', 'missing', 'safeguarding'],
  additionalProperties: false,
};

/** exam_item_keys.scheme_points as the import writes it (scripts/lib/contentImport.ts). */
const schemeSchema = z.array(z.object({ text: z.string(), marks: z.number().int().min(1) })).min(1);

const claimSchema = z.object({
  answer_id: z.string(),
  pupil_id: z.string(),
  sort_order: z.number(),
  question: z.string(),
  marks: z.number().int().min(1),
  scheme_points: z.unknown(),
  answer: z.string().nullable(),
});

export type MarkSummary = { claimed: number; saved: number; aiCalls: number; safeguarding: number; failed: number };

/** What is kept in exam_answers.ai_notes: no name, nothing the pupil did not write but the notes. */
function notesFor(mark: TheoryMark): Record<string, unknown> {
  return {
    points: mark.points,
    credited: mark.credited,
    missing: mark.missing,
    reasons: mark.reasons,
    source: mark.source,
    ...(mark.fallbackReason ? { fallback_reason: mark.fallbackReason } : {}),
    safeguarding: mark.safeguarding,
    model: mark.source === 'ai' ? THEORY_MODEL : null,
  };
}

async function markOne(admin: SupabaseClient, row: z.infer<typeof claimSchema>, summary: MarkSummary, url: string, serviceKey: string) {
  const scheme = schemeSchema.safeParse(row.scheme_points);
  if (!scheme.success) throw new Error('a theory item has no scheme points');
  const item: TheoryItem = { question: row.question, marks: row.marks, schemePoints: scheme.data.map((p) => ({ point: p.text, marks: p.marks })) };
  const answer = row.answer ?? '';

  let mark = markWithoutAi(item, row.answer);
  if (!mark) {
    summary.aiCalls += 1;
    const result = await callAi({
      admin,
      job: 'theory',
      provider,
      anthropic,
      openrouterKey,
      model: THEORY_MODEL,
      system: THEORY_SYSTEM_PROMPT,
      userMessage: buildTheoryUserMessage(item, answer.slice(0, 4000)),
      loggedInput: theoryLoggedInput(row.answer_id, item, answer),
      pupilId: row.pupil_id,
      effort: 'medium',
      maxTokens: 1200,
      jsonSchema: OUTPUT_JSON_SCHEMA,
      parse: (text) => parseTheoryOutput(text, item),
    });
    mark = 'ok' in result ? markFromModel(item, answer, result.output) : fallbackMark(item, result.reason);
  }

  const saved = await admin.rpc('save_theory_mark', {
    p_answer_id: row.answer_id,
    p_marks: mark.marks,
    p_borderline: mark.borderline,
    p_safeguarding: mark.safeguarding,
    p_notes: notesFor(mark),
  });
  if (saved.error) throw new Error(`save_theory_mark failed: ${saved.error.code ?? ''}`);
  if ((saved.data as { saved?: boolean } | null)?.saved) summary.saved += 1;
  if (mark.safeguarding) {
    summary.safeguarding += 1;
    kickAlerts(url, serviceKey);
  }
}

/** Marks every claimable theory answer of the paper, all at once (each within its own 20 seconds). */
export async function markTheoryAnswers(admin: SupabaseClient, attemptId: string, url: string, serviceKey: string): Promise<MarkSummary> {
  const summary: MarkSummary = { claimed: 0, saved: 0, aiCalls: 0, safeguarding: 0, failed: 0 };
  const claimed = await admin.rpc('claim_theory_answers', { p_attempt_id: attemptId });
  if (claimed.error) throw new Error(`claim_theory_answers failed: ${claimed.error.code ?? ''}`);
  const rows = z.array(claimSchema).parse(claimed.data ?? []);
  summary.claimed = rows.length;
  const results = await Promise.allSettled(rows.map((r) => markOne(admin, r, summary, url, serviceKey)));
  for (const r of results) {
    if (r.status === 'rejected') {
      summary.failed += 1;
      // The claim runs out after 3 minutes and the pg_cron sweep tries again.
      console.error(JSON.stringify({ outcome: 'theory_mark_failed', attempt_id: attemptId, reason: r.reason instanceof Error ? r.reason.message : 'unknown' }));
    }
  }
  return summary;
}
