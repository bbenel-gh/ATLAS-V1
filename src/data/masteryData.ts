/**
 * Reading the pupil's mastery row and the celebrations this phone has shown
 * (runbook S32 item 3; D-70). Pure, so it is tested in Jest; src/data/mastery.ts
 * does the reading and writing.
 */
import { z } from 'zod';

import type { MasteryRecord } from '@/domain/mastery';

const rowSchema = z.object({
  status: z.enum(['achieved', 'confirmed', 'revision']),
  exam_attempt_id: z.string().nullable(),
  achieved_at: z.string().nullable(),
});

/** The mastery row, or null for no row or anything unreadable. */
export function parseMasteryRow(raw: unknown): MasteryRecord | null {
  const r = rowSchema.safeParse(raw);
  if (!r.success) return null;
  return { status: r.data.status, examAttemptId: r.data.exam_attempt_id, achievedAt: r.data.achieved_at };
}

/** Keys kept: enough for every retake a pupil could make in V1. */
const KEEP = 20;

export function parseSeenKeys(stored: string | null): string[] {
  if (!stored) return [];
  try {
    const v: unknown = JSON.parse(stored);
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export function addSeenKey(keys: readonly string[], key: string): string[] {
  if (keys.includes(key)) return [...keys];
  return [...keys, key].slice(-KEEP);
}
