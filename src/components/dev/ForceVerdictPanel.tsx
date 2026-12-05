import { View } from 'react-native';

import { PillButton } from '@/components/common/PillButton';
import { Body, Label } from '@/components/common/Text';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { useDevFlags } from '@/data/devFlags';
import { FORCE_KINDS, type ForceKind } from '@/domain/devForce';
import { makeStyles } from '@/components/common/useThemedStyles';

/** Searched for by `npm run check:stripped`: it must never be in a preview or production bundle. */
export const DEV_FORCE_MARKER = 'atlas-dev-force-panel';

const LABELS: Record<ForceKind, string> = {
  correctSound: 'Correct + sound',
  correctWrongReason: 'Correct + wrong reason',
  wrongSound: 'Wrong + sound',
  wrongWrong: 'Wrong + wrong',
  unsureAnswer: 'Unsure answer',
  unsureReasoning: 'Unsure reasoning',
  fallback: 'Fallback',
  timeout: 'Timeout (20 s)',
  safeguarding: 'Safeguarding',
};

/**
 * Dev builds only (runbook S24 item 1, D-59): makes the next check return a
 * chosen verdict with no AI call, so every path can be forced on a phone.
 * One shot: the next check uses it and clears it. The segment screen loads
 * this file only when __DEV__ is true, so Metro leaves it out of preview and
 * production bundles (`npm run check:stripped` proves it).
 */
export function ForceVerdictPanel() {
  const styles = useStyles();
  const armed = useDevFlags((s) => s.forceNext);
  const setForceNext = useDevFlags((s) => s.setForceNext);
  if (!__DEV__) return null;
  return (
    <View style={styles.panel} nativeID={DEV_FORCE_MARKER}>
      <Label>Dev only: force the next check</Label>
      <Body muted>Type the answer and the reason. A tapped side keeps its own judgement.</Body>
      <View style={styles.row} accessibilityRole="radiogroup">
        {FORCE_KINDS.map((k) => (
          <ChoicePill key={k} kind="radio" label={LABELS[k]} selected={armed === k} onPress={() => setForceNext(k)} />
        ))}
      </View>
      {armed ? <PillButton variant="secondary" label="Clear" onPress={() => setForceNext(null)} /> : null}
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  panel: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth,
    borderColor: look.c.line,
    borderStyle: 'dashed',
    borderRadius: radius.card,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
