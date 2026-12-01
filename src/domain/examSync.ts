/**
 * Exam answers and the hand-in, on the phone first, then sent in order
 * (runbook S29 items 6 and 10; D-67). Only the latest answer per question is
 * kept; the hand-in always goes after every answer of its paper, and no
 * answer is queued after it. Sending stops at the first offline or server
 * reply, so the order holds.
 */

export type ExamAnswerJob = { kind: 'answer'; attemptId: string; itemId: string; option: number | null; text: string | null };
/** handedInAt: the phone's time, sent for a paper started offline (S38, D-76). */
export type ExamSubmitJob = { kind: 'submit'; attemptId: string; auto: boolean; handedInAt?: string };
/** S38 (D-76): a paper started with no network, claimed from its reservation. */
export type ExamStartJob = { kind: 'start'; attemptId: string; reservationId: string; startedAt: string };
export type ExamJob = ExamAnswerJob | ExamSubmitJob | ExamStartJob;

export type ExamSendOutcome = 'ok' | 'rejected' | 'offline' | 'server';

const sameQuestion = (a: ExamJob, b: ExamAnswerJob) => a.kind === 'answer' && a.attemptId === b.attemptId && a.itemId === b.itemId;
const submitted = (queue: ExamJob[], attemptId: string) => queue.some((j) => j.kind === 'submit' && j.attemptId === attemptId);

export function enqueueExamAnswer(queue: ExamJob[], job: ExamAnswerJob): ExamJob[] {
  if (submitted(queue, job.attemptId)) return queue;
  return queue.some((j) => sameQuestion(j, job)) ? queue.map((j) => (sameQuestion(j, job) ? job : j)) : [...queue, job];
}

export function enqueueExamSubmit(queue: ExamJob[], attemptId: string, auto: boolean, handedInAt?: string): ExamJob[] {
  if (submitted(queue, attemptId)) return queue;
  return [...queue, { kind: 'submit', attemptId, auto, ...(handedInAt ? { handedInAt } : {}) }];
}

/** The start goes before every other job of its paper, once. */
export function enqueueExamStart(queue: ExamJob[], job: ExamStartJob): ExamJob[] {
  if (queue.some((j) => j.kind === 'start' && j.attemptId === job.attemptId)) return queue;
  const at = queue.findIndex((j) => j.attemptId === job.attemptId);
  return at < 0 ? [...queue, job] : [...queue.slice(0, at), job, ...queue.slice(at)];
}

/** The jobs of a paper whose start the server refused: they can never go, so they leave with it. */
export function droppedWithStart(queue: ExamJob[], start: ExamStartJob): ExamJob[] {
  return queue.filter((j) => j.attemptId === start.attemptId && j.kind !== 'start');
}

/** The queue after sending `sent`. A newer answer that replaced it while sending stays. */
export function afterExamSend(queue: ExamJob[], sent: ExamJob, outcome: ExamSendOutcome): ExamJob[] {
  if (outcome === 'offline' || outcome === 'server') return queue;
  if (sent.kind === 'start' && outcome === 'rejected') return queue.filter((j) => j.attemptId !== sent.attemptId);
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
