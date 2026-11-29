/**
 * Typed answers checked later, for the record and for safeguarding (runbook S27
 * item 2; CLAUDE.md rules 5 and 14; D-56, D-65). Written before src/domain/checkQueue.ts.
 */
import { CHECK_QUEUE_MAX_AGE_DAYS, CHECK_QUEUE_MAX_SENDS, checkQueueNext, interpretRecordReply, isDue, shouldQueueCheck } from './checkQueue';

const NOW = new Date('2026-12-09T10:00:00Z');
const item = (over: Partial<{ sends: number; createdAt: string; notBefore: string | null }> = {}) => ({
  sends: 0,
  createdAt: '2026-12-09T09:00:00Z',
  notBefore: null,
  ...over,
});

describe('shouldQueueCheck', () => {
  it('queues when the answer or the reason was typed', () => {
    expect(shouldQueueCheck('typing', 'typing')).toBe(true);
    expect(shouldQueueCheck('typing', 'tap')).toBe(true);
    expect(shouldQueueCheck('tap', 'typing')).toBe(true);
  });

  it('never queues two taps: there are no words to check', () => {
    expect(shouldQueueCheck('tap', 'tap')).toBe(false);
  });
});

describe('checkQueueNext', () => {
  it('limits: 3 sends that end in a fallback, 7 days on the phone', () => {
    expect(CHECK_QUEUE_MAX_SENDS).toBe(3);
    expect(CHECK_QUEUE_MAX_AGE_DAYS).toBe(7);
  });

  it('done when recorded, or when the server refuses it', () => {
    expect(checkQueueNext(item(), 'ok', NOW)).toEqual({ action: 'done' });
    expect(checkQueueNext(item(), 'rejected', NOW)).toEqual({ action: 'done' });
  });

  it('offline or server trouble: kept, no send counted', () => {
    expect(checkQueueNext(item({ sends: 2 }), 'offline', NOW)).toEqual({ action: 'keep', sends: 2, notBefore: null });
    expect(checkQueueNext(item({ sends: 1 }), 'server', NOW)).toEqual({ action: 'keep', sends: 1, notBefore: null });
  });

  it('a fallback counts a send; the third one ends it', () => {
    expect(checkQueueNext(item({ sends: 0 }), 'fallback', NOW)).toEqual({ action: 'keep', sends: 1, notBefore: null });
    expect(checkQueueNext(item({ sends: 1 }), 'fallback', NOW)).toEqual({ action: 'keep', sends: 2, notBefore: null });
    expect(checkQueueNext(item({ sends: 2 }), 'fallback', NOW)).toEqual({ action: 'done' });
  });

  it('a daily cap waits for the next UTC day, no send counted', () => {
    expect(checkQueueNext(item({ sends: 1 }), 'capped', NOW)).toEqual({ action: 'keep', sends: 1, notBefore: '2026-12-10T00:00:00.000Z' });
  });

  it('older than 7 days: done, whatever the outcome', () => {
    const old = item({ createdAt: '2026-12-01T09:00:00Z' });
    for (const outcome of ['offline', 'server', 'fallback', 'capped'] as const) {
      expect(checkQueueNext(old, outcome, NOW)).toEqual({ action: 'done' });
    }
  });

  it('an unreadable created time is treated as old, so it can never stick', () => {
    expect(checkQueueNext(item({ createdAt: 'garbage' }), 'offline', NOW)).toEqual({ action: 'done' });
  });
});

describe('isDue', () => {
  it('due with no wait, or once the wait has passed', () => {
    expect(isDue(item(), NOW)).toBe(true);
    expect(isDue(item({ notBefore: '2026-12-09T09:59:59Z' }), NOW)).toBe(true);
    expect(isDue(item({ notBefore: '2026-12-09T10:00:00Z' }), NOW)).toBe(true);
  });

  it('not due while the wait runs', () => {
    expect(isDue(item({ notBefore: '2026-12-10T00:00:00Z' }), NOW)).toBe(false);
  });
});

describe('interpretRecordReply', () => {
  it('recorded', () => {
    expect(interpretRecordReply({ kind: 'reply', status: 200, body: { ok: true, recorded: true } })).toBe('ok');
  });

  it('a cap waits; any other fallback counts a send', () => {
    expect(interpretRecordReply({ kind: 'reply', status: 200, body: { fallback: true, reason: 'daily_cap' } })).toBe('capped');
    expect(interpretRecordReply({ kind: 'reply', status: 200, body: { fallback: true, reason: 'global_cap' } })).toBe('capped');
    expect(interpretRecordReply({ kind: 'reply', status: 200, body: { fallback: true, reason: 'timeout' } })).toBe('fallback');
  });

  it('refused: bad input, no session, not this pupil', () => {
    for (const status of [400, 401, 403]) {
      expect(interpretRecordReply({ kind: 'reply', status, body: { error: 'forbidden' } })).toBe('rejected');
    }
  });

  it('server trouble, a strange reply or no network: try again later', () => {
    expect(interpretRecordReply({ kind: 'reply', status: 500, body: { error: 'server' } })).toBe('server');
    expect(interpretRecordReply({ kind: 'reply', status: 200, body: { something: 'else' } })).toBe('server');
    expect(interpretRecordReply({ kind: 'reply', status: 200, body: null })).toBe('server');
    expect(interpretRecordReply({ kind: 'offline' })).toBe('offline');
  });
});
