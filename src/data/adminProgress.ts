/**
 * The progress page's reads (runbook S36; D-74). Web dashboard only.
 * The three views run as the signed-in person (security_invoker), so RLS
 * decides the rows: an admin every pupil, a teacher their own class, a pupil
 * nothing (CLAUDE.md rule 8). Every count is worked out in SQL.
 */
import type { MasteryStatus, ProgressRow, SegmentProgress } from '@/domain/adminProgress';

import type { Database } from './database.types';
import { supabase } from './supabase';

type Views = Database['public']['Views'];
export type StallRow = { [K in keyof Views['admin_stall_counts']['Row']]-?: NonNullable<Views['admin_stall_counts']['Row'][K]> } & {
  class_id: string | null;
  class_name: string | null;
};
export type PilotRow = { [K in keyof Views['admin_pilot_measures']['Row']]-?: NonNullable<Views['admin_pilot_measures']['Row'][K]> } & {
  class_id: string | null;
  class_name: string | null;
  paper_a_mean: number | null;
  recheck_mean_sound: number | null;
};

export type TopicChoice = { id: string; code: string; title: string };

export type ProgressData = {
  topics: TopicChoice[];
  /** Segment codes per topic, in order, without the overview. */
  segmentCodes: Record<string, string[]>;
  progress: ProgressRow[];
  stalls: StallRow[];
  pilot: PilotRow[];
};

const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

function toProgress(r: Views['admin_progress']['Row']): ProgressRow {
  return {
    pupil_id: r.pupil_id ?? '',
    class_id: r.class_id,
    class_name: r.class_name,
    topic_id: r.topic_id ?? '',
    topic_code: r.topic_code ?? '',
    display_name: r.display_name ?? '',
    onboarded: r.onboarded === true,
    overview_done: r.overview_done === true,
    segments: (r.segments ?? {}) as Record<string, SegmentProgress>,
    latest_paper: r.latest_paper,
    latest_percent: num(r.latest_percent),
    latest_final: r.latest_final,
    best_paper: r.best_paper,
    best_percent: num(r.best_percent),
    mastery_status: r.mastery_status as MasteryStatus | null,
    recheck_result: r.recheck_result as ProgressRow['recheck_result'],
    recheck_sound: num(r.recheck_sound),
    recheck_answered: num(r.recheck_answered) ?? 0,
    recheck_due_at: r.recheck_due_at,
    last_active: r.last_active,
  };
}

export async function fetchProgress(): Promise<ProgressData> {
  const [topics, segments, progress, stalls, pilot] = await Promise.all([
    supabase.from('topics').select('id, code, title').order('code'),
    supabase.from('segments').select('topic_id, code, sort_order').neq('code', 'OV').order('sort_order'),
    supabase.from('admin_progress').select('*'),
    supabase.from('admin_stall_counts').select('*').order('sort_order'),
    supabase.from('admin_pilot_measures').select('*'),
  ]);
  const error = topics.error ?? segments.error ?? progress.error ?? stalls.error ?? pilot.error;
  if (error) throw new Error(error.message);

  const segmentCodes: Record<string, string[]> = {};
  for (const s of segments.data ?? []) (segmentCodes[s.topic_id] ??= []).push(s.code);

  return {
    topics: topics.data ?? [],
    segmentCodes,
    progress: (progress.data ?? []).map(toProgress),
    stalls: (stalls.data ?? []) as StallRow[],
    pilot: (pilot.data ?? []).map((p) => ({ ...p, paper_a_mean: num(p.paper_a_mean), recheck_mean_sound: num(p.recheck_mean_sound) }) as PilotRow),
  };
}
