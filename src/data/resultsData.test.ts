/**
 * Tests for reading get_exam_results (runbook S31; D-69). Written before the code.
 */
import { parseResultsReply } from './resultsData';

const reply = {
  attempt_id: 'a1',
  topic_code: 'B7-MATERIALS',
  paper: 'B',
  repeat: false,
  state: 'final',
  total: 3,
  max: 14,
  percent: 21,
  items: [
    {
      number: 1, kind: 'objective', question: 'Q1', options: ['a', 'b', 'c', 'd'], marks: 1, awarded: 0, status: 'marked',
      segment_code: '1A', chosen: 2, correct: 1, answer: null, credited: [], missing: [], suggested: '',
    },
    {
      number: 1, kind: 'theory', question: 'T1', options: [], marks: 4, awarded: null, status: 'checking',
      segment_code: null, chosen: null, correct: null, answer: 'conduct heat', credited: [], missing: [], suggested: 'A good answer',
    },
  ],
  previous: { percent: 30, weak_segments: ['1A'] },
  revised_since: [],
};

describe('parseResultsReply', () => {
  test('maps the reply to the results input, the earlier paper and the parts revised', () => {
    const r = parseResultsReply(reply);
    expect(r).not.toBeNull();
    expect(r!.topicCode).toBe('B7-MATERIALS');
    expect(r!.percent).toBe(21);
    expect(r!.input).toMatchObject({ paper: 'B', repeat: false, state: 'final', total: 3, max: 14 });
    expect(r!.input.items[0]).toEqual({
      number: 1, kind: 'objective', question: 'Q1', options: ['a', 'b', 'c', 'd'], marks: 1, awarded: 0, status: 'marked',
      segmentCode: '1A', chosen: 2, correct: 1, answer: null, credited: [], missing: [], suggested: '',
    });
    expect(r!.input.items[1]!.status).toBe('checking');
    expect(r!.previous).toEqual({ percent: 30, weakSegments: ['1A'] });
    expect(r!.revisedSince).toEqual([]);
  });

  test('marks come back as numbers even when the database sends text (numeric columns)', () => {
    const r = parseResultsReply({ ...reply, total: '3.00', max: '14.00', items: [{ ...reply.items[0], awarded: '1.00' }] });
    expect(r!.input.total).toBe(3);
    expect(r!.input.items[0]!.awarded).toBe(1);
  });

  test('a first paper has no earlier paper', () => {
    expect(parseResultsReply({ ...reply, previous: null })!.previous).toBeNull();
  });

  test.each([null, {}, { ...reply, state: 'done' }, { ...reply, items: [{ kind: 'essay' }] }])('%p is not a results reply', (raw) => {
    expect(parseResultsReply(raw)).toBeNull();
  });
});
