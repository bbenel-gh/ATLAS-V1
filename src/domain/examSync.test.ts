/**
 * Exam answers and the hand-in, on the phone first, then sent in order
 * (runbook S29 items 6 and 10; D-67). Written before src/domain/examSync.ts.
 */
import {
  afterExamSend,
  droppedWithStart,
  enqueueExamAnswer,
  enqueueExamStart,
  enqueueExamSubmit,
  interpretExamReply,
  type ExamAnswerJob,
  type ExamJob,
  type ExamStartJob,
} from './examSync';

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

// S38 (D-76): a paper started with no network. The server first hears of it
// through the start job, which goes before every answer of that paper.
describe('enqueueExamStart', () => {
  const start = (attemptId = 'A1'): ExamStartJob => ({
    kind: 'start',
    attemptId,
    reservationId: 'R1',
    startedAt: '2026-12-01T09:00:00.000Z',
  });

  it('goes before every job of its paper', () => {
    const q = enqueueExamStart([ans('o1', 2, null, 'A0'), ans('o1', 2)], start());
    expect(q).toEqual([ans('o1', 2, null, 'A0'), start(), ans('o1', 2)]);
  });

  it('is added once', () => {
    const q = enqueueExamStart([], start());
    expect(enqueueExamStart(q, start())).toEqual(q);
  });

  it('answers and the hand-in queued after it stay after it', () => {
    let q = enqueueExamStart([], start());
    q = enqueueExamAnswer(q, ans('o1', 1));
    q = enqueueExamSubmit(q, 'A1', false);
    expect(q.map((j) => j.kind)).toEqual(['start', 'answer', 'submit']);
  });

  it('a hand-in carries the phone time it was handed in', () => {
    const q = enqueueExamSubmit([], 'A1', true, '2026-12-01T09:30:00.000Z');
    expect(q).toEqual([{ kind: 'submit', attemptId: 'A1', auto: true, handedInAt: '2026-12-01T09:30:00.000Z' }]);
  });
});

describe('afterExamSend for a start job', () => {
  const start: ExamStartJob = { kind: 'start', attemptId: 'A1', reservationId: 'R1', startedAt: '2026-12-01T09:00:00.000Z' };

  it('a start the server refused takes the rest of its paper with it, and is reported', () => {
    const q = [start, ans('o1', 1), { kind: 'submit', attemptId: 'A1', auto: false } as ExamJob, ans('x', 1, null, 'A2')];
    expect(afterExamSend(q, start, 'rejected')).toEqual([ans('x', 1, null, 'A2')]);
    expect(droppedWithStart(q, start)).toEqual([ans('o1', 1), { kind: 'submit', attemptId: 'A1', auto: false }]);
  });

  it('a start that went leaves the answers to go next', () => {
    expect(afterExamSend([start, ans('o1', 1)], start, 'ok')).toEqual([ans('o1', 1)]);
  });
});
