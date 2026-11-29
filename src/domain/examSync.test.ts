/**
 * Exam answers and the hand-in, on the phone first, then sent in order
 * (runbook S29 items 6 and 10; D-67). Written before src/domain/examSync.ts.
 */
import { afterExamSend, enqueueExamAnswer, enqueueExamSubmit, interpretExamReply, type ExamAnswerJob, type ExamJob } from './examSync';

const ans = (itemId: string, option: number | null, text: string | null = null, attemptId = 'A1'): ExamAnswerJob => ({
  kind: 'answer', attemptId, itemId, option, text,
});
const sub = (auto: boolean, attemptId = 'A1'): ExamJob => ({ kind: 'submit', attemptId, auto });

describe('enqueueExamAnswer', () => {
  it('adds an answer', () => {
    expect(enqueueExamAnswer([], ans('o1', 2))).toEqual([ans('o1', 2)]);
  });

  it('keeps only the latest answer per question, in its old place', () => {
    expect(enqueueExamAnswer([ans('o1', 2), ans('o2', 1)], ans('o1', 0))).toEqual([ans('o1', 0), ans('o2', 1)]);
  });

  it('refuses an answer once the paper is queued for hand-in', () => {
    const q = [ans('o1', 2), sub(false)];
    expect(enqueueExamAnswer(q, ans('o2', 1))).toEqual(q);
  });

  it('answers for another attempt are separate', () => {
    expect(enqueueExamAnswer([ans('o1', 2, null, 'A0')], ans('o1', 1))).toEqual([ans('o1', 2, null, 'A0'), ans('o1', 1)]);
  });
});

describe('enqueueExamSubmit', () => {
  it('goes after every answer, once', () => {
    const q = enqueueExamSubmit([ans('o1', 2)], 'A1', true);
    expect(q).toEqual([ans('o1', 2), sub(true)]);
    expect(enqueueExamSubmit(q, 'A1', false)).toEqual(q);
  });
});

describe('afterExamSend', () => {
  const q = [ans('o1', 2), ans('o2', 1), sub(false)];

  it('sent or refused: the job leaves the queue', () => {
    expect(afterExamSend(q, q[0]!, 'ok')).toEqual([ans('o2', 1), sub(false)]);
    expect(afterExamSend(q, q[0]!, 'rejected')).toEqual([ans('o2', 1), sub(false)]);
  });

  it('offline or server trouble: kept, and sending stops so the order holds', () => {
    expect(afterExamSend(q, q[0]!, 'offline')).toEqual(q);
    expect(afterExamSend(q, q[0]!, 'server')).toEqual(q);
  });

  it('a newer answer for the same question that arrived while sending is kept', () => {
    // While answer o1 = 2 was on its way, the pupil changed it to 3 (no hand-in queued yet).
    const newer = enqueueExamAnswer([ans('o1', 2), ans('o2', 1)], ans('o1', 3));
    expect(afterExamSend(newer, ans('o1', 2), 'ok')).toEqual([ans('o1', 3), ans('o2', 1)]);
  });
});

describe('interpretExamReply', () => {
  it('2xx is sent; 400, 401, 403, 404 and 409 are refused for good', () => {
    expect(interpretExamReply({ kind: 'reply', status: 200 })).toBe('ok');
    expect(interpretExamReply({ kind: 'reply', status: 204 })).toBe('ok');
    for (const status of [400, 401, 403, 404, 409]) expect(interpretExamReply({ kind: 'reply', status })).toBe('rejected');
  });

  it('5xx or anything else is server trouble; no network is offline', () => {
    expect(interpretExamReply({ kind: 'reply', status: 500 })).toBe('server');
    expect(interpretExamReply({ kind: 'reply', status: 429 })).toBe('server');
    expect(interpretExamReply({ kind: 'offline' })).toBe('offline');
  });
});
