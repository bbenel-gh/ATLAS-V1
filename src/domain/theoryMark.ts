/**
 * Theory marking rules (runbook S30; specs/prd.md FR-30 and section 8;
 * specs/framework.md "AI marking of theory answers"; specs/ai-prompts.md;
 * CLAUDE.md rules 2, 3, 13, 14; D-68). Pure TypeScript, zod only.
 *
 * The model reads the answer against the scheme points. The code decides the
 * mark: each point is 0 or its full marks, the item is capped at its max, the
 * model's own total is ignored, and an answer is borderline (a teacher checks
 * it) when the model is unsure, the answer is under 5 words, or a point was
 * awarded without a quote from the answer. A failed call or a safeguarding
 * verdict gives 0 provisional marks and waits for an admin.
 */
import { z } from 'zod';

import { cleanReadBack, extractJsonObject } from './aiSchemas.ts';
import { theoryItemMarks, totalScore } from './scoring.ts';

export const THEORY_MODEL = 'claude-sonnet-5-5';
export const THEORY_ANSWER_MAX = 4000;
export const SHORT_ANSWER_WORDS = 5;
const NOTE_MAX = 200;
const NOTES_MAX = 5;
const EVIDENCE_MAX = 300;

/** specs/ai-prompts.md "ai-mark-theory", word for word (amended for evidence, D-68). */
export const THEORY_SYSTEM_PROMPT = `You mark one theory answer for ATLAS, a learning app for Basic 7 pupils in Ghana, in the style of BECE marking.
The marking scheme lists acceptable points. It is a guide, not a fixed key: credit any answer that carries the same idea in different words.
You return JSON only.

You receive: question, max_marks, scheme_points (list of {id, point, marks}), pupil_answer.

Rules:
- Award marks per scheme point the answer clearly carries. Never exceed max_marks.
- awarded: 0 or the point's full marks, nothing in between.
- evidence: the words in pupil_answer that carry the point, copied exactly, or "" when the point is not awarded.
- borderline: true if you are not confident about any awarded or withheld point.
- credited and missing: short plain phrases the pupil will read after the exam.
- safeguarding: true only if the text suggests the pupil may be in danger, being harmed, or in serious distress. Otherwise false.
- If the text is not an attempt at the question (jokes, insults, random letters), award 0 for every point.

Return exactly:
{"points": [{"id": string, "awarded": number, "evidence": string}], "total": number, "borderline": boolean, "credited": [string], "missing": [string], "safeguarding": boolean}`;

export type SchemePoint = { point: string; marks: number };
export type TheoryItem = { question: string; marks: number; schemePoints: SchemePoint[] };

export type BorderlineReason = 'model_unsure' | 'short_answer' | 'no_evidence' | 'part_point' | 'safeguarding' | 'fallback';
export type TheoryFallbackReason = 'bad_output' | 'timeout' | 'api_error' | 'cap';

export type PointMark = { id: string; index: number; awarded: number; evidence: string };

/** What is stored for one theory answer (exam_answers.marks_awarded, borderline and ai_notes). */
export type TheoryMark = {
  marks: number;
  borderline: boolean;
  reasons: BorderlineReason[];
  points: PointMark[];
  credited: string[];
  missing: string[];
  safeguarding: boolean;
  source: 'ai' | 'empty' | 'fallback';
  fallbackReason?: TheoryFallbackReason;
};

export const pointId = (index: number): string => `P${index + 1}`;

