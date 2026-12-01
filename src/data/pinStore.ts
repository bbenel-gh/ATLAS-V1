import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { checkPinOffline, makeVerifier, parseVerifier, type OfflinePinResult } from '@/domain/pinVerifier';

/**
 * The phone's copy of what checks the PIN with no network (runbook S38 item
 * 5; D-38, D-76; rules in src/domain/pinVerifier.ts). One per phone: the
 * pupil signed in on it. Kept in the phone's secure store (Android Keystore),
 * never in plain storage, and never the PIN itself. Removed by "Not you?" and
 * by signing out.
 */

const KEY = 'atlas.pinVerifier';
const sha256 = (s: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, s);

/** After the server accepted this PIN for this pupil. Never blocks or fails the sign-in. */
export async function rememberPin(userId: string, pin: string): Promise<void> {
  try {
    const verifier = await makeVerifier({ userId, pin, salt: randomUUID(), hash: sha256 });
    await SecureStore.setItemAsync(KEY, JSON.stringify(verifier));
  } catch (e) {
    console.warn('rememberPin failed', e);
  }
}

export async function hasOfflinePin(userId: string): Promise<boolean> {
  try {
    return parseVerifier(await SecureStore.getItemAsync(KEY))?.userId === userId;
  } catch {
    return false;
  }
}

/** The offline check. Saves the new wrong-PIN count or lock. */
export async function checkPinHere(userId: string, pin: string): Promise<OfflinePinResult> {
  let verifier = null;
  try {
    verifier = parseVerifier(await SecureStore.getItemAsync(KEY));
  } catch {
    return { kind: 'unavailable', verifier: null };
  }
  const result = await checkPinOffline({ verifier, userId, pin, now: new Date(), hash: sha256 });
  if (result.verifier && result.kind !== 'unavailable') {
    await SecureStore.setItemAsync(KEY, JSON.stringify(result.verifier)).catch(() => undefined);
  }
  return result;
}

export async function forgetPin(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}
