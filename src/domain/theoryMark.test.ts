/**
 * Tests for theory marking (runbook S30; specs/prd.md FR-30 and section 8;
 * specs/framework.md "AI marking of theory answers"; specs/ai-prompts.md;
 * CLAUDE.md rules 2, 3, 13, 14). Written before the code.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  buildTheoryUserMessage,
  checkApprovedMarks,
  fallbackMark,
  markFromModel,
  markWithoutAi,
  paperTotal,
  parseTheoryOutput,
  pointId,
  SHORT_ANSWER_WORDS,
  theoryLoggedInput,
  THEORY_MODEL,
  THEORY_SYSTEM_PROMPT,
  wordCount,
  type TheoryItem,
} from './theoryMark';

const item: TheoryItem = {
  question: 'Give two properties of metals and one use of each.',
  marks: 4,
  schemePoints: [
    { point: 'Metals conduct heat or electricity', marks: 2 },
    { point: 'Metals are shiny (lustrous)', marks: 2 },
    { point: 'A correct use linked to a property, such as cooking pots because they conduct heat', marks: 2 },
  ],
};

const full = 'Metals conduct heat so we make cooking pots from them. They are also shiny so they are used for jewellery.';

function modelText(o: Record<string, unknown>): string {
  return JSON.stringify({
    points: [
      { id: 'P1', awarded: 2, evidence: 'Metals conduct heat' },
      { id: 'P2', awarded: 0, evidence: '' },
      { id: 'P3', awarded: 2, evidence: 'cooking pots' },
    ],
    total: 4,
    borderline: false,
    credited: ['Metals conduct heat', 'Cooking pots as a use'],
    missing: ['That metals are shiny'],
    safeguarding: false,
    ...o,
  });
}

function parsed(o: Record<string, unknown> = {}) {
  const out = parseTheoryOutput(modelText(o), item);
  if (!out) throw new Error('test output did not parse');
  return out;
}

describe('the prompt and the model', () => {
  test('uses claude-sonnet-5-5 (CLAUDE.md stack, PRD 8.1)', () => {
    expect(THEORY_MODEL).toBe('claude-sonnet-5-5');
  });

  test('the system prompt is the specs/ai-prompts.md text, with the evidence rule (D-68)', () => {
    expect(THEORY_SYSTEM_PROMPT.startsWith('You mark one theory answer for ATLAS')).toBe(true);
    expect(THEORY_SYSTEM_PROMPT).toContain('It is a guide, not a fixed key');
    expect(THEORY_SYSTEM_PROMPT).toContain('evidence');
    expect(THEORY_SYSTEM_PROMPT).toContain('"evidence": string');
    expect(THEORY_SYSTEM_PROMPT).toContain('borderline: true if you are not confident about any awarded or withheld point.');
  });

  test('is word for word the ai-mark-theory prompt in specs/ai-prompts.md', () => {
    const spec = readFileSync(join(__dirname, '..', '..', 'specs', 'ai-prompts.md'), 'utf8').replace(/\r\n/g, '\n');
    const section = (spec.split('## ai-mark-theory')[1] ?? '').split('## ai-read-handwriting')[0] ?? '';
    const block = (section.split('```text\n')[1] ?? '').split('\n```')[0];
    expect(THEORY_SYSTEM_PROMPT).toBe(block);
  });

  test('scheme point ids are P1, P2, P3 in order', () => {
    expect([0, 1, 2].map(pointId)).toEqual(['P1', 'P2', 'P3']);
  });
});

describe('what goes to the model (rule 2: no name)', () => {
  test('the user message holds the question, max marks, scheme points with ids, and the answer', () => {
    const msg = JSON.parse(buildTheoryUserMessage(item, full)) as Record<string, unknown>;
    expect(Object.keys(msg).sort()).toEqual(['max_marks', 'pupil_answer', 'question', 'scheme_points']);
    expect(msg.max_marks).toBe(4);
    expect(msg.scheme_points).toEqual([
      { id: 'P1', point: item.schemePoints[0]!.point, marks: 2 },
      { id: 'P2', point: item.schemePoints[1]!.point, marks: 2 },
      { id: 'P3', point: item.schemePoints[2]!.point, marks: 2 },
    ]);
    expect(msg.pupil_answer).toBe(full);
  });

  test('the logged input holds the answer id, the question and the pupil words only', () => {
    const logged = theoryLoggedInput('a1', item, full);
    expect(Object.keys(logged).sort()).toEqual(['answer_id', 'pupil_answer', 'question']);
    expect(JSON.stringify(logged)).not.toMatch(/name|class/i);
  });

  test('an answer over 4000 characters is refused, not cut', () => {
    expect(() => buildTheoryUserMessage(item, 'a'.repeat(4001))).toThrow();
  });
});

describe('reading the model output (rule 3)', () => {
  test('a good reply parses', () => {
    expect(parsed().points).toHaveLength(3);
  });

  test('JSON inside other text or a code fence still parses', () => {
    expect(parseTheoryOutput('Here you are:\n```json\n' + modelText({}) + '\n```', item)).not.toBeNull();
  });

  test.each([
    ['not JSON', 'I think this answer is good.'],
    ['a list', '[1, 2]'],
    ['no points', JSON.stringify({ borderline: false, credited: [], missing: [], safeguarding: false })],
    ['a negative mark', modelText({ points: [{ id: 'P1', awarded: -1, evidence: '' }] })],
    ['a mark that is not a number', modelText({ points: [{ id: 'P1', awarded: 'two', evidence: '' }] })],
    ['no safeguarding', JSON.stringify({ points: [], borderline: false, credited: [], missing: [] })],
    ['a point id twice', modelText({ points: [{ id: 'P1', awarded: 2, evidence: 'x' }, { id: 'P1', awarded: 0, evidence: '' }] })],
  ])('%s is bad output', (_label, text) => {
    expect(parseTheoryOutput(text, item)).toBeNull();
  });

  test('a point id not in the scheme is dropped, never credited', () => {
    const out = parsed({ points: [{ id: 'P9', awarded: 2, evidence: 'Metals conduct heat' }] });
    expect(out.points.map((p) => p.id)).toEqual([]);
    expect(out.droppedIds).toEqual(['P9']);
  });

  test('the model total is ignored: the code adds up the points', () => {
    const mark = markFromModel(item, full, parsed({ total: 99 }));
    expect(mark.marks).toBe(4);
  });

  test('credited and missing keep the copy rules: no exclamation marks or em dashes, at most 5, each short', () => {
    const dash = String.fromCharCode(0x2014);
    const out = parsed({ credited: [`Good${dash}metals conduct!`, ...Array.from({ length: 7 }, (_, i) => `point ${i}`)], missing: ['x'.repeat(400)] });
    const mark = markFromModel(item, full, out);
    expect(mark.credited).toHaveLength(5);
    expect(mark.credited[0]).toBe('Good, metals conduct.');
    expect(mark.missing[0]!.length).toBeLessThanOrEqual(200);
  });
});

describe('marks per scheme point', () => {
  test('full marks: points awarded with a quote from the answer, capped at the item max', () => {
    const out = parsed({
      points: [
        { id: 'P1', awarded: 2, evidence: 'Metals conduct heat' },
        { id: 'P2', awarded: 2, evidence: 'They are also shiny' },
        { id: 'P3', awarded: 2, evidence: 'cooking pots' },
      ],
    });
    const mark = markFromModel(item, full, out);
    expect(mark.marks).toBe(4);
    expect(mark.points.map((p) => p.awarded)).toEqual([2, 2, 2]);
    expect(mark.borderline).toBe(false);
  });

  test('partial marks', () => {
    const mark = markFromModel(item, full, parsed());
    expect(mark.marks).toBe(4);
    const partial = markFromModel(item, full, parsed({ points: [{ id: 'P1', awarded: 2, evidence: 'Metals conduct heat' }] }));
    expect(partial.marks).toBe(2);
  });

  test('a point the model left out counts as 0 with no evidence', () => {
    const mark = markFromModel(item, full, parsed({ points: [{ id: 'P2', awarded: 2, evidence: 'shiny' }] }));
    expect(mark.points).toEqual([
      { id: 'P1', index: 0, awarded: 0, evidence: '' },
      { id: 'P2', index: 1, awarded: 2, evidence: 'shiny' },
      { id: 'P3', index: 2, awarded: 0, evidence: '' },
    ]);
  });

  test('a mark above the point is brought down to the point marks', () => {
    const mark = markFromModel(item, full, parsed({ points: [{ id: 'P1', awarded: 5, evidence: 'Metals conduct heat' }] }));
    expect(mark.points[0]!.awarded).toBe(2);
    expect(mark.marks).toBe(2);
  });

  test('a part mark on a point (1 of 2) is not allowed: 0 and borderline', () => {
    const mark = markFromModel(item, full, parsed({ points: [{ id: 'P1', awarded: 1, evidence: 'Metals conduct heat' }] }));
    expect(mark.points[0]!.awarded).toBe(0);
    expect(mark.borderline).toBe(true);
    expect(mark.reasons).toContain('part_point');
  });

  test('wrong answer: 0 marks, not borderline', () => {
    const wrong = 'Metals are soft and they float on water so we use them for boats and paper.';
    const out = parsed({ points: [], credited: [], missing: ['That metals conduct heat'] });
    const mark = markFromModel(item, wrong, out);
    expect(mark.marks).toBe(0);
    expect(mark.borderline).toBe(false);
  });
});

describe('borderline (runbook S30 item 2)', () => {
  test('the model says it is not confident', () => {
    const mark = markFromModel(item, full, parsed({ borderline: true }));
    expect(mark.borderline).toBe(true);
    expect(mark.reasons).toEqual(['model_unsure']);
  });

  test(`an answer under ${SHORT_ANSWER_WORDS} words but not empty`, () => {
    const mark = markFromModel(item, 'metals conduct heat', parsed({ points: [{ id: 'P1', awarded: 2, evidence: 'metals conduct heat' }] }));
    expect(mark.borderline).toBe(true);
    expect(mark.reasons).toContain('short_answer');
    expect(mark.marks).toBe(2);
  });

  test('exactly 5 words is not short', () => {
    expect(wordCount('metals conduct heat very well')).toBe(5);
    const mark = markFromModel(item, 'metals conduct heat very well', parsed({ points: [{ id: 'P1', awarded: 2, evidence: 'metals conduct heat' }] }));
    expect(mark.reasons).not.toContain('short_answer');
  });

  test('a point awarded with empty evidence', () => {
    const mark = markFromModel(item, full, parsed({ points: [{ id: 'P1', awarded: 2, evidence: '' }] }));
    expect(mark.borderline).toBe(true);
    expect(mark.reasons).toContain('no_evidence');
  });

  test('a point awarded with evidence that is not in the answer', () => {
    const mark = markFromModel(item, full, parsed({ points: [{ id: 'P1', awarded: 2, evidence: 'metals are magnetic' }] }));
    expect(mark.borderline).toBe(true);
    expect(mark.reasons).toContain('no_evidence');
  });

  test('evidence is matched ignoring case, spaces and punctuation', () => {
    const mark = markFromModel(item, full, parsed({ points: [{ id: 'P1', awarded: 2, evidence: 'metals  CONDUCT heat,' }] }));
    expect(mark.reasons).not.toContain('no_evidence');
  });

  test('a withheld point with no evidence is fine', () => {
    expect(markFromModel(item, full, parsed()).borderline).toBe(false);
  });

  test('word count ignores extra spaces and counts words in any letters or numbers', () => {
    expect(wordCount('  metals   conduct\nheat ')).toBe(3);
    expect(wordCount('')).toBe(0);
    expect(wordCount(' ... ')).toBe(0);
  });
});

describe('safeguarding (rule 14)', () => {
  test('no verdict for that answer: no marks, no credited or missing, waits for an admin', () => {
    const mark = markFromModel(item, full, parsed({ safeguarding: true }));
    expect(mark.safeguarding).toBe(true);
    expect(mark.marks).toBe(0);
    expect(mark.points.every((p) => p.awarded === 0)).toBe(true);
    expect(mark.credited).toEqual([]);
    expect(mark.missing).toEqual([]);
    expect(mark.borderline).toBe(true);
    expect(mark.reasons).toContain('safeguarding');
  });
});

describe('marks with no AI call', () => {
  test('an empty answer is 0, not borderline, and needs no AI call', () => {
    for (const empty of ['', '   ', '\n']) {
      const mark = markWithoutAi(item, empty);
      expect(mark).not.toBeNull();
      expect(mark!.marks).toBe(0);
      expect(mark!.borderline).toBe(false);
      expect(mark!.source).toBe('empty');
      expect(mark!.points.map((p) => p.awarded)).toEqual([0, 0, 0]);
    }
  });

  test('a null answer (never typed) is the same as empty', () => {
    expect(markWithoutAi(item, null)!.source).toBe('empty');
  });

  test('an answer with words goes to the AI', () => {
    expect(markWithoutAi(item, 'metals conduct heat')).toBeNull();
  });

  test.each(['bad_output', 'timeout', 'api_error', 'cap'] as const)('fallback (%s): borderline with 0 provisional marks', (reason) => {
    const mark = fallbackMark(item, reason);
    expect(mark.marks).toBe(0);
    expect(mark.borderline).toBe(true);
    expect(mark.reasons).toEqual(['fallback']);
    expect(mark.source).toBe('fallback');
    expect(mark.fallbackReason).toBe(reason);
  });
});

describe('a teacher approving a mark', () => {
  test.each([0, 1, 4])('%i of 4 is allowed', (n) => {
    expect(checkApprovedMarks(n, 4)).toBe(true);
  });

  test.each([-1, 5, 1.5, Number.NaN])('%p of 4 is refused', (n) => {
    expect(checkApprovedMarks(n, 4)).toBe(false);
  });
});

describe('the paper total (runbook S30 items 3 and 4)', () => {
  const items = [
    { id: 'o1', kind: 'objective' as const, marks: 1 },
    { id: 'o2', kind: 'objective' as const, marks: 1 },
    { id: 't1', kind: 'theory' as const, marks: 4 },
    { id: 't2', kind: 'theory' as const, marks: 4 },
  ];
  const done = (marks: number) => ({ marks, borderline: false, approved: false });

  test('final when every answer is marked and nothing waits', () => {
    const t = paperTotal(items, { o1: done(1), o2: done(0), t1: done(3), t2: done(4) });
    expect(t).toEqual({ state: 'final', total: 8, max: 10, percent: 80, waiting: 0, unmarked: 0 });
  });

  test('unanswered items count 0 and do not hold the total', () => {
    expect(paperTotal(items, { o1: done(1) })).toMatchObject({ state: 'final', total: 1, max: 10 });
    expect(paperTotal(items, {})).toMatchObject({ state: 'final', total: 0, percent: 0 });
  });

  test('provisional while a borderline answer waits for approval', () => {
    const t = paperTotal(items, { o1: done(1), t1: { marks: 0, borderline: true, approved: false }, t2: done(2) });
    expect(t).toMatchObject({ state: 'provisional', total: 3, waiting: 1 });
  });

  test('final again once every borderline answer is approved, with the approved marks', () => {
    const t = paperTotal(items, { o1: done(1), t1: { marks: 3, borderline: true, approved: true }, t2: done(2) });
    expect(t).toMatchObject({ state: 'final', total: 6, waiting: 0 });
  });

  test('still marking while an answer has no mark yet', () => {
    const t = paperTotal(items, { o1: done(1), t1: { marks: null, borderline: false, approved: false } });
    expect(t).toMatchObject({ state: 'marking', unmarked: 1 });
  });

  test('a mark above its item max is refused, not hidden', () => {
    expect(() => paperTotal(items, { t1: done(5) })).toThrow();
  });
});
