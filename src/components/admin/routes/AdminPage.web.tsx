import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { ADMIN_COPY } from '@/components/admin/adminCopy';
import { AiUsagePage } from '@/components/admin/AiUsagePage';
import { useStaff } from '@/components/admin/AdminShell';
import { ClassesPage } from '@/components/admin/ClassesPage';
import { FlagsPage } from '@/components/admin/FlagsPage';
import { ProgressPage } from '@/components/admin/ProgressPage';
import { PupilsPage } from '@/components/admin/PupilsPage';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { menuFor, pageAccess, type MenuKey } from '@/domain/adminAccess';

/** One dashboard page by its menu key (runbook S34 item 2). */
export default function AdminPage() {
  return (
    <Screen>
      <View style={styles.page}>
        <PageBody />
      </View>
    </Screen>
  );
}

/**
 * The gate runs before any page mounts, so a refused page never asks the
 * server for anything (runbook S37 item 3). The database refuses the data
 * anyway (rule 8); this gives the person calm words and a way back.
 */
function PageBody() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const staff = useStaff();
  const access = pageAccess(staff.role, String(page ?? ''));

  if (access === 'adminOnly') return <Refused title={ADMIN_COPY.shell.adminOnly} body={ADMIN_COPY.shell.adminOnlyBody} />;
  if (access === 'unknown') return <Refused title={ADMIN_COPY.shell.noPage} />;

  const pages: Record<MenuKey, () => ReactElement> = {
    flags: () => <FlagsPage />,
    pupils: () => <PupilsPage />,
    progress: () => <ProgressPage role={staff.role} />,
    classes: () => <ClassesPage />,
    'ai-usage': () => <AiUsagePage />,
  };
  return pages[page as MenuKey]();
}

function Refused({ title, body }: { title: string; body?: string }) {
  const router = useRouter();
  const staff = useStaff();
  const first = menuFor(staff.role)[0] ?? { key: 'progress', label: 'Progress' };
  return (
    <>
      <Heading>{title}</Heading>
      {body ? <Body muted>{body}</Body> : null}
      <View style={styles.actions}>
        <PillButton
          label={ADMIN_COPY.shell.goTo(first.label)}
          onPress={() => router.replace({ pathname: '/admin/[page]', params: { page: first.key } })}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.xl, maxWidth: 1200 },
  actions: { flexDirection: 'row' },
});
