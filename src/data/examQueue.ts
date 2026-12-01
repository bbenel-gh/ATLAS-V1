import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import { z } from 'zod';

import {
  afterExamSend,
  droppedWithStart,
  enqueueExamAnswer,
  enqueueExamStart,
  enqueueExamSubmit,
  interpretExamReply,
  type ExamAnswerJob,
  type ExamJob,
  type ExamSendOutcome,
  type ExamStartJob,
} from '@/domain/examSync';
import { ownerMatches, type RunOutcome } from '@/domain/queueRules';
import { unsavedPaperInput, type UnsavedPaper } from '@/domain/unsavedExam';
import { reduceExam } from '@/domain/examFlow';
import { phoneToServer, remaining, shouldAutoSubmit } from '@/domain/examTimer';

import { loadSavedExam, saveExam } from './exam';

import { meteredFetch } from './dataMeter';
import type { Json } from './database.types';
import { getEnv } from './env';
import { signedInUserId, withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/**
 * Exam answers and the hand-in: on the phone first, then sent in order
 * (runbook S29 items 6 and 10; D-67). Rules in src/domain/examSync.ts. Kept
 * per auth user. A paper handed in offline is handed in when the network
 * returns; the server keeps the time it ran out.
 */

const SUBMIT_WAIT_MS = 30_000;
const key = (userId: string) => `atlas.examQueue.${userId}`;

async function readQueue(userId: string): Promise<ExamJob[]> {
  try {
    const text = await AsyncStorage.getItem(key(userId));
    const list = text ? (JSON.parse(text) as unknown) : [];
    return Array.isArray(list) ? (list as ExamJob[]) : [];
  } catch {
    return [];
  }
}

async function writeQueue(userId: string, list: ExamJob[]): Promise<void> {
  if (list.length === 0) await AsyncStorage.removeItem(key(userId));
  else await AsyncStorage.setItem(key(userId), JSON.stringify(list));
}

// One change at a time, so a fast tap never loses an answer between read and write.
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(run: () => Promise<T>): Promise<T> {
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

export function queueExamAnswer(job: Omit<ExamAnswerJob, 'kind'>): Promise<void> {
  return locked(async () => {
    const userId = await signedInUserId();
    if (userId) await writeQueue(userId, enqueueExamAnswer(await readQueue(userId), { kind: 'answer', ...job }));
  });
}

/**
 * handedInAt is the phone's time as server time. The server takes it only for
 * a paper started offline, clamped (S38, D-76); otherwise it keeps its own.
 */
export function queueExamSubmit(attemptId: string, auto: boolean, handedInAt?: string): Promise<void> {
  return locked(async () => {
    const userId = await signedInUserId();
    if (userId) await writeQueue(userId, enqueueExamSubmit(await readQueue(userId), attemptId, auto, handedInAt));
  });
}

/** S38 (D-76): a paper opened offline. Its claim goes before its answers and hand-in. */
export function queueExamStart(job: Omit<ExamStartJob, 'kind'>): Promise<void> {
  return locked(async () => {
    const userId = await signedInUserId();
    if (userId) await writeQueue(userId, enqueueExamStart(await readQueue(userId), { kind: 'start', ...job }));
  });
}

const claimReply = z.object({ outcome: z.enum(['claimed', 'stale', 'not_open_yet', 'another_open']) });

/**
 * A refused offline paper (its reservation was used or replaced elsewhere, or
 * another paper is open) can never become an attempt. S39 (D-77): the whole
 * paper is kept on the phone under its own key and sent to
 * report_unsaved_exam, which keeps it for the admin with an exam_unsaved
 * flag. It leaves the phone only once the server has it.
 */
const unsavedKey = (userId: string) => `atlas.examUnsaved.${userId}`;

async function readUnsaved(userId: string): Promise<UnsavedPaper[]> {
  try {
    const list = JSON.parse((await AsyncStorage.getItem(unsavedKey(userId))) ?? '[]') as unknown;
    return Array.isArray(list) ? (list as UnsavedPaper[]) : [];
  } catch {
    return [];
  }
}

async function writeUnsaved(userId: string, list: UnsavedPaper[]): Promise<void> {
  if (list.length === 0) await AsyncStorage.removeItem(unsavedKey(userId));
  else await AsyncStorage.setItem(unsavedKey(userId), JSON.stringify(list));
}

async function keepRefusedPaper(userId: string, start: ExamStartJob, jobs: ExamJob[]): Promise<void> {
  const paper = unsavedPaperInput(start, jobs);
  const list = await readUnsaved(userId);
  if (!list.some((p) => p.client_id === paper.client_id)) await writeUnsaved(userId, [...list, paper]);
}

/** How many refused papers wait on this phone (the dev queue view). */
export async function unsavedPapersWaiting(userId: string): Promise<number> {
  return (await readUnsaved(userId)).length;
}

async function sendUnsaved(paper: UnsavedPaper): Promise<'ok' | 'offline' | 'refused'> {
  try {
    const r = await withTimeout((signal) =>
      supabase
        .rpc('report_unsaved_exam', {
          p_client_id: paper.client_id,
          p_reservation_id: paper.reservation_id,
          p_started_at: paper.started_at,
          p_handed_in_at: paper.handed_in_at as string,
          p_answers: paper.answers as unknown as Json,
        })
        .abortSignal(signal),
    );
    if (!r.error) return 'ok';
    return r.error.code === '42501' || r.error.code === '22023' ? 'refused' : 'offline';
  } catch {
    return 'offline';
  }
}

/** True while the paper's hand-in still waits on this phone. */
export async function submitPending(attemptId: string): Promise<boolean> {
  const userId = await signedInUserId();
  if (!userId) return false;
  return (await readQueue(userId)).some((j) => j.kind === 'submit' && j.attemptId === attemptId);
}

async function sendOne(job: ExamJob): Promise<ExamSendOutcome> {
  try {
    if (job.kind === 'start') {
      const r = await withTimeout((signal) =>
        supabase
          .rpc('claim_offline_exam', { p_attempt_id: job.attemptId, p_reservation_id: job.reservationId, p_started_at: job.startedAt })
          .abortSignal(signal),
      );
      if (r.error) return r.error.code === '42501' ? 'rejected' : 'offline';
      const outcome = claimReply.safeParse(r.data);
      if (!outcome.success) return 'server';
      // not_open_yet: the parts finished offline are still on their way; try again later.
      if (outcome.data.outcome === 'not_open_yet') return 'server';
      return outcome.data.outcome === 'claimed' ? 'ok' : 'rejected';
    }
    if (job.kind === 'answer') {
      const r = await withTimeout((signal) =>
        supabase
          // The generated types mark every argument non-null; SQL takes null for the other kind of answer.
          .rpc('save_exam_answer', {
            p_attempt_id: job.attemptId,
            p_item_id: job.itemId,
            p_answer: job.text as string,
            p_option: job.option as number,
          })
          .abortSignal(signal),
      );
      if (!r.error) return 'ok';
      // 42501: the paper is closed; 22023: an answer of the wrong shape. Neither will ever go.
      return r.error.code === '42501' || r.error.code === '22023' ? 'rejected' : 'offline';
    }
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const userId = data.session?.user.id;
    if (!token || !userId) return 'offline';
    const pupil = await withTimeout((signal) => supabase.from('pupils').select('id').eq('user_id', userId).abortSignal(signal).maybeSingle());
    if (pupil.error || !pupil.data) return 'offline';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SUBMIT_WAIT_MS);
    try {
      const { supabaseUrl, supabaseAnonKey } = getEnv();
      const res = await meteredFetch(`${supabaseUrl}/functions/v1/submit-exam`, {
        method: 'POST',
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pupil_id: pupil.data.id,
          attempt_id: job.attemptId,
          auto: job.auto,
          ...(job.handedInAt ? { handed_in_at: job.handedInAt } : {}),
        }),
        signal: controller.signal,
      });
      return interpretExamReply({ kind: 'reply', status: res.status });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return 'offline';
  }
}

