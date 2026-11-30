/**
 * The admin's AI usage page (S37, D-75). Reads rows from the ai_usage_daily
 * view (runbook S26 item 4), which holds counts only, never pupil text.
 * CLAUDE.md rule 13: the admin sets the global daily cap here.
 *
 * Pure TypeScript. No React imports.
 */

/** Days shown, today included. */
export const USAGE_DAYS = 14;

/** Highest global daily cap the page accepts (the migration enforces it too). */
export const GLOBAL_CAP_MAX = 20000;

/** A row of ai_usage_daily as the database returns it. */
export type UsageRow = {
  day: string | null;
  job: string | null;
  calls: number | null;
  failures: number | null;
  avg_latency_ms: number | null;
  pupils_at_cap: number | null;
};

export type UsageLine = {
  day: string;
  job: string;
  jobLabel: string;
  calls: number;
  failedLine: string;
  latency: string;
  pupilsAtCap: number;
};

const JOB_ORDER = ['overview', 'check', 'mark_theory', 'read_handwriting', 'cap_reached'];

const JOB_LABEL: Record<string, string> = {
  overview: 'Overview listening',
  check: 'Answer check',
  mark_theory: 'Theory marking',
  read_handwriting: 'Handwriting',
  cap_reached: 'Refused at a cap',
};

/** The cap's day is the UTC day, which is the Accra day (runbook S26). */
export function utcDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function firstDay(now: Date, days: number): string {
  const start = new Date(now.getTime());
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return utcDay(start);
}

function jobRank(job: string): number {
  const i = JOB_ORDER.indexOf(job);
  return i === -1 ? JOB_ORDER.length : i;
}

export function latencyLabel(ms: number | null): string {
  return ms === null ? 'None' : `${(ms / 1000).toFixed(1)} s`;
}

/** The table's lines: the last USAGE_DAYS days, newest first, jobs in a fixed order. */
export function usageLines(rows: readonly UsageRow[], now: Date, days = USAGE_DAYS): UsageLine[] {
  const from = firstDay(now, days);
  return rows
    .filter((r): r is UsageRow & { day: string; job: string } => r.day !== null && r.job !== null && r.day >= from)
    .sort((a, b) => b.day.localeCompare(a.day) || jobRank(a.job) - jobRank(b.job) || a.job.localeCompare(b.job))
    .map((r) => {
      const calls = r.calls ?? 0;
      return {
        day: r.day,
        job: r.job,
        jobLabel: JOB_LABEL[r.job] ?? r.job,
        calls,
        failedLine: r.job === 'cap_reached' ? 'Not calls' : `${r.failures ?? 0} of ${calls}`,
        latency: latencyLabel(r.avg_latency_ms),
        pupilsAtCap: r.pupils_at_cap ?? 0,
      };
    });
}

/** Today's calls as the server cap counts them: every job except the refusals. */
export function callsToday(rows: readonly UsageRow[], now: Date): number {
  const today = utcDay(now);
  return rows.filter((r) => r.day === today && r.job !== 'cap_reached').reduce((n, r) => n + (r.calls ?? 0), 0);
}

export function todayLine(calls: number, cap: number): string {
  return `${calls} of ${cap} ${cap === 1 ? 'call' : 'calls'} today`;
}

export type CapInput = { ok: true; value: number } | { ok: false; reason: string };

/** The global daily cap field: a whole number from 1 to GLOBAL_CAP_MAX. */
export function parseGlobalCap(text: string): CapInput {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return { ok: false, reason: 'Type a whole number, like 2000.' };
  const value = Number(t);
  if (value < 1 || value > GLOBAL_CAP_MAX) return { ok: false, reason: `Choose a number from 1 to ${GLOBAL_CAP_MAX}.` };
  return { ok: true, value };
}
