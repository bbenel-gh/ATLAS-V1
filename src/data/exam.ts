import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { z } from 'zod';

import { initialExam, type ExamItem, type ExamState } from '@/domain/examFlow';
import { parseReservation, reservationUsable, type ExamReservation } from '@/domain/examOffline';
import { clockOffset, phoneToServer } from '@/domain/examTimer';
import { parseMarkingStatus, type MarkingStatus } from '@/domain/markingStatus';

import { signedInUserId, withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/**
 * The exam's server calls and its copy on the phone (runbook S29; D-67).
 *
 * start_exam opens (or resumes) the pupil's paper and gives the server's
 * start time; get_exam_items gives the questions without the key. The whole
 * exam (paper, questions, answers, clock offset) is kept on the phone at once,
 * per auth user, so a closed app reopens where it was, offline too, and a
 * paper past its time is handed in on reopening.
 */

export type StartedExam = {
  attemptId: string;
  topicCode: string;
  paper: 'A' | 'B';
  startedAt: string;
  durationSeconds: number;
  /** Server time minus phone time, measured on the start call. */
  offsetMs: number;
};

/** startedOffline (S38, D-76): opened on the phone from a reservation; the server hears of it through the queue. */
export type SavedExam = StartedExam & { items: ExamItem[]; state: ExamState; startedOffline?: boolean };

export type StartOutcome =
  | { kind: 'ok'; exam: StartedExam }
  | { kind: 'locked' }
  | { kind: 'anotherOpen' }
  | { kind: 'offline' };

const startReply = z.object({
  attempt_id: z.string(),
  paper: z.enum(['A', 'B']),
  started_at: z.string(),
  duration_seconds: z.number().int().positive(),
  server_now: z.string(),
});

export async function startExam(topicCode: string): Promise<StartOutcome> {
  try {
    const sent = Date.now();
    const r = await withTimeout((signal) => supabase.rpc('start_exam', { p_topic_code: topicCode }).abortSignal(signal));
    const received = Date.now();
    if (r.error) {
      if (r.error.code === '42501') return { kind: 'locked' };
      if (r.error.code === '55000') return { kind: 'anotherOpen' };
      return { kind: 'offline' };
    }
    const d = startReply.parse(r.data);
    return {
      kind: 'ok',
      exam: {
        attemptId: d.attempt_id,
        topicCode,
        paper: d.paper,
        startedAt: d.started_at,
        durationSeconds: d.duration_seconds,
        offsetMs: clockOffset({ phoneSentAt: sent, serverAt: Date.parse(d.server_now), phoneReceivedAt: received }),
      },
    };
  } catch {
    return { kind: 'offline' };
  }
}

/** The clock offset measured again (on reopening). Null when offline. */
export async function measureOffset(): Promise<number | null> {
  try {
    const sent = Date.now();
    const r = await withTimeout((signal) => supabase.rpc('server_time').abortSignal(signal));
    const received = Date.now();
    if (r.error || typeof r.data !== 'string') return null;
    return clockOffset({ phoneSentAt: sent, serverAt: Date.parse(r.data), phoneReceivedAt: received });
  } catch {
    return null;
  }
}

const itemRow = z.object({
  id: z.string(),
  kind: z.enum(['objective', 'theory']),
  sort_order: z.number().int(),
  question: z.string(),
  options: z.array(z.string()).nullable(),
  marks: z.number().int(),
});

/** The questions of the pupil's own paper, with no answer key (S06). Null when offline. */
export async function fetchExamItems(attemptId: string): Promise<ExamItem[] | null> {
  try {
    const r = await withTimeout((signal) => supabase.rpc('get_exam_items', { p_attempt_id: attemptId }).abortSignal(signal));
    if (r.error) return null;
    return z.array(itemRow).parse(r.data).map((i) => ({
      id: i.id,
      kind: i.kind,
      sortOrder: i.sort_order,
      question: i.question,
      options: i.options ?? [],
      marks: i.marks,
    }));
  } catch {
    return null;
  }
}

/** S30: how marking of a handed-in paper is going (no marks), or null when it cannot be asked. */
export async function fetchMarkingStatus(attemptId: string): Promise<MarkingStatus | null> {
  try {
    const r = await withTimeout((signal) => supabase.rpc('exam_marking_status', { p_attempt_id: attemptId }).abortSignal(signal));
    if (r.error) return null;
    return parseMarkingStatus(r.data);
  } catch {
    return null;
  }
}

const key = (userId: string) => `atlas.exam.${userId}`;

/** The exam on this phone for the signed-in pupil, if any. */
export async function loadSavedExam(): Promise<SavedExam | null> {
  const userId = await signedInUserId();
  if (!userId) return null;
  try {
    const text = await AsyncStorage.getItem(key(userId));
    const saved = text ? (JSON.parse(text) as SavedExam) : null;
    return saved && typeof saved.attemptId === 'string' ? saved : null;
  } catch {
    return null;
  }
}

export async function saveExam(exam: SavedExam): Promise<void> {
  const userId = await signedInUserId();
  if (userId) await AsyncStorage.setItem(key(userId), JSON.stringify(exam));
}

export async function clearSavedExam(attemptId: string): Promise<void> {
  const userId = await signedInUserId();
  if (!userId) return;
  const saved = await loadSavedExam();
  if (saved?.attemptId === attemptId) await AsyncStorage.removeItem(key(userId));
}

export type ExamOutline = { paper: 'A' | 'B'; minutes: number; objective: number; theory: number };
const outlineReply = z.object({
  paper: z.enum(['A', 'B']),
  duration_minutes: z.number().int().positive(),
  objective: z.number().int(),
  theory: z.number().int(),
});

/** The paper the pupil would sit, for the rules card. Null when offline or unknown. */
export async function fetchExamOutline(topicCode: string): Promise<ExamOutline | null> {
  try {
    const r = await withTimeout((signal) => supabase.rpc('exam_outline', { p_topic_code: topicCode }).abortSignal(signal));
    if (r.error || r.data === null) return null;
    const d = outlineReply.parse(r.data);
    return { paper: d.paper, minutes: d.duration_minutes, objective: d.objective, theory: d.theory };
  } catch {
    return null;
  }
}

// S38 (D-76): the exam with no network. -----------------------------------------

/** A reservation kept on the phone, with the clock offset measured when it came. */
export type KeptReservation = ExamReservation & { offsetMs: number };

const reservationKey = (userId: string, topicCode: string) => `atlas.examReservation.${userId}.${topicCode}`;

/**
 * Asks the server to reserve the pupil's next paper in this topic and keeps
 * it on the phone (questions only, never the key). Called while online: when
 * the topic is downloaded and on each topic visit. False when it could not.
 */
export async function reserveExamPaper(topicCode: string): Promise<boolean> {
  const userId = await signedInUserId();
  if (!userId) return false;
  try {
    const sent = Date.now();
    const r = await withTimeout((signal) => supabase.rpc('reserve_exam_paper', { p_topic_code: topicCode }).abortSignal(signal));
    const received = Date.now();
    if (r.error) return false;
    const reservation = parseReservation(r.data);
    if (!reservation || reservation.topicCode !== topicCode) return false;
    const kept: KeptReservation = {
      ...reservation,
      offsetMs: clockOffset({ phoneSentAt: sent, serverAt: Date.parse(reservation.serverNow), phoneReceivedAt: received }),
    };
    await AsyncStorage.setItem(reservationKey(userId, topicCode), JSON.stringify(kept));
    return true;
  } catch {
    return false;
  }
}

export async function loadReservation(topicCode: string): Promise<KeptReservation | null> {
  const userId = await signedInUserId();
  if (!userId) return null;
  try {
    const text = await AsyncStorage.getItem(reservationKey(userId, topicCode));
    const kept = text ? (JSON.parse(text) as KeptReservation) : null;
    return kept && reservationUsable(kept, topicCode) && typeof kept.reservationId === 'string' ? kept : null;
  } catch {
    return null;
  }
}

/** Used once: a reservation is never opened twice on this phone. Also after an online start, which voids it on the server. */
export async function dropReservation(topicCode: string): Promise<void> {
  const userId = await signedInUserId();
  if (userId) await AsyncStorage.removeItem(reservationKey(userId, topicCode)).catch(() => undefined);
}

/** The rules card from the reserved paper, for when exam_outline cannot be asked. */
export function outlineFromReservation(r: ExamReservation): ExamOutline {
  return {
    paper: r.paper,
    minutes: Math.round(r.durationSeconds / 60),
    objective: r.items.filter((i) => i.kind === 'objective').length,
    theory: r.items.filter((i) => i.kind === 'theory').length,
  };
}

/** The rules card: the server's when online, else the reserved paper's. Null when neither. */
export async function loadExamOutline(topicCode: string): Promise<ExamOutline | null> {
  const online = await fetchExamOutline(topicCode);
  if (online) return online;
  const kept = await loadReservation(topicCode);
  return kept ? outlineFromReservation(kept) : null;
}

/**
 * Opens the reserved paper on the phone: a new attempt id, the start time on
 * the phone clock turned into server time with the offset measured at the
 * reservation, and the questions kept with it. Saved before the first
 * question shows. The caller queues the start job (examQueue.queueExamStart).
 */
export async function startExamOffline(topicCode: string): Promise<{ exam: SavedExam; reservationId: string } | null> {
  const kept = await loadReservation(topicCode);
  if (!kept) return null;
  const exam: SavedExam = {
    attemptId: randomUUID(),
    topicCode,
    paper: kept.paper,
    startedAt: phoneToServer(Date.now(), kept.offsetMs),
    durationSeconds: kept.durationSeconds,
    offsetMs: kept.offsetMs,
    items: kept.items,
    state: initialExam(kept.items),
    startedOffline: true,
  };
  await saveExam(exam);
  await dropReservation(topicCode);
  return { exam, reservationId: kept.reservationId };
}
