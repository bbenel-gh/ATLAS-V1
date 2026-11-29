/**
 * The marking status a pupil sees after handing in (runbook S30 item 3;
 * FR-30; D-68). No marks here: the score and the walk-through are S31. A
 * borderline answer shows "Being checked by a teacher" until an admin approves.
 */
import { z } from 'zod';

const statusSchema = z.object({
  state: z.enum(['marking', 'provisional', 'final']),
  theory: z.array(z.object({ number: z.number().int().min(1), status: z.enum(['marking', 'checking', 'marked']) })),
});

export type MarkingStatus = z.infer<typeof statusSchema>;
export type MarkingState = MarkingStatus['state'];

/** Asks again every 10 seconds while marking, for 5 minutes at most. */
export const ASK_EVERY_MS = 10_000;
const ASK_FOR_MS = 5 * 60_000;

export function parseMarkingStatus(raw: unknown): MarkingStatus | null {
  const r = statusSchema.safeParse(raw);
  return r.success ? r.data : null;
}

export const MARKING_COPY = {
  marking: 'Your theory answers are being marked.',
  provisional: 'Some answers are being checked by a teacher. Your score may go up.',
  final: 'Your paper is marked.',
  checking: (n: number) => `Theory question ${n}: Being checked by a teacher`,
} as const;

export function markingLines(s: MarkingStatus): { summary: string; questions: string[] } {
  if (s.state !== 'provisional') return { summary: MARKING_COPY[s.state], questions: [] };
  return { summary: MARKING_COPY.provisional, questions: s.theory.filter((q) => q.status === 'checking').map((q) => MARKING_COPY.checking(q.number)) };
}

/** null: the last ask failed (offline), so ask again. */
export function shouldAskAgain(state: MarkingState | null, elapsedMs: number): boolean {
  if (state === 'provisional' || state === 'final') return false;
  return elapsedMs <= ASK_FOR_MS;
}
