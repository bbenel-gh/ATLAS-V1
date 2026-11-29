/**
 * Quality gate rules for `npm run gate` (runbook S27 item 3; specs/prd.md 8.4; D-65).
 *
 * The sample is a CSV the reviewer fills in by hand, without seeing the AI's
 * verdict: id, segment, try, answer, reason, reviewer_answer, reviewer_reasoning
 * (yes or no). The runner sends each answer to ai-check and compares. An
 * "unsure" from the AI, or no verdict at all (a fallback), counts as not
 * agreeing and is reported on its own line. The results file holds verdicts
 * only, never the pupils' words.
 */

export const GATE_COLUMNS = ['id', 'segment', 'try', 'answer', 'reason', 'reviewer_answer', 'reviewer_reasoning'] as const;
export const GATE_PASS = { answer: 85, reasoning: 80 } as const;

export type GateRow = {
  line: number;
  id: string;
  segment: string;
  tryNumber: number;
  answer: string;
  reason: string;
  reviewerAnswer: boolean;
  reviewerReasoning: boolean;
};
type Verdict = 'yes' | 'no' | 'unsure';
export type GateResult = { row: GateRow; ai: { answerCorrect: Verdict; reasoningSound: Verdict } | null; model: string | null };

/** RFC 4180 CSV: quoted fields may hold commas, "" for a quote, and line breaks. Blank lines are skipped. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const endRow = () => {
    row.push(field);
    if (!(row.length === 1 && row[0] === '')) rows.push(row);
    row = [];
    field = '';
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      endRow();
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length > 0) endRow();
  return rows;
}

const yesNo = (v: string): boolean | null => {
  const t = v.trim().toLowerCase();
  return t === 'yes' ? true : t === 'no' ? false : null;
};

/**
 * The CSV's rows, line numbers counted the way a spreadsheet shows them
 * (header is line 1). Quoted line breaks inside a field are rare in a sample,
 * so a row's line is its position, which is what the reviewer sees.
 */
export function parseGateSample(text: string): { rows: GateRow[]; errors: string[] } {
  const all = parseCsv(text);
  const header = all[0]?.map((h) => h.trim().toLowerCase()).join(',');
  if (header !== GATE_COLUMNS.join(',')) return { rows: [], errors: [`The first line must be: ${GATE_COLUMNS.join(',')}`] };
  if (all.length === 1) return { rows: [], errors: ['No rows after the first line'] };

  const rows: GateRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  all.slice(1).forEach((cells, i) => {
    const line = i + 2;
    if (cells.length !== GATE_COLUMNS.length) {
      errors.push(`Line ${line}: needs ${GATE_COLUMNS.length} columns, has ${cells.length}`);
      return;
    }
    const [id, segment, tryText, answer, reason, ra, rr] = cells.map((c) => c.trim()) as [string, string, string, string, string, string, string];
    const problems: string[] = [];
    if (!id) problems.push('id is empty');
    else if (seen.has(id)) problems.push(`id ${id} is used twice`);
    if (!/^[1-9][A-Z]{1,2}$/.test(segment)) problems.push('segment must look like 1B');
    const tryNumber = Number(tryText);
    if (![1, 2, 3].includes(tryNumber)) problems.push('try must be 1, 2 or 3');
    const reviewerAnswer = yesNo(ra);
    const reviewerReasoning = yesNo(rr);
    if (reviewerAnswer === null) problems.push('reviewer_answer must be yes or no');
    if (reviewerReasoning === null) problems.push('reviewer_reasoning must be yes or no');
    if (problems.length > 0 || reviewerAnswer === null || reviewerReasoning === null) {
      for (const p of problems) errors.push(`Line ${line}: ${p}`);
      return;
    }
    seen.add(id);
    rows.push({ line, id, segment, tryNumber, answer, reason, reviewerAnswer, reviewerReasoning });
  });
  return { rows, errors };
}

const agrees = (reviewer: boolean, ai: Verdict | undefined) => (reviewer ? ai === 'yes' : ai === 'no');
const pct = (n: number, total: number) => (total === 0 ? 0 : Math.round((n / total) * 1000) / 10);

export function scoreGate(results: GateResult[]) {
  let answerAgree = 0;
  let reasoningAgree = 0;
  let unsure = 0;
  let fallbacks = 0;
  const byQuestion = new Map<string, string[]>();
  for (const r of results) {
    const a = agrees(r.row.reviewerAnswer, r.ai?.answerCorrect);
    const b = agrees(r.row.reviewerReasoning, r.ai?.reasoningSound);
    if (a) answerAgree++;
    if (b) reasoningAgree++;
    if (!r.ai) fallbacks++;
    else if (r.ai.answerCorrect === 'unsure' || r.ai.reasoningSound === 'unsure') unsure++;
    if (!a || !b) {
      const q = `${r.row.segment} try ${r.row.tryNumber}`;
      byQuestion.set(q, [...(byQuestion.get(q) ?? []), r.row.id]);
    }
  }
  const total = results.length;
  const answerPct = pct(answerAgree, total);
  const reasoningPct = pct(reasoningAgree, total);
  return {
    total,
    answerAgree,
    reasoningAgree,
    answerPct,
    reasoningPct,
    unsure,
    fallbacks,
    answerPass: total > 0 && answerPct >= GATE_PASS.answer,
    reasoningPass: total > 0 && reasoningPct >= GATE_PASS.reasoning,
    disagreements: [...byQuestion.entries()].sort(([x], [y]) => x.localeCompare(y)).map(([question, ids]) => ({ question, ids })),
  };
}

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const yn = (b: boolean) => (b ? 'yes' : 'no');

/** Verdicts only: the pupils' words stay in the sample file. */
export function resultsCsv(results: GateResult[]): string {
  const head = 'id,segment,try,reviewer_answer,ai_answer,answer_agrees,reviewer_reasoning,ai_reasoning,reasoning_agrees,model';
  const lines = results.map((r) => {
    const aiA = r.ai?.answerCorrect ?? 'no verdict';
    const aiR = r.ai?.reasoningSound ?? 'no verdict';
    return [
      r.row.id,
      r.row.segment,
      String(r.row.tryNumber),
      yn(r.row.reviewerAnswer),
      aiA,
      yn(agrees(r.row.reviewerAnswer, r.ai?.answerCorrect)),
      yn(r.row.reviewerReasoning),
      aiR,
      yn(agrees(r.row.reviewerReasoning, r.ai?.reasoningSound)),
      r.model ?? '',
    ].map(cell).join(',');
  });
  return `${[head, ...lines].join('\n')}\n`;
}

/** Five made-up rows for trying the runner. No real pupil wrote these. */
export function exampleGateCsv(): string {
  return [
    GATE_COLUMNS.join(','),
    'ex1,1B,1,Iron,"It is hard and does not bend easily",yes,yes',
    'ex2,1B,1,Iron,"Because it is heavy, and heavy things are strong",yes,no',
    'ex3,1B,1,Plastic,"It is light so it is strong",no,no',
    'ex4,1B,2,Wood,"Wood bends a little before it breaks",yes,yes',
    'ex5,1C,1,asdf,lol,no,no',
    '',
  ].join('\n');
}
