/**
 * Starting and handing in the exam with no network (runbook S38; D-76).
 * Written before src/domain/examOffline.ts. The SQL in
 * supabase/migrations/*_exam_offline_start.sql and submit-exam keep the same
 * clamps.
 */
import { clampOfflineStart, offlineHandInAt, parseReservation, reservationUsable } from './examOffline';

const T = (iso: string) => Date.parse(iso);

describe('clampOfflineStart', () => {
  const reservedAt = '2026-12-01T08:00:00.000Z';

  it('keeps a start time between the reservation and the claim', () => {
    expect(clampOfflineStart({ phoneStartedAt: '2026-12-01T09:00:00.000Z', reservedAt, claimedAt: '2026-12-01T10:00:00.000Z' })).toBe(
      '2026-12-01T09:00:00.000Z',
    );
  });

  it('never starts before the paper was reserved', () => {
    expect(clampOfflineStart({ phoneStartedAt: '2026-11-30T09:00:00.000Z', reservedAt, claimedAt: '2026-12-01T10:00:00.000Z' })).toBe(
      reservedAt,
    );
  });

  it('never starts after the server first heard of it', () => {
    expect(clampOfflineStart({ phoneStartedAt: '2026-12-02T09:00:00.000Z', reservedAt, claimedAt: '2026-12-01T10:00:00.000Z' })).toBe(
      '2026-12-01T10:00:00.000Z',
    );
  });

  it('uses the claim time when the phone time cannot be read', () => {
    expect(clampOfflineStart({ phoneStartedAt: 'not a time', reservedAt, claimedAt: '2026-12-01T10:00:00.000Z' })).toBe(
      '2026-12-01T10:00:00.000Z',
    );
  });
});

describe('offlineHandInAt', () => {
  const startedAt = '2026-12-01T09:00:00.000Z';
  const durationSeconds = 1800;

  it('keeps the phone hand-in time when it is inside the paper time', () => {
    expect(offlineHandInAt({ phoneHandedInAt: '2026-12-01T09:20:00.000Z', startedAt, durationSeconds, now: T('2026-12-01T12:00:00Z') })).toBe(
      '2026-12-01T09:20:00.000Z',
    );
  });

  it('is never later than the time ran out', () => {
    expect(offlineHandInAt({ phoneHandedInAt: '2026-12-01T11:00:00.000Z', startedAt, durationSeconds, now: T('2026-12-01T12:00:00Z') })).toBe(
      '2026-12-01T09:30:00.000Z',
    );
  });

  it('is never before the start', () => {
    expect(offlineHandInAt({ phoneHandedInAt: '2026-12-01T08:00:00.000Z', startedAt, durationSeconds, now: T('2026-12-01T12:00:00Z') })).toBe(
      startedAt,
    );
  });

  it('is never later than now', () => {
    expect(offlineHandInAt({ phoneHandedInAt: '2026-12-01T09:20:00.000Z', startedAt, durationSeconds, now: T('2026-12-01T09:10:00Z') })).toBe(
      '2026-12-01T09:10:00.000Z',
    );
  });

  it('without a phone time: now, or when time ran out if that was earlier (as before S38)', () => {
    expect(offlineHandInAt({ phoneHandedInAt: null, startedAt, durationSeconds, now: T('2026-12-01T09:10:00Z') })).toBe(
      '2026-12-01T09:10:00.000Z',
    );
    expect(offlineHandInAt({ phoneHandedInAt: null, startedAt, durationSeconds, now: T('2026-12-01T12:00:00Z') })).toBe(
      '2026-12-01T09:30:00.000Z',
    );
    expect(offlineHandInAt({ phoneHandedInAt: 'nonsense', startedAt, durationSeconds, now: T('2026-12-01T12:00:00Z') })).toBe(
      '2026-12-01T09:30:00.000Z',
    );
  });
});

describe('parseReservation', () => {
  const reply = {
    reservation_id: '11111111-1111-4111-8111-111111111111',
    topic_code: 'B7-MATERIALS',
    paper: 'A',
    duration_seconds: 1800,
    reserved_at: '2026-12-01T08:00:00.000Z',
    server_now: '2026-12-01T08:00:00.500Z',
    items: [
      { id: 'i1', kind: 'objective', sort_order: 1, question: 'Q1', options: ['a', 'b'], marks: 1 },
      { id: 'i2', kind: 'theory', sort_order: 2, question: 'Q2', options: null, marks: 5 },
    ],
  };

  it('reads a reservation and its questions, in order', () => {
    const r = parseReservation(reply);
    expect(r).toEqual({
      reservationId: reply.reservation_id,
      topicCode: 'B7-MATERIALS',
      paper: 'A',
      durationSeconds: 1800,
      reservedAt: reply.reserved_at,
      serverNow: reply.server_now,
      items: [
        { id: 'i1', kind: 'objective', sortOrder: 1, question: 'Q1', options: ['a', 'b'], marks: 1 },
        { id: 'i2', kind: 'theory', sortOrder: 2, question: 'Q2', options: [], marks: 5 },
      ],
    });
  });

  it('puts the questions in their sort order', () => {
    const r = parseReservation({ ...reply, items: [...reply.items].reverse() });
    expect(r?.items.map((i) => i.id)).toEqual(['i1', 'i2']);
  });

  it('refuses a reply with no questions, or of the wrong shape', () => {
    expect(parseReservation({ ...reply, items: [] })).toBeNull();
    expect(parseReservation({ ...reply, paper: 'C' })).toBeNull();
    expect(parseReservation(null)).toBeNull();
    expect(parseReservation('x')).toBeNull();
  });

  it('refuses any answer key that sneaks in', () => {
    expect(parseReservation({ ...reply, items: [{ ...reply.items[0], correct_option: 1 }] })).toBeNull();
  });
});

describe('reservationUsable', () => {
  const r = { topicCode: 'B7-MATERIALS', items: [{ id: 'i1' }] };

  it('is usable for its own topic', () => {
    expect(reservationUsable(r, 'B7-MATERIALS')).toBe(true);
  });

  it('is not usable for another topic, or when missing', () => {
    expect(reservationUsable(r, 'B7-OTHER')).toBe(false);
    expect(reservationUsable(null, 'B7-MATERIALS')).toBe(false);
  });
});

describe('broken times from the server', () => {
  it('a broken reservation time falls back to the claim time', () => {
    expect(clampOfflineStart({ phoneStartedAt: '2026-12-01T09:00:00.000Z', reservedAt: 'x', claimedAt: '2026-12-01T10:00:00.000Z' })).toBe(
      '2026-12-01T09:00:00.000Z',
    );
  });

  it('a broken claim time falls back to now', () => {
    const before = Date.now();
    const at = Date.parse(clampOfflineStart({ phoneStartedAt: '2999-01-01T00:00:00.000Z', reservedAt: '2026-01-01T08:00:00.000Z', claimedAt: 'x' }));
    expect(at).toBeGreaterThanOrEqual(before);
    expect(at).toBeLessThanOrEqual(Date.now());
  });

  it('a broken start time counts as now for the hand-in', () => {
    expect(offlineHandInAt({ phoneHandedInAt: null, startedAt: 'x', durationSeconds: 60, now: T('2026-12-01T09:00:00Z') })).toBe(
      '2026-12-01T09:00:00.000Z',
    );
  });
});
