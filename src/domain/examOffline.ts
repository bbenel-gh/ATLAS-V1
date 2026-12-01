/**
 * Starting and handing in the exam with no network (runbook S38; D-76).
 *
 * While online, the server reserves the pupil's next paper
 * (reserve_exam_paper) and the phone keeps its questions, never the key.
 * Offline, "Start exam" opens that paper on the phone clock. When the network
 * returns, claim_offline_exam creates the attempt with the phone's id, then
 * the answers and the hand-in follow (src/domain/examSync.ts).
 *
 * The server trusts the phone's times only inside limits, and the SQL and
 * submit-exam keep the same clamps (KEEP IN STEP):
 * - start: not before the paper was reserved, not after the server first
 *   heard of it;
 * - hand-in: not before the start, not after the time ran out, not after now.
 */
import { z } from 'zod';

import type { ExamItem } from './examFlow.ts';

const ms = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
};

export function clampOfflineStart(r: { phoneStartedAt: string; reservedAt: string; claimedAt: string }): string {
  const claimed = ms(r.claimedAt) ?? Date.now();
  // An unreadable reservation time sets no lower limit (never more time for the pupil).
  const reserved = ms(r.reservedAt) ?? Number.NEGATIVE_INFINITY;
  const phone = ms(r.phoneStartedAt) ?? claimed;
  return new Date(Math.max(reserved, Math.min(phone, claimed))).toISOString();
}

export function offlineHandInAt(r: { phoneHandedInAt: string | null; startedAt: string; durationSeconds: number; now: number }): string {
  const start = ms(r.startedAt) ?? r.now;
  const latest = Math.min(r.now, start + r.durationSeconds * 1000);
  const phone = ms(r.phoneHandedInAt);
  return new Date(phone === null ? latest : Math.max(start, Math.min(phone, latest))).toISOString();
}

export type ExamReservation = {
  reservationId: string;
  topicCode: string;
  paper: 'A' | 'B';
  durationSeconds: number;
  reservedAt: string;
  /** The server's clock when it answered, for the clock offset. */
  serverNow: string;
  items: ExamItem[];
};

// Strict: a reply carrying anything more (an answer key) is refused.
const itemRow = z.strictObject({
  id: z.string(),
  kind: z.enum(['objective', 'theory']),
  sort_order: z.number().int(),
  question: z.string(),
  options: z.array(z.string()).nullable(),
  marks: z.number().int(),
});

const replySchema = z.object({
  reservation_id: z.string(),
  topic_code: z.string(),
  paper: z.enum(['A', 'B']),
  duration_seconds: z.number().int().positive(),
  reserved_at: z.string(),
  server_now: z.string(),
  items: z.array(itemRow).min(1),
});

/** The reserve_exam_paper reply, or null when it is not a usable paper. */
export function parseReservation(data: unknown): ExamReservation | null {
  const r = replySchema.safeParse(data);
  if (!r.success) return null;
  const d = r.data;
  return {
    reservationId: d.reservation_id,
    topicCode: d.topic_code,
    paper: d.paper,
    durationSeconds: d.duration_seconds,
    reservedAt: d.reserved_at,
    serverNow: d.server_now,
    items: [...d.items]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({ id: i.id, kind: i.kind, sortOrder: i.sort_order, question: i.question, options: i.options ?? [], marks: i.marks })),
  };
}

export function reservationUsable(r: { topicCode: string; items: readonly unknown[] } | null, topicCode: string): boolean {
  return r !== null && r.topicCode === topicCode && r.items.length > 0;
}
