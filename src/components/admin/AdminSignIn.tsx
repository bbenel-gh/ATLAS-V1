import { useState } from 'react';
import { View } from 'react-native';

import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import { sendMagicLink, signOutStaff } from '@/data/admin';
import { isStaffEmail } from '@/domain/adminAccess';

import { ADMIN_COPY } from './adminCopy';
import { makeStyles } from '@/components/common/useThemedStyles';

const C = ADMIN_COPY.signIn;

/** Staff sign-in with a magic link (runbook S34 item 1). */
export function AdminSignIn() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!isStaffEmail(email)) {
      setMessage(C.badEmail);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await sendMagicLink(email, `${window.location.origin}/admin`);
      setSentTo(email.trim());
    } catch {
      setMessage(C.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Centre>
      <Heading>{C.title}</Heading>
      {sentTo ? (
        <>
          <Body accessibilityLiveRegion="polite">{C.sent(sentTo)}</Body>
          <PillButton variant="secondary" label={C.again} onPress={() => setSentTo(null)} />
        </>
      ) : (
        <>
          <Body>{C.body}</Body>
          <TextField
            label={C.emailLabel}
            accessibilityLabel={C.emailLabel}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            inputMode="email"
            onSubmitEditing={() => void send()}
          />
          {message ? <Body accessibilityLiveRegion="polite">{message}</Body> : null}
          <PillButton label={C.send} onPress={() => void send()} disabled={busy} />
        </>
      )}
    </Centre>
  );
}

/** A signed-in user with no staff profile, a pupil for example. */
export function NotStaff({ onSignedOut }: { onSignedOut: () => void }) {
  return (
    <Centre>
      <Heading>{ADMIN_COPY.notStaff.title}</Heading>
      <Body muted>{ADMIN_COPY.notStaff.body}</Body>
      <PillButton variant="secondary" label={ADMIN_COPY.notStaff.signOut} onPress={() => void signOutStaff().then(onSignedOut)} />
    </Centre>
  );
}

export function Centre({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <Screen>
      <View style={styles.page}>
        <View style={styles.box}>{children}</View>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((look) => ({
  page: {
    flex: 1,
    backgroundColor: look.c.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  box: {
    width: '100%',
    maxWidth: 440,
    gap: spacing.lg,
    padding: spacing.xxl,
    backgroundColor: look.c.surface,
    borderWidth,
    borderColor: look.c.line,
    borderRadius: radius.card,
  },
}));
