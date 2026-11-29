import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import {
  afterExamSend,
  enqueueExamAnswer,
  enqueueExamSubmit,
  interpretExamReply,
  type ExamAnswerJob,
  type ExamJob,
  type ExamSendOutcome,
} from '@/domain/examSync';
import { reduceExam } from '@/domain/examFlow';
import { phoneToServer, remaining, shouldAutoSubmit } from '@/domain/examTimer';

import { loadSavedExam, saveExam } from './exam';

import { getEnv } from './env';
import { signedInUserId, withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/**
 * Exam answers and the hand-in: on the phone first, then sent in order
 * (runbook S29 items 6 and 10; D-67). Rules in src/domain/examSync.ts. Kept
 * per auth user. A paper handed in offline is handed in when the network
 * returns; the server keeps the time it ran out.
 */

const RETRY_MS = 10_000;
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

export function queueExamSubmit(attemptId: string, auto: boolean): Promise<void> {
  return locked(async () => {
    const userId = await signedInUserId();
    if (userId) await writeQueue(userId, enqueueExamSubmit(await readQueue(userId), attemptId, auto));
  });
}

/** True while the paper's hand-in still waits on this phone. */
export async function submitPending(attemptId: string): Promise<boolean> {
  const userId = await signedInUserId();
  if (!userId) return false;
  return (await readQueue(userId)).some((j) => j.kind === 'submit' && j.attemptId === attemptId);
}

async function sendOne(job: ExamJob): Promise<ExamSendOutcome> {
  try {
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
      const res = await fetch(`${supabaseUrl}/functions/v1/submit-exam`, {
        method: 'POST',
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ pupil_id: pupil.data.id, attempt_id: job.attemptId, auto: job.auto }),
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

let inFlight: Promise<void> | null = null;

/** Sends what is waiting, oldest first. Stops at the first offline or server trouble. */
export function syncExam(): Promise<void> {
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
  await queueExamSubmit(saved.attemptId, true);
}

async function sendPending(): Promise<void> {
  const userId = await signedInUserId();
  if (!userId) return;
  await handInIfTimeIsUp().catch(() => undefined);
  for (;;) {
    const job = (await readQueue(userId))[0];
    if (!job) return;
    const outcome = await sendOne(job);
    if (outcome === 'rejected') console.warn('exam job refused', job.kind);
    await locked(async () => writeQueue(userId, afterExamSend(await readQueue(userId), job, outcome)));
    if (outcome === 'offline' || outcome === 'server') return;
  }
}

let started = false;

/** Once per app run: retry every 10 seconds and whenever the app comes back. */
export function startExamSync(): void {
  if (started) return;
  started = true;
  setInterval(() => void syncExam(), RETRY_MS);
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncExam();
  });
  void syncExam();
}
