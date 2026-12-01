/**
 * The progress page rules (runbook S36; specs/prd.md section 9 items 4 and 5,
 * section 12; D-74).
 *
 * Pure TypeScript. Every count comes from the SQL views (admin_progress,
 * admin_stall_counts, admin_pilot_measures) under RLS; this only turns their
 * rows into words. Text labels, never colour alone, and no red (runbook S36
 * item 2).
 */

export type SegmentState = 'not_started' | 'in_progress' | 'complete' | 'moved_on';
export type SegmentProgress = { status: SegmentState; tries: number; round: number };
export type MasteryStatus = 'achieved' | 'confirmed' | 'revision';

/** One row of the admin_progress view: no answers, reasons or other pupil text. */
export type ProgressRow = {
  pupil_id: string;
  class_id: string | null;
  class_name: string | null;
  topic_id: string;
  topic_code: string;
  display_name: string;
  onboarded: boolean;
  overview_done: boolean;
  segments: Record<string, SegmentProgress>;
  latest_paper: string | null;
  latest_percent: number | null;
  latest_final: boolean | null;
  best_paper: string | null;
  best_percent: number | null;
  mastery_status: MasteryStatus | null;
  recheck_result: 'pass' | 'miss' | null;
  recheck_sound: number | null;
  recheck_answered: number;
  recheck_due_at: string | null;
  last_active: string | null;
};

/** Re-check items per sitting (src/domain/mastery.ts RECHECK_ITEM_COUNT). */
const RECHECK_ITEMS = 3;

const triesUsed = (n: number) => (n === 0 ? 'no tries used yet' : `${n} of 3 tries used`);

/** tries is the failed tries in the current round (it starts again at 0 each round). */
export function segmentCell(s: SegmentProgress | undefined): string {
  if (!s || s.status === 'not_started') return 'Not started';
  const round = s.round > 1 ? `, round ${s.round}` : '';
  switch (s.status) {
    case 'complete':
      return `Complete on try ${s.tries + 1}${round}`;
    case 'moved_on':
      if (s.round === 1) return 'Moved on after 3 tries';
      return `Moved on after 3 tries${round} ${s.tries === 0 ? 'started' : `has ${triesUsed(s.tries)}`}`;
    case 'in_progress':
      return `In progress, ${triesUsed(s.tries)}${round}`;
  }
}

export function examCell(paper: string | null, percent: number | null, final: boolean | null): string {
  if (!paper) return 'No exam yet';
  if (percent === null) return `Paper ${paper}, being marked`;
  return `Paper ${paper}, ${Math.round(percent)}%${final ? '' : ', provisional'}`;
}

export function masteryLabel(status: MasteryStatus | null): string {
  switch (status) {
    case 'achieved':
      return 'Achieved, re-check to come';
    case 'confirmed':
      return 'Confirmed';
    case 'revision':
      return 'Back to revision';
    default:
      return 'Not yet';
  }
}

export function recheckLabel(r: Pick<ProgressRow, 'recheck_result' | 'recheck_sound' | 'recheck_answered' | 'recheck_due_at'>): string {
  const sound = r.recheck_sound ?? 0;
  if (r.recheck_result === 'pass') return `Passed, ${sound} of ${RECHECK_ITEMS}`;
  if (r.recheck_result === 'miss') return `Missed, ${sound} of ${RECHECK_ITEMS}`;
  if (r.recheck_answered > 0) return `Started, ${r.recheck_answered} of ${RECHECK_ITEMS} answered`;
  if (r.recheck_due_at) return `Due ${r.recheck_due_at.slice(0, 10)}`;
  return 'Not yet';
}

export const yesNo = (done: boolean) => (done ? 'Done' : 'Not yet');

export function lastActiveLabel(iso: string | null): string {
  return iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : 'Not yet';
}

/** "3 of 5 (60%)" for the stall counts and pilot measures. */
export function share(n: number, d: number): string {
  if (d === 0) return 'No data yet';
  return `${n} of ${d} (${Math.round((n / d) * 100)}%)`;
}

export function meanPercent(mean: number | null, pupils: number): string {
  if (mean === null || pupils === 0) return 'No data yet';
  return `${Math.round(mean)}% average, ${pupils} pupil${pupils === 1 ? '' : 's'}`;
}

export function sortedByName<T extends { display_name: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.display_name.localeCompare(b.display_name, 'en', { sensitivity: 'base' }));
}

/**
 * One CSV cell (RFC 4180). A cell that starts like a formula gets a leading
 * apostrophe, so a spreadsheet shows it as text instead of running it.
 */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * The columns around the segment columns. Display names and labels only: no
 * answers, reasons, codes or ids (runbook S36 item 5).
 */
export const CSV_COLUMNS = ['Pupil', 'Class', 'Onboarding', 'Overview', 'Exam latest', 'Exam best', 'Mastery', 'Re-check', 'Last active'] as const;

export function progressCsv(rows: readonly ProgressRow[], segmentCodes: readonly string[]): string {
  const [pupil, klass, onboarding, overview, ...after] = CSV_COLUMNS;
  const header = [pupil, klass, onboarding, overview, ...segmentCodes, ...after];
  const lines = sortedByName(rows).map((r) => [
    r.display_name,
    r.class_name ?? 'No class',
    yesNo(r.onboarded),
    yesNo(r.overview_done),
    ...segmentCodes.map((c) => segmentCell(r.segments[c])),
    examCell(r.latest_paper, r.latest_percent, r.latest_final),
    examCell(r.best_paper, r.best_percent, true),
    masteryLabel(r.mastery_status),
    recheckLabel(r),
    lastActiveLabel(r.last_active),
  ]);
  return [header, ...lines].map((cells) => cells.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
