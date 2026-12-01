/**
 * A re-check due by the phone's own copy of the mastery row (S39; closes the
 * S38 gap in D-76 (9)). Home uses the server's recheck_due when it can reach
 * it; offline, a topic achieved and not yet re-checked whose date has passed
 * is due. The date is the same one the server keeps (mastery.recheck_due_at),
 * so the finished sitting is recognised by both.
 */
import type { RecheckDue } from './home.ts';
import type { MasteryState } from './prerequisites.ts';

export type MasteryCopy = {
  topicCode: string;
  status: MasteryState;
  recheckResult: 'pass' | 'miss' | null;
  recheckDueAt: string | null;
};

const isDueBy = (at: number, now: number): boolean => Number.isFinite(at) && now >= at;

export function localRecheckDue(mastery: readonly MasteryCopy[], now: number): RecheckDue | null {
  const due = mastery
    .filter((m) => m.status === 'achieved' && m.recheckResult === null && m.recheckDueAt !== null)
    .map((m) => ({ topicCode: m.topicCode, dueAt: m.recheckDueAt as string, at: Date.parse(m.recheckDueAt as string) }))
    .filter((m) => isDueBy(m.at, now))
    .sort((a, b) => a.at - b.at)[0];
  return due ? { topicCode: due.topicCode, dueAt: due.dueAt } : null;
}