/** Words made of letters or numbers; punctuation alone is not a word. */
export function wordCount(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

const answerText = z.string().max(THEORY_ANSWER_MAX);

/** The user message (rule 2: the question, the scheme and the pupil's words, never a name). */
export function buildTheoryUserMessage(item: TheoryItem, answer: string): string {
  return JSON.stringify({
    question: item.question,
    max_marks: item.marks,
    scheme_points: item.schemePoints.map((p, i) => ({ id: pointId(i), point: p.point, marks: p.marks })),
    pupil_answer: answerText.parse(answer),
  });
}

/** What goes in ai_calls.input (rule 9): the answer id, the question and the pupil's words only. */
export function theoryLoggedInput(answerId: string, item: TheoryItem, answer: string): Record<string, unknown> {
  return { answer_id: answerId, question: item.question, pupil_answer: answer };
}

const modelOutputSchema = z.object({
  points: z.array(z.object({ id: z.string(), awarded: z.number().finite().min(0), evidence: z.string().default('') })),
  total: z.number().optional(),
  borderline: z.boolean(),
  credited: z.array(z.string()).default([]),
  missing: z.array(z.string()).default([]),
  safeguarding: z.boolean(),
});

export type TheoryModelOutput = {
  points: { id: string; awarded: number; evidence: string }[];
  borderline: boolean;
  credited: string[];
  missing: string[];
  safeguarding: boolean;
  /** Point ids the model gave that are not in the scheme (logged, never credited). */
  droppedIds: string[];
};

/** The model's text as a marking, or null (bad output, rule 3). */
export function parseTheoryOutput(text: string, item: TheoryItem): TheoryModelOutput | null {
  const parsed = modelOutputSchema.safeParse(extractJsonObject(text));
  if (!parsed.success) return null;
  const ids = parsed.data.points.map((p) => p.id);
  if (new Set(ids).size !== ids.length) return null;
  const known = new Set(item.schemePoints.map((_, i) => pointId(i)));
  return {
    points: parsed.data.points.filter((p) => known.has(p.id)),
    borderline: parsed.data.borderline,
    credited: parsed.data.credited,
    missing: parsed.data.missing,
    safeguarding: parsed.data.safeguarding,
    droppedIds: ids.filter((id) => !known.has(id)),
  };
}

const notes = (list: string[]) =>
  list
    .map((s) => cleanReadBack(s).slice(0, NOTE_MAX).trim())
    .filter((s) => s.length > 0)
    .slice(0, NOTES_MAX);

/** Lower case, letters and numbers only, single spaces: so a quote matches whatever its spacing or commas. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const zeroPoints = (item: TheoryItem): PointMark[] => item.schemePoints.map((_, i) => ({ id: pointId(i), index: i, awarded: 0, evidence: '' }));

/** The mark from a parsed model output. The code, not the model, adds up the points. */
export function markFromModel(item: TheoryItem, answer: string, out: TheoryModelOutput): TheoryMark {
  const reasons = new Set<BorderlineReason>();
  if (out.borderline) reasons.add('model_unsure');
  const words = wordCount(answer);
  if (words > 0 && words < SHORT_ANSWER_WORDS) reasons.add('short_answer');

  if (out.safeguarding) {
    // Rule 14: no verdict for this answer. Nothing credited, nothing missing; an admin looks at it.
    reasons.add('safeguarding');
    return { marks: 0, borderline: true, reasons: [...reasons], points: zeroPoints(item), credited: [], missing: [], safeguarding: true, source: 'ai' };
  }

  const answerPlain = ` ${plain(answer)} `;
  const byId = new Map(out.points.map((p) => [p.id, p]));
  const points = item.schemePoints.map((sp, index): PointMark => {
    const id = pointId(index);
    const given = byId.get(id);
    const evidence = (given?.evidence ?? '').trim().slice(0, EVIDENCE_MAX);
    if (!given || given.awarded === 0) return { id, index, awarded: 0, evidence };
    if (given.awarded < sp.marks) {
      reasons.add('part_point');
      return { id, index, awarded: 0, evidence };
    }
    const quote = plain(evidence);
    if (quote.length === 0 || !answerPlain.includes(` ${quote} `)) reasons.add('no_evidence');
    return { id, index, awarded: sp.marks, evidence };
  });

  return {
    marks: theoryItemMarks(points, item.marks),
    borderline: reasons.size > 0,
    reasons: [...reasons],
    points,
    credited: notes(out.credited),
    missing: notes(out.missing),
    safeguarding: false,
    source: 'ai',
  };
}

/** An empty answer needs no AI call: 0 marks, not borderline. Anything with words returns null (ask the AI). */
export function markWithoutAi(item: TheoryItem, answer: string | null): TheoryMark | null {
  if ((answer ?? '').trim().length > 0) return null;
  return { marks: 0, borderline: false, reasons: [], points: zeroPoints(item), credited: [], missing: [], safeguarding: false, source: 'empty' };
}

/** A failed call, bad output twice, or a cap: 0 provisional marks, and a teacher marks it. */
export function fallbackMark(item: TheoryItem, reason: TheoryFallbackReason): TheoryMark {
  return {
    marks: 0,
    borderline: true,
    reasons: ['fallback'],
    points: zeroPoints(item),
    credited: [],
    missing: [],
    safeguarding: false,
    source: 'fallback',
    fallbackReason: reason,
  };
}

/** A mark an admin may set: a whole number from 0 to the item's max. */
export function checkApprovedMarks(marks: number, itemMax: number): boolean {
  return Number.isInteger(marks) && marks >= 0 && marks <= itemMax;
}

export type PaperItem = { id: string; kind: 'objective' | 'theory'; marks: number };
export type AnswerMark = { marks: number | null; borderline: boolean; approved: boolean };

/**
 * The paper's total. 'marking' while an answer has no mark yet, 'provisional'
 * while a borderline answer waits for approval, else 'final'. Unanswered items count 0.
 */
export function paperTotal(items: PaperItem[], answers: Record<string, AnswerMark | undefined>) {
  let objective = 0;
  let theory = 0;
  let max = 0;
  let waiting = 0;
  let unmarked = 0;
  for (const it of items) {
    max += it.marks;
    const a = answers[it.id];
    if (!a) continue;
    if (a.marks === null) {
      unmarked += 1;
      continue;
    }
    if (!checkApprovedMarks(a.marks, it.marks)) throw new Error(`the mark for ${it.id} must be a whole number from 0 to ${it.marks}`);
    if (a.borderline && !a.approved) waiting += 1;
    if (it.kind === 'objective') objective += a.marks;
    else theory += a.marks;
  }
  const t = totalScore(objective, theory, max);
  const state: 'marking' | 'provisional' | 'final' = unmarked > 0 ? 'marking' : waiting > 0 ? 'provisional' : 'final';
  return { state, total: t.total, max: t.max, percent: t.percent, waiting, unmarked };
}
