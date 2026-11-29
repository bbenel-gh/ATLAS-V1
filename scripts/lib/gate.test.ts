/**
 * Quality gate rules (runbook S27 item 3; specs/prd.md 8.4; D-65).
 * Written before scripts/lib/gate.ts.
 */
import {
  GATE_PASS,
  exampleGateCsv,
  parseCsv,
  parseGateSample,
  resultsCsv,
  scoreGate,
  type GateResult,
  type GateRow,
} from './gate.ts';

const HEADER = 'id,segment,try,answer,reason,reviewer_answer,reviewer_reasoning';

describe('parseCsv', () => {
  it('reads plain rows, with CRLF and a last newline', () => {
    expect(parseCsv('a,b\r\nc,d\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });

  it('reads quoted fields with commas, quotes and line breaks', () => {
    expect(parseCsv('"x, y","he said ""no""","two\nlines"\n')).toEqual([['x, y', 'he said "no"', 'two\nlines']]);
  });

  it('keeps empty fields and skips blank lines', () => {
    expect(parseCsv('a,,c\n\n,b,\n')).toEqual([
      ['a', '', 'c'],
      ['', 'b', ''],
    ]);
  });

  it('drops a byte order mark', () => {
    expect(parseCsv('﻿a,b\n')).toEqual([['a', 'b']]);
  });
});

describe('parseGateSample', () => {
  it('reads the runbook columns', () => {
    const r = parseGateSample(`${HEADER}\ng1,1B,1,Iron,"It is hard, so strong",yes,no\n`);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { line: 2, id: 'g1', segment: '1B', tryNumber: 1, answer: 'Iron', reason: 'It is hard, so strong', reviewerAnswer: true, reviewerReasoning: false },
    ]);
  });

  it('yes and no in any case, with spaces around', () => {
    const r = parseGateSample(`${HEADER}\ng1,1B,2,a,b, YES ,No\n`);
    expect(r.rows[0]).toMatchObject({ reviewerAnswer: true, reviewerReasoning: false, tryNumber: 2 });
  });

  it('a wrong header is one plain error', () => {
    expect(parseGateSample('id,answer\ng1,x\n')).toEqual({
      rows: [],
      errors: [`The first line must be: ${HEADER}`],
    });
  });

  it('names each bad row by its line, and keeps the good ones', () => {
    const r = parseGateSample(
      `${HEADER}\ng1,1B,1,a,b,yes,yes\ng2,1B,4,a,b,yes,yes\ng3,1b,1,a,b,maybe,yes\n,1B,1,a,b,yes,yes\ng1,1B,1,a,b,yes,yes\ng6,1B,1,a\n`,
    );
    expect(r.rows.map((x) => x.id)).toEqual(['g1']);
    expect(r.errors).toEqual([
      'Line 3: try must be 1, 2 or 3',
      'Line 4: segment must look like 1B',
      'Line 4: reviewer_answer must be yes or no',
      'Line 5: id is empty',
      'Line 6: id g1 is used twice',
      'Line 7: needs 7 columns, has 4',
    ]);
  });

  it('an empty file is an error, not zero rows that pass', () => {
    expect(parseGateSample(`${HEADER}\n`).errors).toEqual(['No rows after the first line']);
    expect(parseGateSample('').errors).toEqual([`The first line must be: ${HEADER}`]);
  });
});

const row = (id: string, segment: string, tryNumber: number, reviewerAnswer: boolean, reviewerReasoning: boolean): GateRow => ({
  line: 2, id, segment, tryNumber, answer: 'a', reason: 'b', reviewerAnswer, reviewerReasoning,
});
const ai = (answerCorrect: 'yes' | 'no' | 'unsure', reasoningSound: 'yes' | 'no' | 'unsure') => ({ answerCorrect, reasoningSound });

describe('scoreGate', () => {
  it('pass marks: answer 85%, reasoning 80% (prd 8.4)', () => {
    expect(GATE_PASS).toEqual({ answer: 85, reasoning: 80 });
  });

  it('counts agreement, unsure, fallbacks, and groups the disagreements by question', () => {
    const results: GateResult[] = [
      { row: row('g1', '1B', 1, true, true), ai: ai('yes', 'yes'), model: 'm' },
      { row: row('g2', '1B', 1, true, false), ai: ai('yes', 'yes'), model: 'm' },
      { row: row('g3', '1B', 2, false, false), ai: ai('unsure', 'no'), model: 'm' },
      { row: row('g4', '1C', 1, true, true), ai: null, model: null },
    ];
    expect(scoreGate(results)).toEqual({
      total: 4,
      answerAgree: 2,
      reasoningAgree: 2,
      answerPct: 50,
      reasoningPct: 50,
      unsure: 1,
      fallbacks: 1,
      answerPass: false,
      reasoningPass: false,
      disagreements: [
        { question: '1B try 1', ids: ['g2'] },
        { question: '1B try 2', ids: ['g3'] },
        { question: '1C try 1', ids: ['g4'] },
      ],
    });
  });

  it('exactly at the pass marks passes; percentages to one decimal', () => {
    const many = (n: number, agree: number, which: 'answer' | 'reasoning'): GateResult[] =>
      Array.from({ length: n }, (_, i) => ({
        row: row(`g${i}`, '1A', 1, true, true),
        ai: which === 'answer' ? ai(i < agree ? 'yes' : 'no', 'yes') : ai('yes', i < agree ? 'yes' : 'no'),
        model: 'm',
      }));
    expect(scoreGate(many(20, 17, 'answer'))).toMatchObject({ answerPct: 85, answerPass: true });
    expect(scoreGate(many(20, 16, 'reasoning'))).toMatchObject({ reasoningPct: 80, reasoningPass: true });
    expect(scoreGate(many(3, 2, 'answer'))).toMatchObject({ answerPct: 66.7, answerPass: false });
  });

  it('no results is never a pass', () => {
    expect(scoreGate([])).toMatchObject({ total: 0, answerPct: 0, reasoningPct: 0, answerPass: false, reasoningPass: false });
  });
});

describe('resultsCsv', () => {
  it('one line per row, quoted where needed, no pupil words', () => {
    const csv = resultsCsv([
      { row: { ...row('g1', '1B', 1, true, false), answer: 'Iron, mostly', reason: 'secret words' }, ai: ai('yes', 'no'), model: 'claude-sonnet-5-5' },
      { row: row('g2', '1C', 2, false, true), ai: null, model: null },
    ]);
    expect(csv).toBe(
      'id,segment,try,reviewer_answer,ai_answer,answer_agrees,reviewer_reasoning,ai_reasoning,reasoning_agrees,model\n' +
        'g1,1B,1,yes,yes,yes,no,no,yes,claude-sonnet-5-5\n' +
        'g2,1C,2,no,no verdict,no,yes,no verdict,no,\n',
    );
    expect(csv).not.toContain('secret');
  });
});

describe('exampleGateCsv', () => {
  it('is 5 valid rows of made-up answers', () => {
    const r = parseGateSample(exampleGateCsv());
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(5);
  });
});
