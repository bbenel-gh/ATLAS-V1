import { View } from 'react-native';

import { Card } from '@/components/common/Card';
import { PillButton } from '@/components/common/PillButton';
import { Body, Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import type { ResultCard as Card_ } from '@/domain/results';
import { makeStyles } from '@/components/common/useThemedStyles';

export const RESULT_CARD_COPY = {
  yourAnswer: 'Your answer',
  credited: 'What you got credit for',
  missing: 'What was missing',
  goodAnswer: 'A good answer',
  nothing: 'Nothing yet',
} as const;

/**
 * One question where marks were lost (runbook S31 item 2; FR-31). The pupil's
 * answer is in inkSoft and the good answer in teal: never red (CLAUDE.md Look).
 */
export function ResultCard({ card, onWatch }: { card: Card_; onWatch: (segmentCode: string) => void }) {
  const styles = useStyles();
  return (
    <Card>
      <View style={styles.stack}>
        <Label>{card.marksLine ? `${card.label}, ${card.marksLine}` : card.label}</Label>
        <Body>{card.question}</Body>
        {card.note ? <Body accessibilityLiveRegion="polite">{card.note}</Body> : null}
        {card.yourAnswer !== null ? (
          <View>
            <Label>{RESULT_CARD_COPY.yourAnswer}</Label>
            <Body muted>{card.yourAnswer}</Body>
          </View>
        ) : null}
        {card.credited !== null ? (
          <View>
            <Label>{RESULT_CARD_COPY.credited}</Label>
            <Body muted>{card.credited.length > 0 ? card.credited.join('. ') : RESULT_CARD_COPY.nothing}</Body>
          </View>
        ) : null}
        {card.missing !== null && card.missing.length > 0 ? (
          <View>
            <Label>{RESULT_CARD_COPY.missing}</Label>
            <Body muted>{card.missing.join('. ')}</Body>
          </View>
        ) : null}
        {card.goodAnswer !== null ? (
          <View>
            <Label>{RESULT_CARD_COPY.goodAnswer}</Label>
            <Body style={styles.good}>{card.goodAnswer}</Body>
          </View>
        ) : null}
        {card.watch ? <PillButton variant="secondary" label={card.watch.label} onPress={() => onWatch(card.watch!.segmentCode)} /> : null}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((look) => ({
  stack: { gap: spacing.md },
  good: { color: look.c.accent },
}));
