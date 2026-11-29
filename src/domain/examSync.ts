/**
 * Exam answers and the hand-in, on the phone first, then sent in order
 * (runbook S29 items 6 and 10; D-67). Only the latest answer per question is
 * kept; the hand-in always goes after every answer of its paper, and no
 * answer is queued after it. Sending stops at the first offline or server
 * reply, so the order holds.
 */

export type ExamAnswerJob = { kind: 'answer'; attemptId: string; itemId: string; option: number | null; text: string | null };
export type ExamSubmitJob = { kind: 'submit'; attemptId: string; auto: boolean };
export type ExamJob = ExamAnswerJob | ExamSubmitJob;

export type ExamSendOutcome = 'ok' | 'rejected' | 'offline' | 'server';

const sameQuestion = (a: ExamJob, b: ExamAnswerJob) => a.kind === 'answer' && a.attemptId === b.attemptId && a.itemId === b.itemId;
const submitted = (queue: ExamJob[], attemptId: string) => queue.some((j) => j.kind === 'submit' && j.attemptId === attemptId);

export function enqueueExamAnswer(queue: ExamJob[], job: ExamAnswerJob): ExamJob[] {
  if (submitted(queue, job.attemptId)) return queue;
  return queue.some((j) => sameQuestion(j, job)) ? queue.map((j) => (sameQuestion(j, job) ? job : j)) : [...queue, job];
}

export function enqueueExamSubmit(queue: ExamJob[], attemptId: string, auto: boolean): ExamJob[] {
  return submitted(queue, attemptId) ? queue : [...queue, { kind: 'submit', attemptId, auto }];
}

/** The queue after sending `sent`. A newer answer that replaced it while sending stays. */
export function afterExamSend(queue: ExamJob[], sent: ExamJob, outcome: ExamSendOutcome): ExamJob[] {
  if (outcome === 'offline' || outcome === 'server') return queue;
  const key = JSON.stringify(sent);
  const at = queue.findIndex((j) => JSON.stringify(j) === key);
  return at < 0 ? queue : [...queue.slice(0, at), ...queue.slice(at + 1)];
}

export function interpretExamReply(r: { kind: 'offline' } | { kind: 'reply'; status: number }): ExamSendOutcome {
  if (r.kind === 'offline') return 'offline';
  if (r.status >= 200 && r.status < 300) return 'ok';
  if ([400, 401, 403, 404, 409].includes(r.status)) return 'rejected';
  return 'server';
}
