import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Card } from '@/components/common/Card';
import { COPY } from '@/components/common/copy';
import { PillButton } from '@/components/common/PillButton';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { useReducedMotion } from '@/components/common/useReducedMotion';

/**
 * The end of a round (runbook S23 items 1 and 4; FR-19, FR-24, FR-26a, D-48).
 * Complete: "Well reasoned." and one sentence of the reference reasoning.
 * Three failed tries: the kind line. Both: "Next part" and a secondary
 * "Relearn". Calm card, no colour for right or wrong, no red.
 */
export function OutcomeCard({
  kind,
  reasoning,
  busy,
  onNext,
  onRelearn,
}: {
  kind: 'complete' | 'comeBack';
  /** The reference reasoning for the try that was complete ('' shows nothing). */
  reasoning: string;
  busy: boolean;
  onNext: () => void;
  onRelearn: () => void;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(300)} style={styles.stack}>
      <Card accessibilityLiveRegion="polite">
        {kind === 'complete' ? (
          <>
            <Heading size="heading">{COPY.segment.wellReasoned}</Heading>
            {reasoning ? <Body>{firstSentence(reasoning)}</Body> : null}
          </>
        ) : (
          <Body>{COPY.segment.comeBack}</Body>
        )}
      </Card>
      <View style={styles.row}>
        <PillButton label={COPY.segment.nextPart} onPress={onNext} disabled={busy} />
        <PillButton variant="secondary" label={COPY.segment.relearn} onPress={onRelearn} disabled={busy} />
      </View>
    </Animated.View>
  );
}

/** One sentence from the reference reasoning (runbook S23 item 1). */
function firstSentence(text: string): string {
  const t = text.trim();
  const m = t.match(/^.*?[.?](\s|$)/);
  return (m ? m[0] : t).trim();
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg, alignSelf: 'stretch' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
});
