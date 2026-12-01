/**
 * A paper whose phone never came back (BL-17, D-80).
 *
 * A pupil who signs in again is never stuck: start_exam gives back the open
 * paper and the phone hands it in at once (S29). This rule is for the pupil
 * who never returns, so their paper still gets a total, a mastery decision
 * and stops showing as open on the dashboard.
 *
 * Answers made in time but sent late are accepted only while the paper is
 * open, so the server waits 7 days after the time ran out. A phone offline
 * for less than a week never loses its answers. The hand-in time is the
 * moment the time ran out (offlineHandInAt with no phone time).
 *
 * The SQL in supabase/migrations/*_close_abandoned_exams.sql keeps the same 7 days.
 */
export const ABANDONED_AFTER_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The moment an open paper counts as abandoned. */
export function abandonedFrom(startedAt: string, durationSeconds: number): string {
  const start = Date.parse(startedAt);
  if (Number.isNaN(start)) throw new Error('the start time cannot be read');
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1) throw new Error('the paper time must be a whole number of seconds above 0');
  return new Date(start + durationSeconds * 1000 + ABANDONED_AFTER_DAYS * DAY_MS).toISOString();
}

export function isAbandoned(paper: { startedAt: string; durationSeconds: number; submittedAt: string | null }, now: number): boolean {
  if (paper.submittedAt !== null) return false;
  return now >= Date.parse(abandonedFrom(paper.startedAt, paper.durationSeconds));
}
