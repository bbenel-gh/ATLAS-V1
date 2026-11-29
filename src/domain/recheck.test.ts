/**
 * The re-check save input and the sitting rule (runbook S33 items 2 to 5;
 * FR-35; CLAUDE.md rules 2 and 5; D-71). Written before src/domain/recheck.ts.
 */
import { recheckSitting, saveRecheckInputSchema } from './recheck';

const ok = {
  answer_id: '11111111-1111-4111-8111-111111111111',
  pupil_id: '22222222-2222-4222-8222-222222222222',
  topic_code: 'B7-MATERIALS',
  item_id: '33333333-3333-4333-8333-333333333333',
  answer_text: 'Metal',
  answer_mode: 'typing',
  reason_text: 'because it conducts heat',
  reason_mode: 'typing',
  sure: true,
  time_taken_ms: 4000,
  read_back_confirmed: true,
  tap_answer: null,
  tap_reason: null,
  client_created_at: '2026-12-12T09:00:00.000Z',
};

describe('saveRecheckInputSchema', () => {
  it('takes one re-check answer as the phone sends it', () => {
    expect(saveRecheckInputSchema.safeParse(ok).success).toBe(true);
  });

  it('never takes a name, a class or a verdict (rules 2, D-29)', () => {
    for (const extra of [{ name: 'Ama' }, { class_name: '7A' }, { answer_verdict: 'yes' }, { passed: true }]) {
      expect(saveRecheckInputSchema.safeParse({ ...ok, ...extra }).success).toBe(false);
    }
  });

  it('needs an answer, but the reason may be a tap', () => {
    expect(saveRecheckInputSchema.safeParse({ ...ok, answer_text: '  ' }).success).toBe(false);
    expect(saveRecheckInputSchema.safeParse({ ...ok, reason_mode: 'tap', reason_text: 'A sound reason' }).success).toBe(true);
  });

  it('refuses a bad topic code, item id or time', () => {
    expect(saveRecheckInputSchema.safeParse({ ...ok, topic_code: "x'; drop" }).success).toBe(false);
    expect(saveRecheckInputSchema.safeParse({ ...ok, item_id: 'nope' }).success).toBe(false);
    expect(saveRecheckInputSchema.safeParse({ ...ok, time_taken_ms: -1 }).success).toBe(false);
  });
});

describe('recheckSitting', () => {
  const ans = (item: string, segmentCode: string, good: boolean) => ({ itemId: item, segmentCode, answerCorrect: good, reasoningSound: good });
  const items = ['i1', 'i2', 'i3'];

  it('is not complete until every item has an answer', () => {
    expect(recheckSitting(items, [ans('i1', '1B', true), ans('i2', '1C', true)])).toEqual({ complete: false, answered: 2 });
  });

  it('complete with 3 different items: the outcome by the pass rule', () => {
    expect(recheckSitting(items, [ans('i1', '1B', true), ans('i2', '1C', false), ans('i3', '1D', true)])).toEqual({
      complete: true,
      answered: 3,
      passed: true,
      missedSegmentCodes: ['1C'],
    });
  });

  it('a second answer to the same item does not count again (the first one stands)', () => {
    const r = recheckSitting(items, [ans('i1', '1B', false), ans('i1', '1B', true), ans('i2', '1C', true)]);
    expect(r).toEqual({ complete: false, answered: 2 });
    const done = recheckSitting(items, [ans('i1', '1B', false), ans('i1', '1B', true), ans('i2', '1C', true), ans('i3', '1D', false)]);
    expect(done).toMatchObject({ complete: true, passed: false, missedSegmentCodes: ['1B', '1D'] });
  });

  it('an answer to an item not in this re-check is ignored', () => {
    expect(recheckSitting(items, [ans('x', '1A', true), ans('i1', '1B', true)])).toEqual({ complete: false, answered: 1 });
  });
});
