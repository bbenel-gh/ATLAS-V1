/**
 * The PIN checked on the phone when there is no network (runbook S38 item 5,
 * D-38 flag, D-76). Written before src/domain/pinVerifier.ts. The real hash is
 * SHA-256 from expo-crypto; here Node's SHA-256 stands in.
 */
import { createHash } from 'node:crypto';

import { LOCK_MINUTES, MAX_WRONG_PINS } from './auth';
import { checkPinOffline, makeVerifier, PIN_HASH_ROUNDS, parseVerifier, type PinVerifier } from './pinVerifier';

const fakeHash = async (s: string) => createHash('sha256').update(s).digest('hex');
const NOW = new Date('2026-12-01T09:00:00Z');
const minutes = (n: number) => new Date(NOW.getTime() + n * 60_000);

async function verifier(pin = '4821'): Promise<PinVerifier> {
  return makeVerifier({ userId: 'u1', pin, salt: 'salt-1', hash: fakeHash });
}

describe('makeVerifier', () => {
  it('keeps the user, the salt and a hash, never the PIN', async () => {
    const v = await verifier();
    expect(v.userId).toBe('u1');
    expect(v.salt).toBe('salt-1');
    expect(v.failed).toBe(0);
    expect(v.lockedUntil).toBeNull();
    expect(JSON.stringify(v)).not.toContain('4821');
  });

  it('hashes many rounds', async () => {
    let calls = 0;
    await makeVerifier({ userId: 'u1', pin: '4821', salt: 's', hash: async (s) => { calls += 1; return s.slice(0, 8); } });
    expect(PIN_HASH_ROUNDS).toBeGreaterThanOrEqual(1000);
    expect(calls).toBe(PIN_HASH_ROUNDS);
  });

  it('refuses a PIN that is not 4 digits', async () => {
    await expect(makeVerifier({ userId: 'u1', pin: '12a4', salt: 's', hash: fakeHash })).rejects.toThrow();
  });
});

describe('checkPinOffline', () => {
  it('unlocks with the right PIN and clears the wrong count', async () => {
    const v = { ...(await verifier()), failed: 3 };
    const r = await checkPinOffline({ verifier: v, userId: 'u1', pin: '4821', now: NOW, hash: fakeHash });
    expect(r.kind).toBe('ok');
    expect(r.verifier?.failed).toBe(0);
  });

  it('counts a wrong PIN', async () => {
    const r = await checkPinOffline({ verifier: await verifier(), userId: 'u1', pin: '0000', now: NOW, hash: fakeHash });
    expect(r).toMatchObject({ kind: 'noMatch' });
    expect(r.verifier?.failed).toBe(1);
  });

  it(`locks for ${LOCK_MINUTES} minutes on the ${MAX_WRONG_PINS}th wrong PIN, then gives new tries`, async () => {
    let v = await verifier();
    let r = await checkPinOffline({ verifier: v, userId: 'u1', pin: '0000', now: NOW, hash: fakeHash });
    for (let i = 1; i < MAX_WRONG_PINS; i += 1) {
      v = r.verifier as PinVerifier;
      r = await checkPinOffline({ verifier: v, userId: 'u1', pin: '0000', now: NOW, hash: fakeHash });
    }
    expect(r).toEqual({ kind: 'locked', minutes: LOCK_MINUTES, verifier: { ...r.verifier, failed: 0, lockedUntil: minutes(LOCK_MINUTES).toISOString() } });
    // Even the right PIN waits while locked.
    const during = await checkPinOffline({ verifier: r.verifier, userId: 'u1', pin: '4821', now: minutes(5), hash: fakeHash });
    expect(during).toMatchObject({ kind: 'locked', minutes: 10 });
    const after = await checkPinOffline({ verifier: r.verifier, userId: 'u1', pin: '4821', now: minutes(LOCK_MINUTES), hash: fakeHash });
    expect(after.kind).toBe('ok');
    expect(after.verifier?.lockedUntil).toBeNull();
  });

  it('cannot unlock another pupil with this phone copy', async () => {
    const r = await checkPinOffline({ verifier: await verifier(), userId: 'u2', pin: '4821', now: NOW, hash: fakeHash });
    expect(r.kind).toBe('unavailable');
  });

  it('says unavailable when there is no phone copy', async () => {
    const r = await checkPinOffline({ verifier: null, userId: 'u1', pin: '4821', now: NOW, hash: fakeHash });
    expect(r).toEqual({ kind: 'unavailable', verifier: null });
  });
});

describe('parseVerifier', () => {
  it('reads a stored copy', async () => {
    const v = await verifier();
    expect(parseVerifier(JSON.stringify(v))).toEqual(v);
  });

  it('refuses anything else', () => {
    expect(parseVerifier(null)).toBeNull();
    expect(parseVerifier('not json')).toBeNull();
    expect(parseVerifier(JSON.stringify({ userId: 'u1' }))).toBeNull();
  });
});

describe('parseVerifier, a stored lock', () => {
  it('reads a copy that is locked, refuses a lock of the wrong type', async () => {
    const v = { ...(await verifier()), lockedUntil: '2026-12-01T09:15:00.000Z' };
    expect(parseVerifier(JSON.stringify(v))).toEqual(v);
    expect(parseVerifier(JSON.stringify({ ...v, lockedUntil: 5 }))).toBeNull();
  });
});
