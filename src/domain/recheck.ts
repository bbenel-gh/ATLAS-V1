/**
 * The re-check save input and the sitting rule (runbook S33 items 2 to 5;
 * FR-35; CLAUDE.md rules 2 and 5; D-71). Pure TypeScript, no React. Used by the
 * save-recheck Edge Function and by the phone, so both decide the same way.
 */
import { z } from 'zod';

import { mode, pupilText } from './check.ts';
import { RECHECK_ITEM_COUNT, recheckOutcome, type RecheckAnswer } from './mastery.ts';

export const RECHECK_TIME_MAX_MS = 86_400_000;

/** What the phone sends to save-recheck. Strict: no name, no class, no verdict. */
export const saveRecheckInputSchema = z.strictObject({
  /** Made on the phone, so a resend never makes a second row. */
  answer_id: z.uuid(),
  pupil_id: z.uuid(),
  topic_code: z.string().regex(/^[A-Z0-9][A-Z0-9-]{0,39}$/),
  item_id: z.uuid(),
  answer_text: pupilText.pipe(z.string().min(1)),
  answer_mode: mode,
  reason_text: pupilText,
  reason_mode: mode,
  sure: z.boolean(),
  time_taken_ms: z.number().int().min(0).max(RECHECK_TIME_MAX_MS),
  /** true: the read-back was shown and the pupil went on. null: no read-back (fallback). */
  read_back_confirmed: z.boolean().nullable(),
  tap_answer: pupilText.nullable(),
  tap_reason: pupilText.nullable(),
  client_created_at: z.iso.datetime({ offset: true }),
});
export type SaveRecheckInput = z.infer<typeof saveRecheckInputSchema>;

export type SittingAnswer = RecheckAnswer & { itemId: string };

export type Sitting =
  | { complete: false; answered: number }
  | { complete: true; answered: number; passed: boolean; missedSegmentCodes: string[] };

/**
 * Where a re-check stands. Only items of this re-check count, and only the
 * first answer to each, in the order given. Complete once every item has one.
 */
export function recheckSitting(itemIds: readonly string[], answers: readonly SittingAnswer[]): Sitting {
  const first = new Map<string, SittingAnswer>();
  for (const a of answers) {
    if (itemIds.includes(a.itemId) && !first.has(a.itemId)) first.set(a.itemId, a);
  }
  const answered = first.size;
  if (answered < Math.max(RECHECK_ITEM_COUNT, itemIds.length)) return { complete: false, answered };
  return { complete: true, answered, ...recheckOutcome([...first.values()]) };
}
