import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { CalmError } from '@/components/common/CalmError';
import { COPY } from '@/components/common/copy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { MASTERY_COPY } from '@/components/common/masteryCopy';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { MasteryTick } from '@/components/exam/MasteryTick';
import { fetchMastery, markCelebrated } from '@/data/mastery';
import { celebrationKey } from '@/domain/mastery';

/**
 * The mastery celebration (runbook S32 item 3; FR-34; CLAUDE.md rule 6; D-70).
 * The id is the topic code. Opened once from the results of the paper that
 * reached mastery; the server decided it, this screen only reads the row. A
 * quiet tick in the board style, two calm lines and one way back. No confetti,
 * badge, points or sound.
 */
export default function Mastered() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const topicCode = String(id ?? '');
  const query = useQuery({ queryKey: ['mastery', topicCode], queryFn: () => fetchMastery(topicCode), retry: false });
  const found = query.data;
  const m = found?.mastery ?? null;
  const isMastered = !!m && (m.status === 'achieved' || m.status === 'confirmed');

  // Seen once: kept on the phone as soon as it shows.
  useEffect(() => {
    if (isMastered && m.examAttemptId && m.achievedAt) {
      void markCelebrated(celebrationKey({ examAttemptId: m.examAttemptId, achievedAt: m.achievedAt }));
    }
  }, [isMastered, m]);

  // Opened without mastery (an old link): nothing to celebrate, back to Home.
  useEffect(() => {
    if (query.isSuccess && found && !isMastered) router.replace('/home');
  }, [query.isSuccess, found, isMastered]);

  const back = () => router.replace('/home');

  if (query.isPending) {
    return (
      <Screen>
        <LoadingCalm />
      </Screen>
    );
  }
  if (!found || !isMastered) {
    return (
      <Screen>
        <CalmError message={COPY.offline} onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.stack}>
        <MasteryTick />
        <Heading accessibilityLiveRegion="polite">{MASTERY_COPY.title(MASTERY_COPY.shortName(found.topicTitle))}</Heading>
        <Body>{MASTERY_COPY.body}</Body>
        <PillButton label={MASTERY_COPY.back} onPress={back} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg, paddingTop: spacing.xl },
});
