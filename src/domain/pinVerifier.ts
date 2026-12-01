/**
 * The PIN checked on the phone when there is no network (runbook S38 item 5;
 * D-38 flagged that the lock trapped a pupil offline; D-76).
 *
 * After each PIN the server accepted, the phone keeps a salted, many-round
 * hash of it in the phone's secure store, for that signed-in pupil only.
 * Offline, the lock checks against it with the same rule as the server: 5
 * wrong PINs lock for 15 minutes, then 5 new tries (src/domain/auth.ts).
 * The PIN itself is never kept. Signing in someone new still needs the
 * network.
 */
import { afterWrongPin, isLocked, isValidPin, minutesLeft } from './auth.ts';

export const PIN_HASH_ROUNDS = 1000;

export type PinVerifier = { userId: string; salt: string; hash: string; failed: number; lockedUntil: string | null };

type Hash = (input: string) => Promise<string>;

async function stretch(pin: string, salt: string, hash: Hash): Promise<string> {
  let h = `${salt}:${pin}`;
  for (let i = 0; i < PIN_HASH_ROUNDS; i += 1) h = await hash(`${salt}:${h}`);
  return h;
}

export async function makeVerifier(r: { userId: string; pin: string; salt: string; hash: Hash }): Promise<PinVerifier> {
  if (!isValidPin(r.pin)) throw new Error('a PIN is 4 digits');
  return { userId: r.userId, salt: r.salt, hash: await stretch(r.pin, r.salt, r.hash), failed: 0, lockedUntil: null };
}

export type OfflinePinResult =
  | { kind: 'ok'; verifier: PinVerifier }
  | { kind: 'noMatch'; verifier: PinVerifier }
  | { kind: 'locked'; minutes: number; verifier: PinVerifier }
  | { kind: 'unavailable'; verifier: PinVerifier | null };

export async function checkPinOffline(r: {
  verifier: PinVerifier | null;
  userId: string;
  pin: string;
  now: Date;
  hash: Hash;
}): Promise<OfflinePinResult> {
  const v = r.verifier;
  if (!v || v.userId !== r.userId) return { kind: 'unavailable', verifier: v };
  const lockedUntil = v.lockedUntil ? new Date(v.lockedUntil) : null;
  if (lockedUntil && isLocked(lockedUntil, r.now)) return { kind: 'locked', minutes: minutesLeft(lockedUntil, r.now), verifier: v };
  if ((await stretch(r.pin, v.salt, r.hash)) === v.hash) return { kind: 'ok', verifier: { ...v, failed: 0, lockedUntil: null } };
  const failed = v.failed + 1;
  const after = afterWrongPin(failed, r.now);
  if (after.lock) {
    return {
      kind: 'locked',
      minutes: minutesLeft(after.lockedUntil, r.now),
      verifier: { ...v, failed: 0, lockedUntil: after.lockedUntil.toISOString() },
    };
  }
  return { kind: 'noMatch', verifier: { ...v, failed, lockedUntil: null } };
}

export function parseVerifier(text: string | null): PinVerifier | null {
  if (!text) return null;
  try {
    const v = JSON.parse(text) as Partial<PinVerifier>;
    const ok =
      typeof v.userId === 'string' &&
      typeof v.salt === 'string' &&
      typeof v.hash === 'string' &&
      typeof v.failed === 'number' &&
      (v.lockedUntil === null || typeof v.lockedUntil === 'string');
    return ok ? (v as PinVerifier) : null;
  } catch {
    return null;
  }
}
