/**
 * The admin flags page rules (runbook S35; specs/prd.md section 9 items 1 to 3,
 * FR-22, FR-25, FR-26, FR-30; D-73).
 *
 * Pure TypeScript. The server checks every decision again
 * (admin_decide_flag, admin_review_theory); this keeps the page honest.
 */

export type FlagKind = 'stalled' | 'borderline' | 'safeguarding' | 'exam_unsaved';
export type FlagAction = 'content_fix' | 'human_help' | 'handled' | 'agree' | 'disagree';
/** examUnsaved (S39, D-77): an offline exam paper the server refused; its answers are kept for the admin. */
export type Section = 'safeguarding' | 'examUnsaved' | 'stalled' | 'borderlineCheck' | 'borderlineTheory';

export type FlagRow = {
  id: string;
  kind: FlagKind;
  exam_answer_id: string | null;
  created_at: string;
  cleared_at: string | null;
  decided_at: string | null;
  admin_action: FlagAction | null;
  class_id: string | null;
  segment_code: string | null;
};

export function sectionOf(f: Pick<FlagRow, 'kind' | 'exam_answer_id'>): Section {
  if (f.kind === 'safeguarding') return 'safeguarding';
  if (f.kind === 'exam_unsaved') return 'examUnsaved';
  if (f.kind === 'stalled') return 'stalled';
  return f.exam_answer_id ? 'borderlineTheory' : 'borderlineCheck';
}

const day = (iso: string | null) => (iso ?? '').slice(0, 10);

export function flagStatus(f: FlagRow): { done: boolean; label: string } {
  switch (sectionOf(f)) {
    case 'safeguarding':
      return f.admin_action === 'handled'
        ? { done: true, label: `Handled ${day(f.decided_at)}` }
        : { done: false, label: 'Not handled yet' };
    case 'examUnsaved':
      return f.admin_action === 'handled'
        ? { done: true, label: `Handled ${day(f.decided_at)}` }
        : { done: false, label: 'Waiting for a decision' };
    case 'stalled':
      // FR-26: the flag clears only when the pupil gets the segment.
      if (f.cleared_at) return { done: true, label: `Cleared by pupil ${day(f.cleared_at)}` };
      if (f.admin_action === 'content_fix') return { done: true, label: 'Content fix needed' };
      if (f.admin_action === 'human_help') return { done: true, label: 'Human help suggested' };
      return { done: false, label: 'Waiting for a decision' };
    case 'borderlineCheck':
      if (f.admin_action === 'agree') return { done: true, label: 'Agreed' };
      if (f.admin_action === 'disagree') return { done: true, label: 'Disagreed' };
      return { done: false, label: 'Waiting for review' };
    case 'borderlineTheory':
      return f.cleared_at ? { done: true, label: `Approved ${day(f.cleared_at)}` } : { done: false, label: 'Waiting for approval' };
  }
}

export type FlagFilter = {
  kind: 'all' | Exclude<Section, 'safeguarding'>;
  classId: string | null;
  segmentCode: string | null;
  state: 'all' | 'open' | 'done';
};

const newestFirst = <T extends FlagRow>(rows: T[]) => [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));

/** Safeguarding is always its own section on top; the kind filter never hides it. */
export function arrangeFlags<T extends FlagRow>(flags: readonly T[], filter: FlagFilter): Record<Section, T[]> {
  const kept = flags.filter((f) => {
    if (filter.classId && f.class_id !== filter.classId) return false;
    if (filter.segmentCode && f.segment_code !== filter.segmentCode) return false;
    if (filter.state !== 'all' && flagStatus(f).done !== (filter.state === 'done')) return false;
    return true;
  });
  const of = (s: Section) =>
    s !== 'safeguarding' && filter.kind !== 'all' && filter.kind !== s ? [] : newestFirst(kept.filter((f) => sectionOf(f) === s));
  return {
    safeguarding: of('safeguarding'),
    examUnsaved: of('examUnsaved'),
    stalled: of('stalled'),
    borderlineCheck: of('borderlineCheck'),
    borderlineTheory: of('borderlineTheory'),
  };
}

export function unhandledSafeguarding(flags: readonly FlagRow[]): number {
  return flags.filter((f) => f.kind === 'safeguarding' && f.admin_action !== 'handled').length;
}

const DECISIONS: Record<Section, { action: FlagAction; label: string }[]> = {
  safeguarding: [{ action: 'handled', label: 'Mark as handled' }],
  examUnsaved: [{ action: 'handled', label: 'Mark as handled' }],
  stalled: [
    { action: 'content_fix', label: 'Content fix needed' },
    { action: 'human_help', label: 'Human help suggested' },
  ],
  borderlineCheck: [
    { action: 'agree', label: 'Agree' },
    { action: 'disagree', label: 'Disagree' },
  ],
  // A theory mark is approved or changed per point (theoryTotal), not with a choice.
  borderlineTheory: [],
};

export function decisionsFor(section: Section): { action: FlagAction; label: string }[] {
  return DECISIONS[section];
}

const NOTE_MAX = 2000;

export function validateDecision(section: Section, action: FlagAction, note: string): { ok: true; note: string } | { ok: false; error: string } {
  if (!DECISIONS[section].some((d) => d.action === action)) return { ok: false, error: 'That choice does not apply to this flag.' };
  const trimmed = note.trim();
  if (trimmed === '') return { ok: false, error: 'Write a short note on what was done.' };
  if (trimmed.length > NOTE_MAX) return { ok: false, error: `A note can be at most ${NOTE_MAX} characters.` };
  return { ok: true, note: trimmed };
}

/** Each scheme point is 0 or its full marks (S30); the total is capped at the question's marks. */
export function theoryTotal(
  scheme: readonly { marks: number }[],
  awarded: readonly number[],
  itemMax: number,
): { ok: true; total: number } | { ok: false; error: string } {
  if (awarded.length !== scheme.length) return { ok: false, error: 'Give a mark for every scheme point.' };
  if (awarded.some((a, i) => a !== 0 && a !== scheme[i]?.marks)) return { ok: false, error: 'Each point is 0 or its full marks.' };
  return { ok: true, total: Math.min(itemMax, awarded.reduce((n, a) => n + a, 0)) };
}

/** The pilot success measure counts borderline checks the admin disagreed with. */
export function disagreementCount(flags: readonly FlagRow[]): number {
  return flags.filter((f) => sectionOf(f) === 'borderlineCheck' && f.admin_action === 'disagree').length;
}
