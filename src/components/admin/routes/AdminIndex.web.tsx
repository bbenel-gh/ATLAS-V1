import { Redirect } from 'expo-router';

import { useStaff } from '@/components/admin/AdminShell';
import { menuFor } from '@/domain/adminAccess';

/** /admin opens the first page this person may see: Flags for an admin, Progress for a teacher. */
export default function AdminIndex() {
  const staff = useStaff();
  const first = menuFor(staff.role)[0]?.key ?? 'progress';
  return <Redirect href={{ pathname: '/admin/[page]', params: { page: first } }} />;
}
