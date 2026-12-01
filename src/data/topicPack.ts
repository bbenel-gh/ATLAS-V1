import { reserveExamPaper } from './exam';
import { loadLessonContent } from './segmentContent';

/**
 * Everything else a downloaded topic needs with no network (runbook S38 item
 * 1; CLAUDE.md rule 5): the lesson content (every part, question, reason and
 * worked example, without accepted answers) and the reserved exam paper
 * (questions without the key, D-76). Videos, posters, captions and photos are
 * in src/data/videoCache.ts.
 *
 * Run with the download and again on each topic visit, so the phone copy
 * follows the content version and the next sitting. Never throws: offline it
 * leaves the copies that are already on the phone.
 */
export async function prepareTopicOffline(topicCode: string): Promise<{ content: boolean; exam: boolean }> {
  const [content, exam] = await Promise.all([
    loadLessonContent(topicCode)
      .then((r) => r.kind === 'ok')
      .catch(() => false),
    reserveExamPaper(topicCode).catch(() => false),
  ]);
  return { content, exam };
}
