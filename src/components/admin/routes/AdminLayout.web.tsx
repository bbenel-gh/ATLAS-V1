import { Slot } from 'expo-router';

import { AdminGate } from '@/components/admin/AdminShell';
import { AppearanceProvider } from '@/components/common/AppearanceProvider';
import { DEFAULT_APPEARANCE } from '@/domain/appearance';

/**
 * The web dashboard (runbook S34): staff sign-in, then the shell around each
 * page. Always Night with Flat (D-85): pupils' look choices never reach it.
 */
export default function AdminLayout() {
  return (
    <AppearanceProvider pinned={DEFAULT_APPEARANCE}>
      <AdminGate>
        <Slot />
      </AdminGate>
    </AppearanceProvider>
  );
}
