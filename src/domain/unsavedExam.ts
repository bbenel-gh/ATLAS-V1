/**
 * An offline exam paper the server refused to open (its reservation was used
 * or replaced elsewhere, or another paper was open; D-76 (2)). Nothing the
 * pupil wrote is lost: the phone sends the paper to report_unsaved_exam,
 * which keeps it for the admin and raises an "exam_unsaved" flag (D-77).
 * Idempotent on the phone's attempt id.
 */
import { z } from 'zod';

import type { ExamJob, ExamStartJob } from './examSync.ts';

export const unsavedPaperSchema = z.strictObject({
  client_id: z.string().uuid(),
  reservation_id: z.string().uuid(),
  started_at: z.string(),
  handed_in_at: z.string().nullable(),
  answers: z
    .array(
      z.strictObject({
        item_id: z.string().uuid(),
        option: z.number().int().min(0).nullable(),
        text: z.string().max(4000).nullable(),
      }),
    )
    .max(200),
});

export type UnsavedPaper = z.infer<typeof unsavedPaperSchema>;

export function unsavedPaperInput(start: ExamStartJob, jobs: readonly ExamJob[]): UnsavedPaper {
  const mine = jobs.filter((j) => j.attemptId === start.attemptId);
  const submit = mine.find((j) => j.kind === 'submit');
  return {
    client_id: start.attemptId,
    reservation_id: start.reservationId,
    started_at: start.startedAt,
    handed_in_at: submit?.kind === 'submit' ? (submit.handedInAt ?? null) : null,
    answers: mine.flatMap((j) => (j.kind === 'answer' ? [{ item_id: j.itemId, option: j.option, text: j.text }] : [])),
  };
}
