/**
 * When the phone's offline queues send (runbook S39 item 1; CLAUDE.md rule 5;
 * D-77). Pure: src/data/offlineQueue.ts runs it.
 *
 * Each queue (onboarding, overview, lessons, checks, exam) is tried in that
 * order, so lesson writes reach the server before an offline exam claim needs
 * them. A run that stops at the first offline or server reply waits 10 s,
 * 30 s, 2 min, 5 min, then every 10 min. Opening the app and the network
 * coming back start again at once. A run that sent everything waits a few
 * minutes before looking again.
 */

export const QUEUE_ORDER = ['onboarding', 'overview', 'lessons', 'checks', 'exam'] as const;
export type QueueName = (typeof QUEUE_ORDER)[number];

const BACKOFF = [10_000, 30_000, 120_000, 300_000] as const;
const BACKOFF_MAX = 600_000;
/** After a run that sent everything (or found nothing). */
export const IDLE_MS = 180_000;
/** How often to ask whether the network is back, while items wait. */
export const PROBE_MS = 15_000;

export type Trigger = 'appOpen' | 'networkBack' | 'newItem' | 'tick';
export type RunOutcome = { outcome: 'sent' | 'empty' } | { outcome: 'blocked'; error: string };

export type RunState = {
  failures: number;
  /** 0: run on the next tick. */
  nextAt: number;
  lastError: string | null;
  lastRunAt: number | null;
  /** When the queue was first seen holding items, for "oldest item" in the dev view. */
  pendingSince: number | null;
};

export const initialRunState = (): RunState => ({ failures: 0, nextAt: 0, lastError: null, lastRunAt: null, pendingSince: null });

export function backoffMs(failures: number): number {
  if (failures <= 0) return 0;
  return BACKOFF[failures - 1] ?? BACKOFF_MAX;
}

export function afterRun(state: RunState, run: RunOutcome, now: number): RunState {
  if (run.outcome === 'blocked') {
    const failures = state.failures + 1;
    return { failures, nextAt: now + backoffMs(failures), lastError: run.error, lastRunAt: now, pendingSince: state.pendingSince ?? now };
  }
  return { failures: 0, nextAt: now + IDLE_MS, lastError: null, lastRunAt: now, pendingSince: null };
}

export function onTrigger(state: RunState, trigger: Trigger): RunState {
  return trigger === 'appOpen' || trigger === 'networkBack' ? { ...state, failures: 0, nextAt: 0 } : state;
}

export function shouldRun(state: RunState, trigger: Trigger, now: number): boolean {
  return trigger !== 'tick' || now >= state.nextAt;
}

/** Items are sent only with the session of the pupil they belong to (shared phones). */
export function ownerMatches(owner: string | null, sessionUser: string | null): boolean {
  return owner !== null && sessionUser !== null && owner === sessionUser;
}

export function shouldProbe(s: { pending: boolean; lastFailed: boolean; lastProbeAt: number | null; now: number }): boolean {
  return s.pending && s.lastFailed && (s.lastProbeAt === null || s.now - s.lastProbeAt >= PROBE_MS);
}

export function oldestAgeMs(since: readonly (number | null)[], now: number): number | null {
  const known = since.filter((t): t is number => t !== null);
  return known.length === 0 ? null : now - Math.min(...known);
}
