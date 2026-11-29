import { z } from 'zod';

/**
 * The lesson content query and its parser (runbook S21), with no phone
 * imports, so scripts can run the same query from Node.
 *
 * The accepted answers are never read (D-55): the server judges answers
 * (D-29), and the phone only shows the question and its options. It reads
 * one flag per tap option instead (computed field public.tap_correct, D-56),
 * so it can judge a tap itself when the AI check is not available (rule 5).
 * S23 adds the reference reasoning (one sentence under "Well reasoned.") and
 * the worked-example photo.
 */
export const LESSON_CONTENT_SELECT =
  'code, title, subject, class_level, content_version, segments (code, title, sort_order, ' +
  'video_versions (label, misconception_tags, interest_tags), ' +
  'check_items (id, try_number, question, tap_options, tap_correct, reason_options, reference_reasoning, tap_only), ' +
  'worked_examples (body, image_url))';

const reasonOption = z.object({ text: z.string(), code: z.string().nullable().optional() });
const workedRow = z.object({ body: z.string(), image_url: z.string().nullable().optional() });

const rowSchema = z.object({
  code: z.string(),
  title: z.string(),
  subject: z.string(),
  class_level: z.string(),
  content_version: z.string().nullable(),
  segments: z.array(
    z.object({
      code: z.string(),
      title: z.string(),
      sort_order: z.number(),
      video_versions: z.array(
        z.object({ label: z.string(), misconception_tags: z.array(z.string()), interest_tags: z.array(z.string()) }),
      ),
      check_items: z.array(
        z.object({
          id: z.string(),
          try_number: z.number().int(),
          question: z.string(),
          tap_options: z.array(z.string()),
          tap_correct: z.array(z.boolean()),
          reason_options: z.array(reasonOption),
          reference_reasoning: z.string().nullable().optional(),
          // S27: missing in a copy kept on the phone before S27.
          tap_only: z.boolean().optional(),
        }),
      ),
      // One-to-one (segment_id is unique), so PostgREST gives an object; an array is accepted too.
      worked_examples: z.union([workedRow, z.array(workedRow), z.null()]),
    }),
  ),
});

export type SegmentCheckItem = {
  id: string;
  tryNumber: number;
  question: string;
  tapOptions: string[];
  /** One flag per tap option: is it a correct answer (D-56). */
  tapCorrect: boolean[];
  reasonOptions: { text: string; code: string | null }[];
  /** The sound reasoning for this question, shown after "Well reasoned." ('' when none). */
  referenceReasoning: string;
  /** S27 (D-65): answered by taps only, with no AI call. */
  tapOnly: boolean;
};

/** The worked-example card (FR-20): text under 120 words, and a photo when there is one. */
export type WorkedExample = { text: string; photoUrl: string | null };

export type SegmentContent = {
  code: string;
  title: string;
  versions: { label: string; misconceptionTags: string[]; interestTags: string[] }[];
  checkItems: SegmentCheckItem[];
  workedExample: WorkedExample | null;
};

export type TopicContent = {
  topicCode: string;
  title: string;
  subject: string;
  classLevel: string;
  contentVersion: string | null;
  /** Every segment code in lesson order, the overview included. */
  segmentCodes: string[];
  segments: Record<string, SegmentContent>;
};

/** Only a real http(s) address is a photo; anything else shows the text alone. */
function photoUrl(url: string | null | undefined): string | null {
  const u = (url ?? '').trim();
  return /^https?:\/\/\S+$/i.test(u) ? u : null;
}

/** Pure: the database row as TopicContent. Throws when the row does not have the expected shape. */
export function toTopicContent(row: unknown): TopicContent {
  const r = rowSchema.parse(row);
  const ordered = [...r.segments].sort((a, b) => a.sort_order - b.sort_order);
  const segments: Record<string, SegmentContent> = {};
  for (const s of ordered) {
    const worked = Array.isArray(s.worked_examples) ? s.worked_examples[0] : s.worked_examples;
    segments[s.code] = {
      code: s.code,
      title: s.title,
      versions: [...s.video_versions]
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((v) => ({ label: v.label, misconceptionTags: v.misconception_tags, interestTags: v.interest_tags })),
      checkItems: [...s.check_items]
        .sort((a, b) => a.try_number - b.try_number)
        .map((i) => ({
          id: i.id,
          tryNumber: i.try_number,
          question: i.question,
          tapOptions: i.tap_options,
          tapCorrect: i.tap_correct,
          reasonOptions: i.reason_options.map((o) => ({ text: o.text, code: o.code ?? null })),
          referenceReasoning: i.reference_reasoning ?? '',
          tapOnly: i.tap_only === true,
        })),
      workedExample: worked ? { text: worked.body, photoUrl: photoUrl(worked.image_url) } : null,
    };
  }
  return {
    topicCode: r.code,
    title: r.title,
    subject: r.subject,
    classLevel: r.class_level,
    contentVersion: r.content_version,
    segmentCodes: ordered.map((s) => s.code),
    segments,
  };
}
