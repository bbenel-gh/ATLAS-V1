import { reserveExamPaper } from './exam';
import { loadLessonContent } from './segmentContent';

/**
 * The text a topic keeps on the phone (runbook S38 item 1; D-82): the lesson
 * content (every part, question, reason and worked example, without accepted
 * answers) and the reserved exam paper (questions without the key, D-76), so
 * the exam can be sat offline. Videos, posters, captions and photos are never
 * saved: they stream live (src/data/videoStream.ts).
 *
 * Run on each topic visit, so the phone copy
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
