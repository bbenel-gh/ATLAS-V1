import { useLocalSearchParams } from 'expo-router';

import { ADMIN_COPY } from '@/components/admin/adminCopy';
import { useStaff } from '@/components/admin/AdminShell';
import { ClassesPage } from '@/components/admin/ClassesPage';
import { FlagsPage } from '@/components/admin/FlagsPage';
import { ProgressPage } from '@/components/admin/ProgressPage';
import { PupilsPage } from '@/components/admin/PupilsPage';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { StyleSheet, View } from 'react-native';
import { ADMIN_MENU, canOpen } from '@/domain/adminAccess';

/** One dashboard page by its menu key (runbook S34 item 2). S37 fills the rest. */
export default function AdminPage() {
  return (
    <Screen>
      <View style={styles.page}>
        <PageBody />
      </View>
    </Screen>
  );
}

function PageBody() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const staff = useStaff();

  if (!canOpen(staff.role, page)) return <Body>{ADMIN_COPY.shell.notYours}</Body>;
  if (page === 'flags') return <FlagsPage />;
  if (page === 'classes') return <ClassesPage />;
  if (page === 'pupils') return <PupilsPage />;
  if (page === 'progress') return <ProgressPage role={staff.role} />;

  const later = ADMIN_COPY.later[page as keyof typeof ADMIN_COPY.later];
  return (
    <>
      <Heading>{ADMIN_MENU.find((m) => m.key === page)?.label}</Heading>
      <Body muted>{later}</Body>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.xl, maxWidth: 1200 },
});
