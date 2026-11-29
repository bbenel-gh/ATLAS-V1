import AsyncStorage from '@react-native-async-storage/async-storage';

import { withTimeout } from './pupilAuth';
import { parseResultsReply, type ExamResults } from './resultsData';
import { supabase } from './supabase';

/**
 * Exam results (runbook S31; FR-31, FR-32; D-69). The server checks that the
 * paper is the pupil's own and handed in; the key arrives only then.
 * null: offline or not available (the screen shows a calm retry).
 */
export async function fetchResults(attemptId: string): Promise<ExamResults | null> {
  try {
    const r = await withTimeout((signal) => supabase.rpc('get_exam_results', { p_attempt_id: attemptId }).abortSignal(signal));
    if (r.error) return null;
    return parseResultsReply(r.data);
  } catch {
    return null;
  }
}

/** The pupil's latest handed-in paper for the topic, or null (none, or offline). */
export async function fetchLatestAttempt(topicCode: string): Promise<string | null> {
  try {
    const r = await withTimeout((signal) => supabase.rpc('latest_exam_attempt', { p_topic_code: topicCode }).abortSignal(signal));
    return !r.error && typeof r.data === 'string' ? r.data : null;
  } catch {
    return null;
  }
}

// Runbook S31 item 4: the "did not improve" line is shown once per paper.
const nudgeKey = (attemptId: string) => `atlas.results.nudge.${attemptId}`;

export async function nudgeShownBefore(attemptId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(nudgeKey(attemptId))) !== null;
  } catch {
    return false;
  }
}

export async function markNudgeShown(attemptId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(nudgeKey(attemptId), String(Date.now()));
  } catch {
    // Not kept: at worst the line shows once more.
  }
}
