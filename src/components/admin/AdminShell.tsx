import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'expo-router';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CalmError } from '@/components/common/CalmError';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { Body, Heading, Label } from '@/components/common/Text';
import { borderWidth, radius, spacing, typography } from '@/components/common/theme';
import { fetchSignedIn, signOutStaff } from '@/data/admin';
import { supabase } from '@/data/supabase';
import { adminAccess, menuFor, signedInAsLine, type StaffRole } from '@/domain/adminAccess';
import { unhandledSafeguarding } from '@/domain/adminFlags';

import { AdminSignIn, Centre, NotStaff } from './AdminSignIn';
import { ADMIN_COPY } from './adminCopy';
import { useFlags } from './FlagsPage';
import { makeStyles } from '@/components/common/useThemedStyles';

/** Present in the web bundle only; scripts/checkStripped.ts proves the Android bundles never hold it. */
export const ADMIN_SHELL_MARKER = 'atlas-admin-shell';

type Staff = { role: StaffRole; name: string };
const StaffContext = createContext<Staff | null>(null);

/** The signed-in staff member. Only used inside AdminGate. */
export function useStaff(): Staff {
  const staff = useContext(StaffContext);
  if (!staff) throw new Error('useStaff is only for pages inside AdminGate');
  return staff;
}

/**
 * The dashboard's front door (runbook S34 items 1 and 2): nobody signed in
 * gets the email form, a signed-in user with no staff row gets "This page is
 * for teachers.", and staff get the shell around the page.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const who = useQuery({
    queryKey: ['adminSignedIn'],
    queryFn: fetchSignedIn,
    retry: 1,
  });

  // The magic link returns here with the session in the address; the client
  // reads it and this re-checks who is signed in.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange(() => {
      void queryClient.invalidateQueries({ queryKey: ['adminSignedIn'] });
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  if (who.isPending) {
    return (
      <Centre>
        <LoadingCalm />
      </Centre>
    );
  }
  if (who.isError) {
    return (
      <Centre>
        <CalmError message={ADMIN_COPY.shell.loadFailed} onRetry={() => void who.refetch()} />
      </Centre>
    );
  }
  const access = adminAccess(who.data);
  if (access.kind === 'signedOut') return <AdminSignIn />;
  if (access.kind === 'notStaff') return <NotStaff onSignedOut={() => void queryClient.resetQueries()} />;
  return (
    <StaffContext.Provider value={{ role: access.role, name: access.name }}>
      <Shell role={access.role} name={access.name}>
        {children}
      </Shell>
    </StaffContext.Provider>
  );
}

function Shell({ role, name, children }: { role: StaffRole; name: string; children: ReactNode }) {
  const styles = useStyles();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  return (
    <View style={styles.frame} nativeID={ADMIN_SHELL_MARKER}>
      <View style={styles.menu} accessibilityRole="menu">
        <Heading size="heading">ATLAS</Heading>
        <View style={styles.items}>
          {menuFor(role).map((item) => {
            const href = `/admin/${item.key}` as const;
            const current = pathname === href || (pathname === '/admin' && item === menuFor(role)[0]);
            return (
              <Pressable
                key={item.key}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: current }}
                onPress={() => router.push(href)}
                style={({ pressed }) => [styles.item, current && styles.itemCurrent, pressed && styles.itemPressed]}
              >
                <Text style={[typography.bodyStrong, styles.itemText]}>
                  {item.key === 'flags' && role === 'admin' ? <FlagsLabel label={item.label} /> : item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.who}>
          <Label>{signedInAsLine(name, role)}</Label>
          <Pressable accessibilityRole="button" onPress={() => void signOutStaff().then(() => queryClient.resetQueries())}>
            <Body style={styles.link}>{ADMIN_COPY.shell.signOut}</Body>
          </Pressable>
        </View>
      </View>
      {/* Each page brings its own Screen (the keyboard rule, D-60). */}
      <View style={styles.main}>{children}</View>
    </View>
  );
}

/** S35: the unhandled safeguarding count beside "Flags", refreshed with the flags list. */
function FlagsLabel({ label }: { label: string }) {
  const flags = useFlags();
  const n = flags.data ? unhandledSafeguarding(flags.data) : 0;
  return <>{n > 0 ? `${label} (${n} safeguarding)` : label}</>;
}

const useStyles = makeStyles((look) => ({
  frame: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: look.c.bg,
    minHeight: '100%',
  },
  menu: {
    width: 240,
    padding: spacing.xl,
    gap: spacing.xl,
    borderRightWidth: borderWidth,
    borderRightColor: look.c.line,
    backgroundColor: look.c.surface,
  },
  items: { gap: spacing.xs, flex: 1 },
  item: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
  },
  itemCurrent: { backgroundColor: look.c.accentSoft },
  itemPressed: { backgroundColor: look.c.bg },
  itemText: { color: look.c.text },
  who: { gap: spacing.sm },
  link: { color: look.c.accentText, textDecorationLine: 'underline' },
  main: { flex: 1 },
}));
