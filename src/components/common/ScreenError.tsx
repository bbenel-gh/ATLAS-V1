import * as Sentry from '@sentry/react-native';
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { COPY } from './copy';
import { PillButton } from './PillButton';
import { Body } from './Text';
import { spacing } from './theme';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * The screen error boundary (runbook S39 item 2; CLAUDE.md rule 5 and the
 * Look rules: plain words, a retry, never red, never the raw error). Exported
 * as ErrorBoundary from app/_layout.tsx, so expo-router shows it in place of
 * any screen that throws while drawing. "Try again" draws the screen again.
 * The error goes to Sentry, scrubbed like every other event (src/data/scrub.ts).
 */
export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const styles = useStyles();
  useEffect(() => {
    Sentry.captureException(error, { tags: { where: 'screen-error-boundary' } });
  }, [error]);
  return (
    <View style={styles.wrap}>
      <Body accessibilityLiveRegion="polite">{COPY.screenError}</Body>
      <PillButton label="Try again" variant="secondary" onPress={() => void retry()} />
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  wrap: { flex: 1, justifyContent: 'center', gap: spacing.md, padding: spacing.xl, backgroundColor: look.ground },
}));
