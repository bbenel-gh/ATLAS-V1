/**
 * An offline exam paper the server refused (S38 D-76 (2); runbook S39: never
 * lose an answer). Its answers go to the admin as an "exam_unsaved" flag.
 * Written before src/domain/unsavedExam.ts.
 */
import type { ExamJob, ExamStartJob } from './examSync';
import { unsavedPaperInput, unsavedPaperSchema } from './unsavedExam';

const start: ExamStartJob = { kind: 'start', attemptId: '11111111-1111-4111-8111-111111111111', reservationId: '22222222-2222-4222-8222-222222222222', startedAt: '2026-12-01T09:00:00.000Z' };
const rest: ExamJob[] = [
  { kind: 'answer', attemptId: start.attemptId, itemId: '33333333-3333-4333-8333-333333333333', option: 2, text: null },
  { kind: 'answer', attemptId: start.attemptId, itemId: '44444444-4444-4444-8444-444444444444', option: null, text: 'Metals conduct heat.' },
  { kind: 'submit', attemptId: start.attemptId, auto: false, handedInAt: '2026-12-01T09:25:00.000Z' },
];

describe('unsavedPaperInput', () => {
  it('the paper with its start, hand-in and every answer', () => {
    expect(unsavedPaperInput(start, rest)).toEqual({
      client_id: start.attemptId,
      reservation_id: start.reservationId,
      started_at: start.startedAt,
      handed_in_at: '2026-12-01T09:25:00.000Z',
      answers: [
        { item_id: '33333333-3333-4333-8333-333333333333', option: 2, text: null },
        { item_id: '44444444-4444-4444-8444-444444444444', option: null, text: 'Metals conduct heat.' },
      ],
    });
  });

  it('a paper never handed in has no hand-in time', () => {
    expect(unsavedPaperInput(start, rest.slice(0, 1)).handed_in_at).toBeNull();
  });

  it('jobs of another paper are left out', () => {
    const other: ExamJob = { kind: 'answer', attemptId: 'other', itemId: 'x', option: 1, text: null };
    expect(unsavedPaperInput(start, [other, ...rest]).answers).toHaveLength(2);
  });

  it('passes its own schema, which refuses extra fields and over-long answers', () => {
    const input = unsavedPaperInput(start, rest);
    expect(unsavedPaperSchema.safeParse(input).success).toBe(true);
    expect(unsavedPaperSchema.safeParse({ ...input, pupil_name: 'Ama' }).success).toBe(false);
    const long = { ...input, answers: [{ item_id: input.answers[0]!.item_id, option: null, text: 'x'.repeat(4001) }] };
    expect(unsavedPaperSchema.safeParse(long).success).toBe(false);
  });
});

describe('unsavedPaperInput, a hand-in queued before S38', () => {
  it('a hand-in with no phone time gives no hand-in time', () => {
    const old: ExamJob = { kind: 'submit', attemptId: start.attemptId, auto: true };
    expect(unsavedPaperInput(start, [old]).handed_in_at).toBeNull();
  });
});
