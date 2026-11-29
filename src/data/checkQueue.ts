import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import type { PhoneMode } from '@/domain/check';
import { CHECK_TEXT_MAX } from '@/domain/check';
import { checkQueueNext, interpretRecordReply, isDue, shouldQueueCheck, type CheckSendOutcome } from '@/domain/checkQueue';

import { postAiFunction } from './aiClient';
import { signedInUserId, withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/**
 * Typed answers checked later (runbook S27 item 2; CLAUDE.md rules 5 and 14; D-65).
 *
 * When a check ends in a fallback and the pupil typed the answer or the reason,
 * the words wait here, on the phone. When the network returns they go to
 * ai-check with record_only: the call is logged for the record, and a
 * safeguarding result still raises the flag and the email. Nothing the pupil
 * already saw changes (D-56): the reply is not shown.
 *
 * Its own queue, apart from lessonQueue, so a 20-second AI call never holds up
 * saving attempts. Kept per auth user, so a shared phone never sends one
 * pupil's words as another. Keep or drop rules: src/domain/checkQueue.ts.
 */

export type QueuedCheck = {
  /** The attempt id the words were typed under (before the fallback's fresh id). */
  attemptId: string;
  segmentCode: string;
  tryNumber: number;
  questionId: string;
  answerText: string;
  answerMode: PhoneMode;
  reasonText: string;
  reasonMode: PhoneMode;
  /** S33 (D-71): the question is a re-check item. */
  recheck?: boolean;
  createdAt: string;
  sends: number;
  notBefore: string | null;
};

const RETRY_MS = 15_000;
const key = (userId: string) => `atlas.checkQueue.${userId}`;

async function readQueue(userId: string): Promise<QueuedCheck[]> {
  try {
    const text = await AsyncStorage.getItem(key(userId));
    const list = text ? (JSON.parse(text) as unknown) : [];
    return Array.isArray(list) ? (list as QueuedCheck[]).filter((i) => typeof i?.attemptId === 'string') : [];
  } catch {
    return [];
  }
}

async function writeQueue(userId: string, list: QueuedCheck[]): Promise<void> {
  if (list.length === 0) await AsyncStorage.removeItem(key(userId));
  else await AsyncStorage.setItem(key(userId), JSON.stringify(list));
}

export type CheckToRecord = Omit<QueuedCheck, 'createdAt' | 'sends' | 'notBefore'>;

/** Keeps typed words that could not be checked. Two taps are never kept. Never throws. */
export async function queueCheckForRecord(c: CheckToRecord): Promise<void> {
  try {
    if (!shouldQueueCheck(c.answerMode, c.reasonMode)) return;
    const userId = await signedInUserId();
    if (!userId) return;
    const list = await readQueue(userId);
    if (list.some((i) => i.attemptId === c.attemptId)) return;
    const item: QueuedCheck = {
      ...c,
      answerText: c.answerText.slice(0, CHECK_TEXT_MAX),
      reasonText: c.reasonText.slice(0, CHECK_TEXT_MAX),
      createdAt: new Date().toISOString(),
      sends: 0,
      notBefore: null,
    };
    await writeQueue(userId, [...list, item]);
  } catch {
    // The pupil carries on with the taps whatever happens here (rule 5).
  }
}

async function sendOne(item: QueuedCheck): Promise<CheckSendOutcome> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return 'offline';
    const userId = data.session?.user.id ?? '';
    const pupil = await withTimeout((signal) =>
      supabase.from('pupils').select('id').eq('user_id', userId).abortSignal(signal).maybeSingle(),
    );
    if (pupil.error || !pupil.data) return 'offline';
    const reply = await postAiFunction('ai-check', token, {
      pupil_id: pupil.data.id,
      segment_code: item.segmentCode,
      try_number: item.tryNumber,
      question_id: item.questionId,
      answer_text: item.answerText,
      answer_mode: item.answerMode,
      reason_text: item.reasonText,
      reason_mode: item.reasonMode,
      attempt_id: item.attemptId,
      record_only: true,
      ...(item.recheck ? { recheck: true } : {}),
    });
    return interpretRecordReply(reply);
  } catch {
    return 'offline';
  }
}

let inFlight: Promise<void> | null = null;

/** Sends what is due, oldest first. Stops at the first offline or server trouble. */
export function syncChecks(): Promise<void> {
  inFlight ??= sendPending().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function sendPending(): Promise<void> {
  const userId = await signedInUserId();
  if (!userId) return;
  for (const item of await readQueue(userId)) {
    const now = new Date();
    if (!isDue(item, now)) continue;
    const outcome = await sendOne(item);
    const step = checkQueueNext(item, outcome, now);
    const latest = await readQueue(userId);
    await writeQueue(
      userId,
      step.action === 'done'
        ? latest.filter((i) => i.attemptId !== item.attemptId)
        : latest.map((i) => (i.attemptId === item.attemptId ? { ...i, sends: step.sends, notBefore: step.notBefore } : i)),
    );
    if (outcome === 'offline' || outcome === 'server') return;
  }
}

let started = false;

/** Once per app run: retry every 15 seconds and whenever the app comes back. */
export function startCheckSync(): void {
  if (started) return;
  started = true;
  setInterval(() => void syncChecks(), RETRY_MS);
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncChecks();
  });
  void syncChecks();
}
