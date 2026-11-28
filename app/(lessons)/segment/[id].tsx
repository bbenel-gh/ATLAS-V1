import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DevSignOut } from '@/components/auth/DevSignOut';
import { BoardHeader } from '@/components/board/BoardHeader';
import { TopicDownload } from '@/components/board/TopicDownload';
import { useBoardScroll } from '@/components/board/useBoardScroll';
import { VersionBoard } from '@/components/board/VersionBoard';
import { Card } from '@/components/common/Card';
import { CalmError } from '@/components/common/CalmError';
import { COPY } from '@/components/common/copy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { WhyFlow } from '@/components/lesson/WhyFlow';
import { YourTurn } from '@/components/lesson/YourTurn';
import { loadLessonContent, type LessonContent, type SegmentContent } from '@/data/segmentContent';
import type { EngineEvent } from '@/data/segmentEngine';
import { MATERIALS_TOPIC } from '@/data/segments';
import { loadTopicForPlay } from '@/data/topicMedia';
import { useSegment } from '@/data/useSegment';
import {
  draftReducer,
  emptyDraft,
  itemForTry,
  journey,
  planTry,
  toAnswerRecord,
  type AnswerRecord,
  type TryPlan,
} from '@/domain/segmentScreen';
import type { TriesResult } from '@/domain/tries';
import type { TopicMedia } from '@/domain/videoPlan';

/**
 * Segment screen, part 1 (runbook S21, FR-14, FR-15). The id is the segment
 * code; `topic` is the topic code (Materials when missing). One scrolling
 * screen: header, the board with the version routing.ts chose, then "Your
 * turn" with this try's question. S22 continues after "Next".
 */
export default function Segment() {
  const params = useLocalSearchParams<{ id: string; topic?: string }>();
  const code = String(params.id ?? '');
  const topicCode = String(params.topic ?? MATERIALS_TOPIC);

  const mediaQuery = useQuery({
    queryKey: ['topicMedia', topicCode],
    queryFn: () => loadTopicForPlay(topicCode),
    staleTime: Infinity,
    retry: false,
  });
  const contentQuery = useQuery({
    queryKey: ['lessonContent', topicCode],
    queryFn: () => loadLessonContent(topicCode),
    staleTime: Infinity,
    retry: false,
  });
  const segment = useSegment(code);
  const [downloaded, setDownloaded] = useState(false);
  // A try with no verdict (safeguarding, S22) starts the same try again from a fresh answer.
  const [restarts, setRestarts] = useState(0);

  // Open round 1 once the saved state is known (start_segment_round, D-54).
  const startedRef = useRef(false);
  const { ready, state, dispatch } = segment;
  useEffect(() => {
    if (ready && state.phase === 'before' && !startedRef.current) {
      startedRef.current = true;
      void dispatch({ type: 'started' }).catch((e: unknown) => console.warn('segment start failed', e));
    }
  }, [ready, state.phase, dispatch]);

  const retry = () => {
    setDownloaded(false);
    void mediaQuery.refetch();
    void contentQuery.refetch();
  };

  if ((mediaQuery.isError && !mediaQuery.isFetching) || (contentQuery.isError && !contentQuery.isFetching)) {
    console.warn('segment load failed', mediaQuery.error ?? contentQuery.error);
    return (
      <Screen>
        <CalmError message={COPY.topic.loadFailed} onRetry={retry} />
        <DevSignOut />
      </Screen>
    );
  }
  const media = mediaQuery.data;
  const content = contentQuery.data;
  if (!media || !content || !ready) {
    return (
      <Screen>
        <LoadingCalm />
      </Screen>
    );
  }
  if (media.kind === 'offline' || content.kind === 'offline') {
    return (
      <Screen>
        <CalmError message={COPY.offline} onRetry={retry} />
        <DevSignOut />
      </Screen>
    );
  }
  const seg = content.kind === 'ok' ? content.content.topic.segments[code] : undefined;
  if (media.kind === 'missing' || content.kind === 'missing' || !seg || seg.versions.length === 0) {
    return (
      <Screen>
        <Body>{COPY.segment.notReady}</Body>
        <DevSignOut />
      </Screen>
    );
  }
  if (!media.ready && !downloaded) {
    return (
      <Screen>
        <Heading>{media.media.title ?? topicCode}</Heading>
        <TopicDownload media={media.media} onReady={() => setDownloaded(true)} />
      </Screen>
    );
  }

  const plan = planTry(state, seg.versions, content.content.interests);
  // A new try (or round) is a new key, so the board and the answer start fresh.
  const tryKey = plan.kind === 'ended' ? 'ended' : `${state.round}-${plan.tryNumber}-${restarts}`;
  return (
    <SegmentTry
      key={tryKey}
      code={code}
      plan={plan}
      seg={seg}
      lesson={content.content}
      media={media.media}
      onMissing={retry}
      dispatch={dispatch}
      onRestart={() => setRestarts((n) => n + 1)}
    />
  );
}

