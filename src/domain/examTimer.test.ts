/**
 * Exam timer (runbook S28 item 1; specs/prd.md FR-29; CLAUDE.md rule 10; D-66).
 * Written before src/domain/examTimer.ts.
 *
 * The clock is the server's: the start time is saved by the server when
 * "Start exam" is tapped, and the phone adds an offset it measured against
 * the server, so closing the app or a wrong phone clock never changes the time.
 */
import { anchorClock, clockOffset, phoneToServer, remaining, serverNowFrom, shouldAutoSubmit } from './examTimer';

const START = '2026-12-10T09:00:00.000Z';
const at = (seconds: number) => new Date(Date.parse(START) + seconds * 1000).toISOString();
const HOUR = 3_600_000;

describe('remaining', () => {
  it('normal countdown: 20 minutes, then 1 second in, then 10 minutes in', () => {
    expect(remaining(START, 1200, START)).toBe(1200);
    expect(remaining(START, 1200, at(1))).toBe(1199);
    expect(remaining(START, 1200, at(600))).toBe(600);
  });

  it('counts down in whole seconds, rounding the part second up so 0 means the time is really over', () => {
    expect(remaining(START, 1200, at(0.4))).toBe(1200);
    expect(remaining(START, 1200, at(1199.5))).toBe(1);
    expect(remaining(START, 1200, at(1200))).toBe(0);
  });

  it('app closed for 5 minutes, then reopened: the 5 minutes are gone, nothing resets', () => {
    expect(remaining(START, 1200, at(120))).toBe(1080);
    expect(remaining(START, 1200, at(120 + 300))).toBe(780);
  });

  it('reopened after the time is over: 0, never below', () => {
    expect(remaining(START, 1200, at(1200 + 3600))).toBe(0);
  });

  it('a server time before the start (clock noise) gives the full duration, never more', () => {
    expect(remaining(START, 1200, at(-5))).toBe(1200);
  });

  it('a duration of 0 or less, or not a whole number, is refused', () => {
    expect(() => remaining(START, 0, START)).toThrow();
    expect(() => remaining(START, -60, START)).toThrow();
    expect(() => remaining(START, 12.5, START)).toThrow();
  });

  it('an unreadable start or now time is refused', () => {
    expect(() => remaining('not a time', 1200, START)).toThrow();
    expect(() => remaining(START, 1200, 'not a time')).toThrow();
  });
});

describe('a wrong phone clock does not change the time', () => {
  // The phone asks the server for its time: sent at phone time s, the server answers T,
  // the reply arrives at phone time r. The offset is T minus the middle of s and r.
  it('measures the offset from one round trip', () => {
    expect(clockOffset({ phoneSentAt: 1_000, serverAt: 6_100, phoneReceivedAt: 1_200 })).toBe(5_000);
  });

  it('phone clock 1 hour fast: the server time, and so the time left, are the same', () => {
    const serverNow = Date.parse(at(600));
    const phoneNow = serverNow + HOUR;
    const offset = clockOffset({ phoneSentAt: phoneNow - 100, serverAt: serverNow, phoneReceivedAt: phoneNow + 100 });
    expect(offset).toBe(-HOUR);
    expect(remaining(START, 1200, phoneToServer(phoneNow, offset))).toBe(600);
  });

  it('phone clock 1 hour slow: the same', () => {
    const serverNow = Date.parse(at(600));
    const phoneNow = serverNow - HOUR;
    const offset = clockOffset({ phoneSentAt: phoneNow - 100, serverAt: serverNow, phoneReceivedAt: phoneNow + 100 });
    expect(offset).toBe(HOUR);
    expect(remaining(START, 1200, phoneToServer(phoneNow, offset))).toBe(600);
  });

  it('without the offset, a phone 1 hour fast would end the exam at once (why the offset is needed)', () => {
    const phoneNow = Date.parse(at(600)) + HOUR;
    expect(remaining(START, 1200, new Date(phoneNow).toISOString())).toBe(0);
  });

  it('a reply that arrives before it was sent is refused', () => {
    expect(() => clockOffset({ phoneSentAt: 2_000, serverAt: 5_000, phoneReceivedAt: 1_000 })).toThrow();
  });

  it('phoneToServer gives an ISO time', () => {
    expect(phoneToServer(Date.parse(START), 60_000)).toBe(at(60));
  });
});

describe('S29: a phone clock changed during the exam (anchored clock, D-67)', () => {
  // When the exam screen opens, the server time is tied to the phone's uptime clock
  // (which no one can set). From then on, server time = anchor + uptime passed.
  it('server time moves with the uptime clock only', () => {
    const anchor = anchorClock(at(100), 50_000);
    expect(serverNowFrom(anchor, 50_000)).toBe(at(100));
    expect(serverNowFrom(anchor, 110_000)).toBe(at(160));
  });

  it('changing the phone clock by 1 hour mid-exam: the time left does not jump', () => {
    const anchor = anchorClock(at(600), 1_000);
    // The wall clock jumped an hour; the uptime clock moved on by 30 seconds as usual.
    expect(remaining(START, 1200, serverNowFrom(anchor, 31_000))).toBe(570);
  });

  it('an uptime clock that seems to go back never adds time', () => {
    const anchor = anchorClock(at(600), 10_000);
    expect(serverNowFrom(anchor, 5_000)).toBe(at(600));
  });

  it('an unreadable server time is refused', () => {
    expect(() => anchorClock('not a time', 0)).toThrow();
  });
});

describe('shouldAutoSubmit', () => {
  it('true at 0, false before', () => {
    expect(shouldAutoSubmit(0)).toBe(true);
    expect(shouldAutoSubmit(1)).toBe(false);
    expect(shouldAutoSubmit(1200)).toBe(false);
  });

  it('reopened after the time is over: submits at once', () => {
    expect(shouldAutoSubmit(remaining(START, 1200, at(5000)))).toBe(true);
  });
});
