/**
 * Tests for the exam results (runbook S31; specs/prd.md FR-31 and FR-32;
 * specs/framework.md stage 7; CLAUDE.md rules 6, 7 and 14; D-69).
 * Written before the code.
 */
import { buildResults, RESULTS_COPY, retakeNudge, sittingFor, stillToRevise, type ResultItem, type ResultsInput } from './results';

const objective = (n: number, o: Partial<ResultItem> = {}): ResultItem => ({
  number: n,
  kind: 'objective',
  question: `Objective ${n}`,
  marks: 1,
  awarded: 1,
  status: 'marked',
  segmentCode: '1A',
  options: ['Wood', 'Iron', 'Glass', 'Paper'],
  chosen: 1,
  correct: 1,
  answer: null,
  credited: [],
  missing: [],
  suggested: '',
  ...o,
});

const theory = (n: number, o: Partial<ResultItem> = {}): ResultItem => ({
  number: n,
  kind: 'theory',
  question: `Theory ${n}`,
  marks: 4,
  awarded: 4,
  status: 'marked',
  segmentCode: '1B',
  options: [],
  chosen: null,
  correct: null,
  answer: 'Metals conduct heat.',
  credited: ['Metals conduct heat'],
  missing: [],
  suggested: 'Metals conduct heat, so pots are made of metal.',
  ...o,
});

const paper = (items: ResultItem[], o: Partial<ResultsInput> = {}): ResultsInput => ({ paper: 'A', repeat: false, state: 'final', total: 5, max: 5, items, ...o });

describe('the top of the results (FR-31, runbook S31 item 1)', () => {
  test('"You scored <marks> out of <max>."', () => {
    expect(buildResults(paper([objective(1), theory(1)], { total: 5, max: 5 })).headline).toBe('You scored 5 out of 5.');
  });

  test('a provisional total says the score may go up', () => {
    const r = buildResults(paper([theory(1, { status: 'checking', awarded: 0 })], { state: 'provisional', total: 0, max: 4 }));
    expect(r.headline).toBe('You scored 0 out of 4.');
    expect(r.provisionalNote).toBe('Some answers are being checked by a teacher. Your score may go up.');
  });

  test('a final total has no provisional line', () => {
    expect(buildResults(paper([objective(1)])).provisionalNote).toBeNull();
  });

  test('while still marking, no score is shown', () => {
    const r = buildResults(paper([theory(1, { status: 'marking', awarded: null })], { state: 'marking', total: 0, max: 4 }));
    expect(r.headline).toBe('Your paper is still being marked. Your results will show here soon.');
    expect(r.cards).toEqual([]);
  });

  test('a repeat paper says so (runbook S31 item 3)', () => {
    expect(buildResults(paper([objective(1)], { repeat: true })).repeatNote).toBe('This was a repeat paper: the same questions as before, in a new order.');
    expect(buildResults(paper([objective(1)])).repeatNote).toBeNull();
  });
});

describe('one card for every question where marks were lost (runbook S31 item 2)', () => {
  test('full marks give no card', () => {
    expect(buildResults(paper([objective(1), theory(1)])).cards).toEqual([]);
  });

  test('a wrong objective answer: your answer muted, the good answer in teal, a link to its part', () => {
    const [card] = buildResults(paper([objective(3, { chosen: 0, awarded: 0, segmentCode: '1C' })])).cards;
    expect(card).toEqual({
      key: 'objective-3',
      label: 'Objective question 3',
      question: 'Objective 3',
      marksLine: '0 of 1 mark',
      yourAnswer: 'Wood',
      goodAnswer: 'Iron',
      credited: null,
      missing: null,
      note: null,
      watch: { segmentCode: '1C', label: 'Watch part 1C again' },
    });
  });

  test('an unanswered objective question says "No answer"', () => {
    const [card] = buildResults(paper([objective(2, { chosen: null, awarded: 0 })])).cards;
    expect(card!.yourAnswer).toBe('No answer');
  });

  test('a theory answer with lost marks: what was credited, what was missing, a good answer', () => {
    const [card] = buildResults(paper([theory(1, { awarded: 2, credited: ['Metals conduct heat'], missing: ['A use for that property'] })])).cards;
    expect(card).toMatchObject({
      label: 'Theory question 1',
      marksLine: '2 of 4 marks',
      yourAnswer: 'Metals conduct heat.',
      credited: ['Metals conduct heat'],
      missing: ['A use for that property'],
      goodAnswer: 'Metals conduct heat, so pots are made of metal.',
      note: null,
      watch: { segmentCode: '1B', label: 'Watch part 1B again' },
    });
  });

  test('nothing credited shows an empty list, not a made-up line', () => {
    const [card] = buildResults(paper([theory(1, { awarded: 0, credited: [], missing: ['Everything'] })])).cards;
    expect(card!.credited).toEqual([]);
  });

  test('an empty theory answer says "No answer"', () => {
    const [card] = buildResults(paper([theory(1, { awarded: 0, answer: '  ' })])).cards;
    expect(card!.yourAnswer).toBe('No answer');
  });

  test('a theory question never typed in (no answer row text) says "No answer"', () => {
    const [card] = buildResults(paper([theory(1, { awarded: 0, answer: null })])).cards;
    expect(card!.yourAnswer).toBe('No answer');
  });

  test('"Being checked by a teacher": no mark, no credited or missing, the answer and a good answer stay', () => {
    const [card] = buildResults(paper([theory(2, { status: 'checking', awarded: 1 })], { state: 'provisional' })).cards;
    expect(card).toMatchObject({ marksLine: null, credited: null, missing: null, note: 'Being checked by a teacher', yourAnswer: 'Metals conduct heat.' });
  });

  test('a safeguarding answer (rule 14): a neutral line and no verdict at all', () => {
    const [card] = buildResults(paper([theory(2, { status: 'held', awarded: 0 })], { state: 'provisional' })).cards;
    expect(card).toEqual({
      key: 'theory-2',
      label: 'Theory question 2',
      question: 'Theory 2',
      marksLine: null,
      yourAnswer: null,
      goodAnswer: null,
      credited: null,
      missing: null,
      note: 'Thank you for sharing. A teacher may check in with you.',
      watch: null,
    });
  });

  test('a theory item with no good answer in the content shows none, not an empty line', () => {
    const [card] = buildResults(paper([theory(1, { awarded: 0, suggested: ' ' })])).cards;
    expect(card!.goodAnswer).toBeNull();
  });

  test('an option index that is not in the list is treated as no answer, and a missing key as no good answer', () => {
    const [card] = buildResults(paper([objective(1, { chosen: 7, correct: null, awarded: 0 })])).cards;
    expect(card!.yourAnswer).toBe('No answer');
    expect(card!.goodAnswer).toBeNull();
    const [card2] = buildResults(paper([objective(1, { chosen: 0, correct: 9, awarded: 0 })])).cards;
    expect(card2!.goodAnswer).toBeNull();
  });

  test('a repeat paper still being marked keeps the repeat line', () => {
    expect(buildResults(paper([], { state: 'marking', repeat: true })).repeatNote).toBe(RESULTS_COPY.repeat);
  });

  test('a question with no part gives no link', () => {
    const [card] = buildResults(paper([objective(1, { chosen: 0, awarded: 0, segmentCode: null })])).cards;
    expect(card!.watch).toBeNull();
  });

  test('objective cards come first, then theory, each in question order', () => {
    const r = buildResults(
      paper([theory(2, { awarded: 0 }), objective(5, { chosen: 0, awarded: 0 }), theory(1, { awarded: 1 }), objective(2, { chosen: 0, awarded: 0 })]),
    );
    expect(r.cards.map((c) => c.key)).toEqual(['objective-2', 'objective-5', 'theory-1', 'theory-2']);
  });

  test('no copy has an exclamation mark or a dash (rule 7)', () => {
    const r = buildResults(paper([objective(1, { chosen: 0, awarded: 0 }), theory(1, { status: 'held' }), theory(2, { status: 'checking' })], { state: 'provisional', repeat: true }));
    const text = JSON.stringify(r);
    expect(text).not.toMatch(/[!—–]/);
  });
});

