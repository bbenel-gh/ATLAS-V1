/**
 * Typed answers checked later, for the record and for safeguarding (runbook
 * S27 item 2; CLAUDE.md rules 5 and 14; D-56, D-65).
 *
 * When a check ends in a fallback (no network, a timeout, a cap) and the pupil
 * typed the answer or the reason, the words are queued on the phone with the
 * attempt id they were typed under. When the network returns they go to
 * ai-check with record_only: the call is logged and a safeguarding result
 * still raises the flag and the alert, but nothing the pupil saw changes.
 */
import { isTypedMode, type PhoneMode } from './check.ts';

export const CHECK_QUEUE_MAX_SENDS = 3;
export const CHECK_QUEUE_MAX_AGE_DAYS = 7;

export type CheckSendOutcome = 'ok' | 'rejected' | 'offline' | 'server' | 'fallback' | 'capped';
export type CheckQueueItemState = { sends: number; createdAt: string; notBefore: string | null };
export type CheckQueueStep = { action: 'done' } | { action: 'keep'; sends: number; notBefore: string | null };

/** Two taps hold no words to check. */
export function shouldQueueCheck(answerMode: PhoneMode, reasonMode: PhoneMode): boolean {
  return isTypedMode(answerMode) || isTypedMode(reasonMode);
}

const nextUtcDay = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();

export function checkQueueNext(item: CheckQueueItemState, outcome: CheckSendOutcome, now: Date): CheckQueueStep {
  if (outcome === 'ok' || outcome === 'rejected') return { action: 'done' };
  const created = new Date(item.createdAt).getTime();
  // An unreadable time counts as old, so a broken item can never stick.
  if (!(now.getTime() - created < CHECK_QUEUE_MAX_AGE_DAYS * 86_400_000)) return { action: 'done' };
  switch (outcome) {
    case 'offline':
    case 'server':
      return { action: 'keep', sends: item.sends, notBefore: item.notBefore };
    case 'capped':
      return { action: 'keep', sends: item.sends, notBefore: nextUtcDay(now) };
    case 'fallback': {
      const sends = item.sends + 1;
      return sends >= CHECK_QUEUE_MAX_SENDS ? { action: 'done' } : { action: 'keep', sends, notBefore: null };
    }
  }
}

export function isDue(item: { notBefore: string | null }, now: Date): boolean {
  return item.notBefore === null || new Date(item.notBefore).getTime() <= now.getTime();
}

/** What a record-only send came to. Anything unexpected is tried again later. */
export function interpretRecordReply(r: { kind: 'offline' } | { kind: 'reply'; status: number; body: unknown }): CheckSendOutcome {
  if (r.kind === 'offline') return 'offline';
  if (r.status === 400 || r.status === 401 || r.status === 403) return 'rejected';
  if (r.status !== 200) return 'server';
  const b = (typeof r.body === 'object' && r.body !== null ? r.body : {}) as { ok?: unknown; recorded?: unknown; fallback?: unknown; reason?: unknown };
  if (b.ok === true && b.recorded === true) return 'ok';
  if (b.fallback === true) return b.reason === 'daily_cap' || b.reason === 'global_cap' ? 'capped' : 'fallback';
  return 'server';
}
