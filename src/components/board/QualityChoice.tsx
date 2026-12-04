import { StyleSheet, View } from 'react-native';

import { COPY } from '@/components/common/copy';
import { Body, Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { useVideoQuality } from '@/data/videoQuality';
import { QUALITIES } from '@/domain/videoPlan';

/**
 * The quiet "Clearer video" choice under the overview board (D-46, moved here
 * by D-82 when the download screen went away). 360p by default to save data;
 * a version without the chosen quality streams the best lower one.
 */
export function QualityChoice() {
  const quality = useVideoQuality((q) => q.quality);
  const setQuality = useVideoQuality((q) => q.setQuality);
  return (
    <View style={styles.wrap}>
      <Label>{COPY.topic.quality}</Label>
      <View style={styles.pills} accessibilityRole="radiogroup" accessibilityHint={COPY.topic.qualityHint}>
        {QUALITIES.map((q) => (
          <ChoicePill key={q} kind="radio" label={COPY.topic.qualityLabel(q)} selected={q === quality} onPress={() => setQuality(q)} />
        ))}
      </View>
      <Body muted>{COPY.topic.qualityHint}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
