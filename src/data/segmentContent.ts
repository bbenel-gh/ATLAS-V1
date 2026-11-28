import AsyncStorage from '@react-native-async-storage/async-storage';

import { OfflineError, signedInUserId, withTimeout } from './pupilAuth';
import { LESSON_CONTENT_SELECT, toTopicContent, type TopicContent } from './segmentContentShape';
import { supabase } from './supabase';

export type { SegmentCheckItem, SegmentContent, TopicContent, WorkedExample } from './segmentContentShape';

/**
 * What the segment screen needs from the content, for one topic (runbook S21).
 * Read with the pupil's session, then kept on the phone so every segment of a
 * downloaded topic still opens with no data (CLAUDE.md rule 5). No accepted
 * answers (D-55, see segmentContentShape.ts).
 */
export type LessonContent = { topic: TopicContent; interests: string[] };

const cacheKey = (userId: string, topicCode: string) => `atlas.lessonContent.${userId}.${topicCode}`;

async function readCache(userId: string, topicCode: string): Promise<LessonContent | null> {
  try {
    const text = await AsyncStorage.getItem(cacheKey(userId, topicCode));
    if (!text) return null;
    const parsed = JSON.parse(text) as LessonContent;
    if (!parsed.topic?.segments || !Array.isArray(parsed.interests)) return null;
    // A copy kept before D-56 (correct-tap flags) or S23 (reference reasoning,
    // worked example as an object) is read again from the server.
    const current = Object.values(parsed.topic.segments).every(
      (s) =>
        s.checkItems.every((i) => Array.isArray(i.tapCorrect) && typeof i.referenceReasoning === 'string') &&
        (s.workedExample === null || typeof s.workedExample === 'object'),
    );
    return current ? parsed : null;
  } catch {
    return null;
  }
}

async function writeCache(userId: string, topicCode: string, content: LessonContent): Promise<void> {
  try {
    await AsyncStorage.setItem(cacheKey(userId, topicCode), JSON.stringify(content));
  } catch {
    // Only the offline copy is lost; the screen still has what it just loaded.
  }
}

async function fetchLessonContent(userId: string, topicCode: string): Promise<LessonContent | null> {
  const topic = await withTimeout((signal) =>
    supabase.from('topics').select(LESSON_CONTENT_SELECT).eq('code', topicCode).abortSignal(signal).maybeSingle(),
  );
  if (topic.error) throw new OfflineError(topic.error.message);
  if (!topic.data) return null;
  const pupil = await withTimeout((signal) =>
    supabase.from('pupils').select('id').eq('user_id', userId).abortSignal(signal).maybeSingle(),
  );
  if (pupil.error || !pupil.data) throw new OfflineError('Could not find the pupil');
  const pupilId = pupil.data.id;
  const profile = await withTimeout((signal) =>
    supabase.from('profiles').select('interests').eq('pupil_id', pupilId).abortSignal(signal).maybeSingle(),
  );
  if (profile.error) throw new OfflineError(profile.error.message);
  return { topic: toTopicContent(topic.data), interests: profile.data?.interests ?? [] };
}

export type LessonContentResult = { kind: 'ok'; content: LessonContent } | { kind: 'missing' } | { kind: 'offline' };

/** The server copy when online (kept on the phone), else the phone copy. */
export async function loadLessonContent(topicCode: string): Promise<LessonContentResult> {
  const userId = await signedInUserId();
  if (!userId) return { kind: 'offline' };
  try {
    const content = await fetchLessonContent(userId, topicCode);
    if (!content) return { kind: 'missing' };
    await writeCache(userId, topicCode, content);
    return { kind: 'ok', content };
  } catch (e) {
    console.warn('lesson content: using the phone copy', e);
    const cached = await readCache(userId, topicCode);
    return cached ? { kind: 'ok', content: cached } : { kind: 'offline' };
  }
}
