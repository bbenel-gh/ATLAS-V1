import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/common/Card';
import { CalmError } from '@/components/common/CalmError';
import { COPY } from '@/components/common/copy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { ResultCard } from '@/components/exam/ResultCard';
import { celebratedKeys, fetchMastery } from '@/data/mastery';
import { fetchResults, markNudgeShown, nudgeShownBefore } from '@/data/results';
import { shouldCelebrate } from '@/domain/mastery';
import { buildResults, retakeNudge } from '@/domain/results';

const RESULTS_SCREEN_COPY = {
  title: 'Your results',
  allMarks: 'You got every mark on this paper.',
  revise: 'Revise weak parts',
  retake: 'Retake now',
  backToTopic: 'Back to the topic',
  checkAgain: 'Check again',
} as const;

/**
 * Exam results (runbook S31; FR-31, FR-32; specs/framework.md stage 7; D-69).
 * The id is the exam attempt. The score, then one card per question where
 * marks were lost, each with a link back to its part. "Revise weak parts"
 * opens Home, where those parts wait under "Recommended for you" (the server
 * keeps them there until the pupil works on them). "Retake now" opens the
 * exam: the server gives Paper B, then A and B again as repeat papers.
 *
 * S32 (D-70): once this paper's results are final and it reached mastery, the
 * celebration opens, once per achievement. Not mastered yet: nothing changes.
 */
export default function Results() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const attemptId = String(id ?? '');
  // null from fetchResults: offline or not available (a calm retry).
  const query = useQuery({ queryKey: ['examResults', attemptId], queryFn: () => fetchResults(attemptId), retry: false });
  const data = query.data;
  const load = () => void query.refetch();
  const [nudge, setNudge] = useState<string | null>(null);

  // The "did not improve" line, once per paper (runbook S31 item 4).
  useEffect(() => {
    if (!data || data.input.state === 'marking') return;
    const line = retakeNudge({ previous: data.previous, percent: data.percent, revisedSince: data.revisedSince });
    if (!line) return;
    let live = true;
    void nudgeShownBefore(attemptId).then((seen) => {
      if (!live || seen) return;
      setNudge(line);
      void markNudgeShown(attemptId);
    });
    return () => {
      live = false;
    };
  }, [data, attemptId]);

  // The celebration, once, after final results that reached mastery (runbook S32 item 3).
  const celebrating = useRef(false);
  useEffect(() => {
    if (!data || data.input.state !== 'final' || celebrating.current) return;
    let live = true;
    void Promise.all([fetchMastery(data.topicCode), celebratedKeys()]).then(([found, seenKeys]) => {
      if (!live || celebrating.current) return;
      if (!shouldCelebrate({ attemptId, resultsState: data.input.state, mastery: found?.mastery ?? null, seenKeys })) return;
      celebrating.current = true;
      router.push({ pathname: '/mastered/[id]', params: { id: data.topicCode } });
    });
    return () => {
      live = false;
    };
  }, [data, attemptId]);

  if (query.isPending || query.isFetching) {
    return (
      <Screen>
        <LoadingCalm />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen>
        <CalmError message={COPY.offline} onRetry={load} />
      </Screen>
    );
  }

  const view = buildResults(data.input);
  const watch = (segmentCode: string) => router.push({ pathname: '/segment/[id]', params: { id: segmentCode, topic: data.topicCode } });
  return (
    <Screen>
      <View style={styles.stack}>
        <Heading>{RESULTS_SCREEN_COPY.title}</Heading>
        <Card>
          <View style={styles.stack}>
            <Heading size="heading" accessibilityLiveRegion="polite">
              {view.headline}
            </Heading>
            {view.provisionalNote ? <Body>{view.provisionalNote}</Body> : null}
            {view.repeatNote ? <Body muted>{view.repeatNote}</Body> : null}
          </View>
        </Card>
        {nudge ? (
          <Card>
            <Body>{nudge}</Body>
          </Card>
        ) : null}
        {data.input.state !== 'marking' && view.cards.length === 0 ? <Body>{RESULTS_SCREEN_COPY.allMarks}</Body> : null}
        {view.cards.map((c) => (
          <ResultCard key={c.key} card={c} onWatch={watch} />
        ))}
        {data.input.state === 'marking' ? (
          <PillButton variant="secondary" label={RESULTS_SCREEN_COPY.checkAgain} onPress={load} />
        ) : (
          <>
            {view.weakSegments.length > 0 ? <PillButton label={RESULTS_SCREEN_COPY.revise} onPress={() => router.replace('/home')} /> : null}
            <PillButton
              variant={view.weakSegments.length > 0 ? 'secondary' : 'primary'}
              label={RESULTS_SCREEN_COPY.retake}
              onPress={() => router.push({ pathname: '/exam/[id]', params: { id: data.topicCode } })}
            />
          </>
        )}
        <PillButton variant="secondary" label={RESULTS_SCREEN_COPY.backToTopic} onPress={() => router.replace({ pathname: '/topic/[id]', params: { id: data.topicCode } })} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
});
