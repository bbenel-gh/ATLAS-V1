import AsyncStorage from '@react-native-async-storage/async-storage';

import type { MasteryRecord } from '@/domain/mastery';

import { addSeenKey, parseMasteryRow, parseSeenKeys } from './masteryData';
import { withTimeout } from './pupilAuth';
import { supabase } from './supabase';

/** What the phone knows about the pupil's mastery of a topic. */
export type TopicMastery = { mastery: MasteryRecord | null; topicTitle: string };

/**
 * The pupil's mastery for a topic (runbook S32; FR-33, FR-34; D-70). The
 * server decides it (decide_mastery); the phone only reads. RLS gives a pupil
 * only their own row. mastery null: no row yet. null: offline or not read.
 */
export async function fetchMastery(topicCode: string): Promise<TopicMastery | null> {
  try {
    // Every row of the pupil's own (RLS), then this topic's: a pupil has one per topic.
    const r = await withTimeout((signal) =>
      supabase.from('mastery').select('status, exam_attempt_id, achieved_at, topics (code, title)').abortSignal(signal),
    );
    if (r.error) return null;
    const row = (r.data ?? []).find((m) => (m.topics as { code?: unknown } | null)?.code === topicCode);
    if (!row) return { mastery: null, topicTitle: '' };
    const topic = row.topics as { title?: unknown } | null;
    return { mastery: parseMasteryRow(row), topicTitle: typeof topic?.title === 'string' ? topic.title : '' };
  } catch {
    return null;
  }
}

// Runbook S32 item 3: the celebration shows once per achievement, kept on the phone.
const SEEN_KEY = 'atlas.mastery.celebrated';

export async function celebratedKeys(): Promise<string[]> {
  try {
    return parseSeenKeys(await AsyncStorage.getItem(SEEN_KEY));
  } catch {
    return [];
  }
}

export async function markCelebrated(key: string): Promise<void> {
  try {
    await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(addSeenKey(await celebratedKeys(), key)));
  } catch {
    // Not kept: at worst the celebration shows once more.
  }
}
