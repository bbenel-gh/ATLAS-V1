import { useRouter } from 'expo-router';
import type { ComponentType } from 'react';

import { PillButton } from '@/components/common/PillButton';
import { signOutHere } from '@/data/pupilAuth';

// Dev builds only (BUG-1, D-62): which keyboard handling this phone uses. Loaded
// only when __DEV__ is true, so release bundles leave it out (check:stripped).
const KeyboardModeLine: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/components/dev/KeyboardModeLine') as typeof import('@/components/dev/KeyboardModeLine')).KeyboardModeLine
  : null;

/**
 * Dev builds only: sign out on this phone and go back to sign-in, so testers
 * can switch test pupils before S12 adds "Not you?". Renders nothing in a
 * release build.
 */
export function DevSignOut() {
  const router = useRouter();
  if (!__DEV__) return null;
  return (
    <>
      {KeyboardModeLine ? <KeyboardModeLine /> : null}
      <PillButton
        variant="secondary"
        label="Sign out (dev only)"
        onPress={async () => {
          await signOutHere();
          router.replace('/(auth)/sign-in');
        }}
      />
    </>
  );
}
