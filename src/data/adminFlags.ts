/**
 * The flags page's server calls (runbook S35; D-73). Web dashboard only.
 * admin_flag_list, admin_decide_flag and admin_review_theory refuse anyone
 * but an admin (CLAUDE.md rule 8); the audit is written by the database.
 */
import type { FlagAction, FlagRow } from '@/domain/adminFlags';

import { supabase } from './supabase';

export type PupilText = { answer?: string; reason?: string; summary?: string; confusing?: string; theory?: string } | null;

export type TheoryPoint = { id: string; index: number; awarded: number; evidence: string };
export type SchemePoint = { id: string; text: string; marks: number };

export type AdminFlag = FlagRow & {
  admin_note: string | null;
  note: string | null;
  decided_by: string | null;
  class_name: string | null;
  pupil_name: string;
  job: string;
  pupil_text: PupilText;
  stalled: { tries: number | null; round: number | null; versions_seen: string[]; last_reasons: (string | null)[] } | null;
  /** S39 (D-77): an offline exam paper the server refused, with every answer. */
  unsaved?: {
    paper: string | null;
    started_at: string;
    handed_in_at: string | null;
    answers: { question: string | null; kind: 'objective' | 'theory' | null; answer: string | null }[];
  } | null;
  check: {
    question: string | null;
    answer: string | null;
    reason: string | null;
    tap_answer: string | null;
    tap_reason: string | null;
    ai: { answerCorrect?: string; reasoningSound?: string; misconceptionCodes?: string[]; readBack?: string } | null;
    answer_verdict: string | null;
    reasoning_verdict: string | null;
    read_back: string | null;
    try_number: number | null;
  } | null;
  theory: {
    paper: string;
    question: string;
    max: number;
    scheme: SchemePoint[] | null;
    answer: string | null;
    ai: { points?: TheoryPoint[]; reasons?: string[]; credited?: string[]; missing?: string[] } | null;
    marks: number | null;
    approved_points: number[] | null;
    approved_at: string | null;
  } | null;
};

export async function fetchFlags(): Promise<AdminFlag[]> {
  const { data, error } = await supabase.rpc('admin_flag_list');
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as AdminFlag[];
}

export async function decideFlag(input: { flagId: string; action: FlagAction; note: string }): Promise<void> {
  const { error } = await supabase.rpc('admin_decide_flag', { p_flag_id: input.flagId, p_action: input.action, p_note: input.note });
  if (error) throw new Error(error.message);
}

/** Saves marks per scheme point; the server recomputes the sitting total and mastery (S30, S32). */
export async function reviewTheory(input: { answerId: string; points: number[] }): Promise<void> {
  const { error } = await supabase.rpc('admin_review_theory', { p_answer_id: input.answerId, p_points: input.points });
  if (error) throw new Error(error.message);
}
