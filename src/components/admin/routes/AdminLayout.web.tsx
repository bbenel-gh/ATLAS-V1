import { Slot } from 'expo-router';

import { AdminGate } from '@/components/admin/AdminShell';

/** The web dashboard (runbook S34): staff sign-in, then the shell around each page. */
export default function AdminLayout() {
  return (
    <AdminGate>
      <Slot />
    </AdminGate>
  );
}
