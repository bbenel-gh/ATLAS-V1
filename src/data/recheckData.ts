/**
 * Reading get_recheck_items and recheck_due (runbook S33; D-71). Pure, so it
 * is tested in Jest; src/data/recheck.ts does the reading. No accepted answer
 * ever reaches the phone: only one tap_correct flag per option (as D-56).
 */
import { z } from 'zod';

import type { SegmentCheckItem } from './segmentContentShape';

const itemSchema = z.object({
  id: z.string(),
  sort_order: z.number().int(),
  segment_code: z.string(),
  question: z.string(),
  tap_options: z.array(z.string()),
  tap_correct: z.array(z.boolean()),
  reason_options: z.array(z.object({ text: z.string(), code: z.string().nullable() })),
  reference_reasoning: z.string(),
});

export type RecheckItem = {
  id: string;
  sortOrder: number;
  segmentCode: string;
  question: string;
  tapOptions: string[];
  tapCorrect: boolean[];
  reasonOptions: { text: string; code: string | null }[];
  referenceReasoning: string;
};

export function parseRecheckItems(raw: unknown): RecheckItem[] {
  const r = z.array(itemSchema).safeParse(raw);
  if (!r.success) return [];
  return r.data
    .map((i) => ({
      id: i.id,
      sortOrder: i.sort_order,
      segmentCode: i.segment_code,
      question: i.question,
      tapOptions: i.tap_options,
      tapCorrect: i.tap_correct,
      reasonOptions: i.reason_options.map((o) => ({ text: o.text, code: o.code })),
      referenceReasoning: i.reference_reasoning,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** The shape YourTurn and WhyFlow take: a re-check item is try 1 and never tap-only. */
export function toCheckItem(i: RecheckItem): SegmentCheckItem {
  return {
    id: i.id,
    tryNumber: 1,
    question: i.question,
    tapOptions: i.tapOptions,
    tapCorrect: i.tapCorrect,
    reasonOptions: i.reasonOptions,
    referenceReasoning: i.referenceReasoning,
    tapOnly: false,
  };
}

export type RecheckDueTopic = { topicCode: string; title: string; dueAt: string };

export function parseRecheckDue(raw: unknown): RecheckDueTopic[] {
  const r = z.array(z.object({ topic_code: z.string(), title: z.string(), due_at: z.string() })).safeParse(raw);
  return r.success ? r.data.map((d) => ({ topicCode: d.topic_code, title: d.title, dueAt: d.due_at })) : [];
}