describe('weak parts (runbook S31 items 3 and 5)', () => {
  test('the parts of the questions that lost marks, once each, in order', () => {
    const r = buildResults(
      paper([
        objective(1, { chosen: 0, awarded: 0, segmentCode: '1D' }),
        objective(2, { chosen: 0, awarded: 0, segmentCode: '1A' }),
        theory(1, { awarded: 2, segmentCode: '1D' }),
        theory(2, { segmentCode: '1E' }),
      ]),
    );
    expect(r.weakSegments).toEqual(['1A', '1D']);
  });

  test('an answer still being checked or held does not count as weak', () => {
    const r = buildResults(paper([theory(1, { status: 'checking', awarded: 0 }), theory(2, { status: 'held', awarded: 0, segmentCode: '1C' })], { state: 'provisional' }));
    expect(r.weakSegments).toEqual([]);
  });

  test('still to revise: weak parts with no lesson attempt since the exam', () => {
    expect(stillToRevise(['1A', '1D'], ['1D'])).toEqual(['1A']);
    expect(stillToRevise(['1A'], [])).toEqual(['1A']);
    expect(stillToRevise([], ['1A'])).toEqual([]);
  });
});

describe('a retake that did not improve (runbook S31 item 4)', () => {
  const previous = { percent: 60, weakSegments: ['1B', '1D'] };

  test('no revision and no better: the nudge names the parts', () => {
    expect(retakeNudge({ previous, percent: 60, revisedSince: [] })).toBe('It might help to look at parts 1B and 1D again before your next try.');
  });

  test('one part and three parts read naturally', () => {
    expect(retakeNudge({ previous: { percent: 50, weakSegments: ['1C'] }, percent: 40, revisedSince: [] })).toBe('It might help to look at part 1C again before your next try.');
    expect(retakeNudge({ previous: { percent: 50, weakSegments: ['1A', '1B', '1C'] }, percent: 40, revisedSince: [] })).toBe(
      'It might help to look at parts 1A, 1B and 1C again before your next try.',
    );
  });

  test('no nudge when it improved', () => {
    expect(retakeNudge({ previous, percent: 70, revisedSince: [] })).toBeNull();
  });

  test('no nudge when a weak part was revised in between', () => {
    expect(retakeNudge({ previous, percent: 50, revisedSince: ['1D'] })).toBeNull();
  });

  test('no nudge on a first paper or with no weak parts before', () => {
    expect(retakeNudge({ previous: null, percent: 10, revisedSince: [] })).toBeNull();
    expect(retakeNudge({ previous: { percent: 50, weakSegments: [] }, percent: 40, revisedSince: [] })).toBeNull();
  });
});

describe('which paper a sitting uses (FR-32, runbook S31 item 3)', () => {
  test('first Paper A, then Paper B, then A and B again as repeat papers in a new order', () => {
    expect([0, 1, 2, 3, 4].map(sittingFor)).toEqual([
      { paper: 'A', repeat: false },
      { paper: 'B', repeat: false },
      { paper: 'A', repeat: true },
      { paper: 'B', repeat: true },
      { paper: 'A', repeat: true },
    ]);
  });

  test('a negative or broken count is refused', () => {
    expect(() => sittingFor(-1)).toThrow();
    expect(() => sittingFor(1.5)).toThrow();
  });
});
