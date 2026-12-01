import type { HomeInput, HomeMastery, HomeTopic, SegmentState } from '@/domain/home';

/**
 * Turns the rows Home reads into the input src/domain/home.ts expects
 * (runbook S15). Pure, no network, so it is tested in Jest.
 */

export type TopicRow = {
  code: string;
  title: string;
  subject: string;
  class_level: string;
  prerequisites: string[] | null;
  segments: { id: string; code: string; title: string; sort_order: number }[] | null;
};
export type ClassTopicRow = { set_at: string; topics: { code: string } | null };
export type SegmentStatusRow = { segment_id: string; status: SegmentState };
export type MasteryRow = {
  status: HomeMastery['status'];
  recheck_result: 'pass' | 'miss' | null;
  /** S39: so a re-check that falls due offline still shows (src/domain/recheckDue.ts). */
  recheck_due_at?: string | null;
  missed_segment_ids: string[] | null;
  topics: { code: string } | null;
};
/** S33: a row of recheck_due(). */
export type RecheckDueRow = { topic_code: string; title: string; due_at: string };
/** S31: a row of exam_revision_segments(). */
export type ExamWeakRow = { topic_code: string; segment_code: string };

export function toHomeInput(rows: {
  name: string;
  topics: TopicRow[];
  classTopics: ClassTopicRow[];
  segmentStatus: SegmentStatusRow[];
  mastery: MasteryRow[];
  examWeak?: ExamWeakRow[];
  recheckDue?: RecheckDueRow[];
}): HomeInput {
  const topics: HomeTopic[] = [...rows.topics]
    .sort((a, b) => a.subject.localeCompare(b.subject) || a.class_level.localeCompare(b.class_level) || a.title.localeCompare(b.title))
    .map((t) => ({
      code: t.code,
      title: t.title,
      subject: t.subject,
      classLevel: t.class_level,
      prerequisites: t.prerequisites ?? [],
      segments: (t.segments ?? []).map((s) => ({ id: s.id, code: s.code, title: s.title, sortOrder: s.sort_order })),
    }));
  const classTopicCodes = [...rows.classTopics]
    .sort((a, b) => a.set_at.localeCompare(b.set_at))
    .flatMap((r) => (r.topics ? [r.topics.code] : []));
  const segmentStatus: Record<string, SegmentState> = {};
  for (const r of rows.segmentStatus) segmentStatus[r.segment_id] = r.status;
  const mastery: HomeMastery[] = rows.mastery.flatMap((m) =>
    m.topics
      ? [{ topicCode: m.topics.code, status: m.status, recheckResult: m.recheck_result, missedSegmentIds: m.missed_segment_ids ?? [], ...(m.recheck_due_at !== undefined ? { recheckDueAt: m.recheck_due_at } : {}) }]
      : [],
  );
  // S33 (D-71): the first due re-check, by the server's clock (recheck_due).
  const due = rows.recheckDue?.[0];
  const recheckDue = due ? { topicCode: due.topic_code, dueAt: due.due_at } : null;
  const examWeak = (rows.examWeak ?? []).map((w) => ({ topicCode: w.topic_code, segmentCode: w.segment_code }));
  return { name: rows.name, topics, classTopicCodes, segmentStatus, mastery, recheckDue, examWeak };
}
