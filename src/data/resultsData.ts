import { z } from 'zod';

import type { ResultItem, ResultsInput } from '@/domain/results';

/**
 * Reads get_exam_results (runbook S31; D-69). Pure, so it is tested in Jest.
 * Numeric columns may arrive as text; they are read as numbers.
 */
const num = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)]).transform(Number);

const itemSchema = z.object({
  number: z.number().int().min(1),
  kind: z.enum(['objective', 'theory']),
  question: z.string(),
  options: z.array(z.string()),
  marks: num,
  awarded: num.nullable(),
  status: z.enum(['marked', 'checking', 'marking', 'held']),
  segment_code: z.string().nullable(),
  chosen: z.number().int().nullable(),
  correct: z.number().int().nullable(),
  answer: z.string().nullable(),
  credited: z.array(z.string()),
  missing: z.array(z.string()),
  suggested: z.string(),
});

const replySchema = z.object({
  attempt_id: z.string(),
  topic_code: z.string(),
  paper: z.enum(['A', 'B']),
  repeat: z.boolean(),
  state: z.enum(['marking', 'provisional', 'final']),
  total: num,
  max: num,
  percent: num,
  items: z.array(itemSchema),
  previous: z.object({ percent: num, weak_segments: z.array(z.string()) }).nullable(),
  revised_since: z.array(z.string()),
});

export type ExamResults = {
  attemptId: string;
  topicCode: string;
  percent: number;
  input: ResultsInput;
  previous: { percent: number; weakSegments: string[] } | null;
  revisedSince: string[];
};

export function parseResultsReply(raw: unknown): ExamResults | null {
  const r = replySchema.safeParse(raw);
  if (!r.success) return null;
  const d = r.data;
  const items: ResultItem[] = d.items.map((i) => ({
    number: i.number,
    kind: i.kind,
    question: i.question,
    options: i.options,
    marks: i.marks,
    awarded: i.awarded,
    status: i.status,
    segmentCode: i.segment_code,
    chosen: i.chosen,
    correct: i.correct,
    answer: i.answer,
    credited: i.credited,
    missing: i.missing,
    suggested: i.suggested,
  }));
  return {
    attemptId: d.attempt_id,
    topicCode: d.topic_code,
    percent: d.percent,
    input: { paper: d.paper, repeat: d.repeat, state: d.state, total: d.total, max: d.max, items },
    previous: d.previous ? { percent: d.previous.percent, weakSegments: d.previous.weak_segments } : null,
    revisedSince: d.revised_since,
  };
}
