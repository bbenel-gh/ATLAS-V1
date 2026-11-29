/**
 * Reading get_recheck_items and recheck_due (runbook S33; D-71). Written before the code.
 */
import { parseRecheckDue, parseRecheckItems, toCheckItem } from './recheckData';

const row = {
  id: '11111111-1111-4111-8111-111111111111',
  sort_order: 1,
  segment_code: '1B',
  question: 'Q1',
  tap_options: ['a', 'b', 'c'],
  tap_correct: [false, true, false],
  reason_options: [
    { text: 'r1', code: '1B-M1' },
    { text: 'r2', code: null },
    { text: 'r3', code: '1B-M2' },
  ],
  reference_reasoning: 'Because.',
};

describe('parseRecheckItems', () => {
  test('maps rows to items in order', () => {
    const items = parseRecheckItems([{ ...row, id: '22222222-2222-4222-8222-222222222222', sort_order: 2 }, row]);
    expect(items.map((i) => i.sortOrder)).toEqual([1, 2]);
    expect(items[0]).toEqual({
      id: row.id,
      sortOrder: 1,
      segmentCode: '1B',
      question: 'Q1',
      tapOptions: ['a', 'b', 'c'],
      tapCorrect: [false, true, false],
      reasonOptions: [
        { text: 'r1', code: '1B-M1' },
        { text: 'r2', code: null },
        { text: 'r3', code: '1B-M2' },
      ],
      referenceReasoning: 'Because.',
    });
  });

  test('never carries an accepted answer, even if one were sent', () => {
    const [item] = parseRecheckItems([{ ...row, accepted_answers: ['b'] }]);
    expect(item).not.toHaveProperty('acceptedAnswers');
    expect(JSON.stringify(item)).not.toContain('accepted');
  });

  test('anything unreadable is no items, never a crash', () => {
    expect(parseRecheckItems(null)).toEqual([]);
    expect(parseRecheckItems([{ id: 'x' }])).toEqual([]);
  });
});

describe('toCheckItem', () => {
  test('the shape the answer screens take: try 1, never tap-only', () => {
    const [item] = parseRecheckItems([row]);
    expect(toCheckItem(item!)).toEqual({
      id: row.id,
      tryNumber: 1,
      question: 'Q1',
      tapOptions: ['a', 'b', 'c'],
      tapCorrect: [false, true, false],
      reasonOptions: row.reason_options,
      referenceReasoning: 'Because.',
      tapOnly: false,
    });
  });
});

describe('parseRecheckDue', () => {
  test('maps the due rows', () => {
    expect(parseRecheckDue([{ topic_code: 'B7-MATERIALS', title: 'Diversity of Matter: Materials', due_at: '2026-12-12T00:00:00+00:00' }])).toEqual([
      { topicCode: 'B7-MATERIALS', title: 'Diversity of Matter: Materials', dueAt: '2026-12-12T00:00:00+00:00' },
    ]);
  });

  test('none, or unreadable, is none', () => {
    expect(parseRecheckDue([])).toEqual([]);
    expect(parseRecheckDue('x')).toEqual([]);
  });
});