let inFlight: Promise<RunOutcome> | null = null;

/** Sends what is waiting, oldest first. Stops at the first offline or server trouble. Timing: src/data/offlineQueue.ts (S39). */
export function syncExam(): Promise<RunOutcome> {
  inFlight ??= sendPending().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/**
 * Reopened after the time ran out (runbook S29 item 7): the paper on this
 * phone is handed in at once, automatically, before anything else is sent.
 * Offline, the phone clock and the last measured offset tell the time.
 */
export async function handInIfTimeIsUp(): Promise<void> {
  const saved = await loadSavedExam();
  if (!saved || saved.state.handIn !== 'none') return;
  const left = remaining(saved.startedAt, saved.durationSeconds, phoneToServer(Date.now(), saved.offsetMs));
  if (!shouldAutoSubmit(left)) return;
  await saveExam({ ...saved, state: reduceExam(saved.state, { type: 'timeUp' }, saved.items) });
  await queueExamSubmit(saved.attemptId, true, phoneToServer(Date.now(), saved.offsetMs));
}

async function sendPending(): Promise<RunOutcome> {
  const userId = await signedInUserId();
  if (!userId) return { outcome: 'empty' };
  await handInIfTimeIsUp().catch(() => undefined);
  const hadJobs = (await readQueue(userId)).length > 0 || (await readUnsaved(userId)).length > 0;
  if (!hadJobs) return { outcome: 'empty' };
  for (;;) {
    const job = (await readQueue(userId))[0];
    if (!job) break;
    if (!ownerMatches(userId, await signedInUserId())) return { outcome: 'blocked', error: 'session changed' };
    const outcome = await sendOne(job);
    if (outcome === 'rejected') console.warn('exam job refused', job.kind);
    if (outcome === 'rejected' && job.kind === 'start') await keepRefusedPaper(userId, job, droppedWithStart(await readQueue(userId), job));
    await locked(async () => writeQueue(userId, afterExamSend(await readQueue(userId), job, outcome)));
    if (outcome === 'offline' || outcome === 'server') return { outcome: 'blocked', error: outcome };
  }
  for (const paper of await readUnsaved(userId)) {
    if (!ownerMatches(userId, await signedInUserId())) return { outcome: 'blocked', error: 'session changed' };
    const sent = await sendUnsaved(paper);
    if (sent === 'ok') {
      await writeUnsaved(userId, (await readUnsaved(userId)).filter((p) => p.client_id !== paper.client_id));
      continue;
    }
    // Refused (no consent, or a shape the server will not take): kept on the phone, never dropped.
    if (sent === 'refused') Sentry.captureMessage('Unsaved exam paper refused', { level: 'warning' });
    return { outcome: 'blocked', error: sent };
  }
  return { outcome: 'sent' };
}
