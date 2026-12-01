/**
 * The offline queue scheduler rules (runbook S39 item 1). Written before
 * src/domain/queueRules.ts.
 */
import {
  afterRun,
  backoffMs,
  IDLE_MS,
  initialRunState,
  onTrigger,
  oldestAgeMs,
  ownerMatches,
  PROBE_MS,
  QUEUE_ORDER,
  shouldProbe,
  shouldRun,
} from './queueRules';

const NOW = 1_000_000;

describe('backoffMs', () => {
  it('waits 10 s, 30 s, 2 min, 5 min, then every 10 min', () => {
    expect([1, 2, 3, 4, 5, 6, 40].map(backoffMs)).toEqual([10_000, 30_000, 120_000, 300_000, 600_000, 600_000, 600_000]);
  });

  it('no failure, no wait', () => {
    expect(backoffMs(0)).toBe(0);
    expect(backoffMs(-1)).toBe(0);
  });
});

describe('afterRun', () => {
  it('a blocked run counts a failure and waits by the backoff', () => {
    const one = afterRun(initialRunState(), { outcome: 'blocked', error: 'offline' }, NOW);
    expect(one).toEqual({ failures: 1, nextAt: NOW + 10_000, lastError: 'offline', lastRunAt: NOW, pendingSince: NOW });
    const two = afterRun(one, { outcome: 'blocked', error: 'server' }, NOW + 10_000);
    expect(two.failures).toBe(2);
    expect(two.nextAt).toBe(NOW + 10_000 + 30_000);
    expect(two.pendingSince).toBe(NOW);
  });

  it('a run that sent everything clears the failures and waits a few minutes', () => {
    const blocked = afterRun(initialRunState(), { outcome: 'blocked', error: 'offline' }, NOW);
    const sent = afterRun(blocked, { outcome: 'sent' }, NOW + 5_000);
    expect(sent).toEqual({ failures: 0, nextAt: NOW + 5_000 + IDLE_MS, lastError: null, lastRunAt: NOW + 5_000, pendingSince: null });
  });

  it('an empty queue is not pending', () => {
    expect(afterRun(initialRunState(), { outcome: 'empty' }, NOW).pendingSince).toBeNull();
  });

  it('IDLE_MS is a few minutes', () => {
    expect(IDLE_MS).toBeGreaterThanOrEqual(60_000);
    expect(IDLE_MS).toBeLessThanOrEqual(5 * 60_000);
  });
});

describe('shouldRun and onTrigger', () => {
  const waiting = afterRun(afterRun(initialRunState(), { outcome: 'blocked', error: 'offline' }, NOW), { outcome: 'blocked', error: 'offline' }, NOW);

  it('a tick runs only when the wait is over', () => {
    expect(shouldRun(waiting, 'tick', NOW + 29_999)).toBe(false);
    expect(shouldRun(waiting, 'tick', NOW + 30_000)).toBe(true);
  });

  it('app open, network back and a new item run at once', () => {
    for (const t of ['appOpen', 'networkBack', 'newItem'] as const) expect(shouldRun(waiting, t, NOW)).toBe(true);
  });

  it('app open and network back start the backoff again; a new item does not', () => {
    expect(onTrigger(waiting, 'networkBack')).toMatchObject({ failures: 0, nextAt: 0 });
    expect(onTrigger(waiting, 'appOpen')).toMatchObject({ failures: 0, nextAt: 0 });
    expect(onTrigger(waiting, 'newItem')).toEqual(waiting);
    expect(onTrigger(waiting, 'tick')).toEqual(waiting);
  });

  it('a fresh queue runs on the first tick', () => {
    expect(shouldRun(initialRunState(), 'tick', NOW)).toBe(true);
  });
});

describe('ownerMatches', () => {
  it('sends only with the session of the pupil whose items they are', () => {
    expect(ownerMatches('u1', 'u1')).toBe(true);
    expect(ownerMatches('u1', 'u2')).toBe(false);
    expect(ownerMatches('u1', null)).toBe(false);
    expect(ownerMatches(null, null)).toBe(false);
  });
});

describe('shouldProbe', () => {
  it('asks whether the network is back every 15 s, only while items wait and the last try failed', () => {
    expect(PROBE_MS).toBe(15_000);
    expect(shouldProbe({ pending: true, lastFailed: true, lastProbeAt: null, now: NOW })).toBe(true);
    expect(shouldProbe({ pending: true, lastFailed: true, lastProbeAt: NOW - 14_999, now: NOW })).toBe(false);
    expect(shouldProbe({ pending: true, lastFailed: true, lastProbeAt: NOW - 15_000, now: NOW })).toBe(true);
    expect(shouldProbe({ pending: false, lastFailed: true, lastProbeAt: null, now: NOW })).toBe(false);
    expect(shouldProbe({ pending: true, lastFailed: false, lastProbeAt: null, now: NOW })).toBe(false);
  });
});

describe('oldestAgeMs', () => {
  it('how long the oldest waiting item has waited', () => {
    expect(oldestAgeMs([NOW - 5_000, null, NOW - 60_000], NOW)).toBe(60_000);
    expect(oldestAgeMs([null, null], NOW)).toBeNull();
    expect(oldestAgeMs([], NOW)).toBeNull();
  });
});

describe('QUEUE_ORDER', () => {
  it('sends lesson writes before the exam, so an offline exam claim finds the parts done', () => {
    expect(QUEUE_ORDER).toEqual(['onboarding', 'overview', 'lessons', 'checks', 'exam']);
  });
});
