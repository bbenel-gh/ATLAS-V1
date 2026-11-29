/**
 * Exam timer (runbook S28 item 1; specs/prd.md FR-29; D-66).
 *
 * The clock is the server's. The start time is saved by the server when
 * "Start exam" is tapped (exam_attempts.started_at), and the duration is
 * copied from the paper by the server. The phone turns its own clock into
 * server time with an offset it measured against the server, so closing the
 * app, or a phone clock set wrong, never changes the time left.
 */

const parse = (iso: string, what: string): number => {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) throw new Error(`${what} is not a readable time`);
  return t;
};

/**
 * Server time minus phone time, from one request: sent at phone time
 * phoneSentAt, answered with server time serverAt, back at phoneReceivedAt.
 * The server's answer is taken to be from the middle of the round trip.
 */
export function clockOffset(r: { phoneSentAt: number; serverAt: number; phoneReceivedAt: number }): number {
  if (r.phoneReceivedAt < r.phoneSentAt) throw new Error('the reply cannot arrive before it was sent');
  return r.serverAt - (r.phoneSentAt + r.phoneReceivedAt) / 2;
}

/** The phone's clock (ms) as server time, ISO. */
export function phoneToServer(phoneNow: number, offset: number): string {
  return new Date(phoneNow + offset).toISOString();
}

/**
 * Whole seconds left, never below 0 and never above the duration. A part
 * second counts as a second, so 0 means the time is really over.
 */
export function remaining(startedAtServer: string, durationSeconds: number, nowServer: string): number {
  if (!Number.isInteger(durationSeconds) || durationSeconds <= 0) throw new Error('duration must be a whole number of seconds above 0');
  const elapsedMs = Math.max(0, parse(nowServer, 'now') - parse(startedAtServer, 'the start time'));
  return Math.max(0, Math.ceil((durationSeconds * 1000 - elapsedMs) / 1000));
}

/** At 0 the stop-work sound plays and the paper submits itself (FR-29). */
export function shouldAutoSubmit(remainingSeconds: number): boolean {
  return remainingSeconds <= 0;
}
