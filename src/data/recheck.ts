import AsyncStorage from '@react-native-async-storage/async-storage';

import { snoozeUntil } from '@/domain/mastery';

import { getEnv } from './env';
import { queueLessonJob, type QueuedRecheckAnswer } from './lessonQueue';
import { signedInUserId, withTimeout } from './pupilAuth';
import { parseRecheckDue, parseRecheckItems, type RecheckDueTopic, type RecheckItem } from './recheckData';
import { supabase } from './supabase';

/**
 * The phone side of the re-check (runbook S33; FR-35; CLAUDE.md rule 5; D-71).
 * Items come through get_recheck_items (no answer key). Due is decided by the
 * server's clock (recheck_due). Answers go through the lesson write queue to
 * save-recheck, so they wait on the phone when offline. "Later today" is kept
 * on the phone per pupil.
 */

/** Due re-checks, or null when they could not be read (offline). */
export async function fetchRecheckDue(): Promise<RecheckDueTopic[] | null> {
  try {
    const r = await withTimeout((signal) => supabase.rpc('recheck_due').abortSignal(signal));
    return r.error ? null : parseRecheckDue(r.data);
  } catch {
    return null;
  }
}

/** The topic's re-check items, kept on the phone once read, so the re-check works offline. */
export async function fetchRecheckItems(topicCode: string): Promise<RecheckItem[] | null> {
  const cacheKey = `atlas.recheck.items.${topicCode}`;
  try {
    const r = await withTimeout((signal) => supabase.rpc('get_recheck_items', { p_topic_code: topicCode }).abortSignal(signal));
    if (!r.error) {
      const items = parseRecheckItems(r.data);
      if (items.length > 0) await AsyncStorage.setItem(cacheKey, JSON.stringify(r.data)).catch(() => undefined);
      return items;
    }
  } catch {
    // Offline: the copy kept on the phone below.
  }
  try {
    const kept = await AsyncStorage.getItem(cacheKey);
    return kept ? parseRecheckItems(JSON.parse(kept) as unknown) : null;
  } catch {
    return null;
  }
}

const snoozeKey = (userId: string, topicCode: string) => `atlas.recheck.snooze.${userId}.${topicCode}`;

export async function snoozedUntil(topicCode: string): Promise<Date | null> {
  try {
    const userId = await signedInUserId();
    if (!userId) return null;
    const v = await AsyncStorage.getItem(snoozeKey(userId, topicCode));
    const t = v ? new Date(v) : null;
    return t && Number.isFinite(t.getTime()) ? t : null;
  } catch {
    return null;
  }
}

/** "Later today": asked again before Home after 4 hours. */
export async function snoozeRecheck(topicCode: string, now = new Date()): Promise<void> {
  try {
    const userId = await signedInUserId();
    if (userId) await AsyncStorage.setItem(snoozeKey(userId, topicCode), snoozeUntil(now).toISOString());
  } catch {
    // Not kept: at worst it is asked once more.
  }
}

export async function clearRecheckSnooze(topicCode: string): Promise<void> {
  try {
    const userId = await signedInUserId();
    if (userId) await AsyncStorage.removeItem(snoozeKey(userId, topicCode));
  } catch {
    // Nothing to do.
  }
}

// Finished on this phone for a due date: Home stops asking even before the server has the answers.
const doneKey = (userId: string, topicCode: string) => `atlas.recheck.done.${userId}.${topicCode}`;

export async function markRecheckFinished(topicCode: string, dueAt: string): Promise<void> {
  try {
    const userId = await signedInUserId();
    if (userId) await AsyncStorage.setItem(doneKey(userId, topicCode), dueAt);
  } catch {
    // Not kept: Home may ask once more until the answers reach the server.
  }
}

export async function recheckFinished(topicCode: string, dueAt: string): Promise<boolean> {
  try {
    const userId = await signedInUserId();
    return !!userId && (await AsyncStorage.getItem(doneKey(userId, topicCode))) === dueAt;
  } catch {
    return false;
  }
}

/** Kept on the phone first, then sent (rule 5). */
export function queueRecheckAnswer(segmentCode: string, answer: QueuedRecheckAnswer): Promise<void> {
  return queueLessonJob({ kind: 'recheck', segmentCode, answer });
}

/** Dev builds only (runbook S33 item 6): "Make re-check due now" for the signed-in test pupil. */
export async function devMakeRecheckDue(): Promise<boolean> {
  if (__DEV__) {
    console.info('atlas-dev-recheck-due');
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return false;
    try {
      const { supabaseUrl, supabaseAnonKey } = getEnv();
      const res = await fetch(`${supabaseUrl}/functions/v1/dev-recheck`, {
        method: 'POST',
        headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      return res.status === 200;
    } catch {
      return false;
    }
  }
  return false;
}