function SegmentTry({
  code,
  plan,
  seg,
  lesson,
  media,
  onMissing,
  dispatch,
  onRestart,
}: {
  code: string;
  plan: TryPlan;
  seg: SegmentContent;
  lesson: LessonContent;
  media: TopicMedia;
  onMissing: () => void;
  dispatch: (event: EngineEvent) => Promise<TriesResult>;
  onRestart: () => void;
}) {
  const scroll = useBoardScroll();
  const [draft, onDraft] = useReducer(draftReducer, emptyDraft);
  const [answer, setAnswer] = useState<AnswerRecord | null>(null);

  const topic = lesson.topic;
  const shortTitle = topic.title.split(': ').pop() ?? topic.title;
  const breadcrumb = COPY.board.breadcrumb(topic.classLevel, topic.subject, shortTitle);
  const where = journey(topic.segmentCodes, code);
  const journeyLabel = where ? COPY.segment.part(where.position, where.total) : code;

  if (plan.kind === 'ended') {
    // S23 builds the end of a round (well reasoned, come back later, Relearn).
    return (
      <Screen>
        <BoardHeader breadcrumb={breadcrumb} title={seg.title} journey={journeyLabel} />
        <Body>{COPY.segment.endSoon}</Body>
        <PillButton
          variant="secondary"
          label={COPY.segment.backToTopic}
          onPress={() => router.replace({ pathname: '/topic/[id]', params: { id: topic.topicCode } })}
        />
        <DevSignOut />
      </Screen>
    );
  }

  const item = itemForTry(seg.checkItems, plan.tryNumber);
  const turn = item ? (
    answer ? (
      // S22: sure or not sure, "Why do you think so?", the check and the read-back.
      <WhyFlow
        item={item}
        answer={answer}
        segmentCode={code}
        tryNumber={plan.tryNumber}
        versionLabel={plan.kind === 'video' ? plan.label : null}
        dispatch={dispatch}
        onGrow={scroll.scrollToEnd}
        onContinue={onRestart}
      />
    ) : (
      <YourTurn
        question={item.question}
        tapOptions={item.tapOptions}
        draft={draft}
        onDraft={onDraft}
        onNext={() => setAnswer(toAnswerRecord(draft, Date.now()))}
      />
    )
  ) : (
    <Body>{COPY.segment.notReady}</Body>
  );

  if (plan.kind === 'workedExample') {
    // No unseen version left: the worked-example card instead of a video (S23 finishes the card).
    return (
      <Screen>
        <BoardHeader breadcrumb={breadcrumb} title={seg.title} journey={journeyLabel} />
        <Card>
          <Body muted>{COPY.segment.workedExample}</Body>
          <Body>{seg.workedExample ?? ''}</Body>
        </Card>
        {turn}
        <DevSignOut />
      </Screen>
    );
  }

  const version = media.versions.find((v) => v.segmentCode === code && v.label === plan.label);
  if (!version) {
    return (
      <Screen>
        <CalmError message={COPY.topic.videoMissing} onRetry={onMissing} />
        <DevSignOut />
      </Screen>
    );
  }
  return (
    <Screen onScroll={scroll.onScroll} scrollRef={scroll.scrollRef}>
      <VersionBoard
        topicCode={media.topicCode}
        version={version}
        breadcrumb={breadcrumb}
        title={seg.title}
        journey={journeyLabel}
        visible={scroll.visible}
        onBoardLayout={scroll.onBoardLayout}
        scrollToBoard={scroll.scrollToBoard}
        onEnded={scroll.scrollToEnd}
        onMissing={onMissing}
        after={<View style={styles.turn}>{turn}</View>}
      />
      <DevSignOut />
    </Screen>
  );
}

const styles = StyleSheet.create({
  turn: { alignSelf: 'stretch', gap: spacing.lg },
});
