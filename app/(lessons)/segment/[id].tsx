import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef, useState, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import { DevSignOut } from '@/components/auth/DevSignOut';
import { BoardHeader } from '@/components/board/BoardHeader';
import { TopicDownload } from '@/components/board/TopicDownload';
import { useBoardScroll } from '@/components/board/useBoardScroll';
import { VersionBoard } from '@/components/board/VersionBoard';
import { CalmError } from '@/components/common/CalmError';
import { COPY } from '@/components/common/copy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { OutcomeCard } from '@/components/lesson/OutcomeCard';
import { WhyFlow } from '@/components/lesson/WhyFlow';
import { WorkedExampleCard } from '@/components/lesson/WorkedExampleCard';
import { setMeterTopic } from '@/data/dataMeter';
import { YourTurn } from '@/components/lesson/YourTurn';
import { loadLessonContent, type LessonContent, type SegmentContent } from '@/data/segmentContent';
import type { EngineEvent } from '@/data/segmentEngine';
import { fetchLastSeen } from '@/data/segmentRepo';
import { MATERIALS_TOPIC } from '@/data/segments';
import { loadTopicForPlay } from '@/data/topicMedia';
import { useSegment } from '@/data/useSegment';
import { nextPart, outcomeOf, returnOnOpen } from '@/domain/outcome';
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
import type { SegmentState, TriesResult } from '@/domain/tries';
import type { TopicMedia } from '@/domain/videoPlan';

// Dev builds only (S24, D-59): loaded only when __DEV__ is true, so Metro leaves
// it out of preview and production bundles (npm run check:stripped).
const ForceVerdictPanel: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('@/components/dev/ForceVerdictPanel') as typeof import('@/components/dev/ForceVerdictPanel')).ForceVerdictPanel
  : null;

/**
 * Segment screen (runbook S21 to S23; FR-14 to FR-26a). The id is the segment
 * code; `topic` is the topic code (Materials when missing); `from=recommended`
 * when opened from Home's Recommended. One scrolling screen: header, the
 * board with the version routing.ts chose (or the worked-example card), then
 * "Your turn", then the S22 steps. After each judged try (S23): the next try
 * under "Let's look at it another way.", or the end of the round with "Next
 * part" and "Relearn".
 */
export default function Segment() {
  const params = useLocalSearchParams<{ id: string; topic?: string; from?: string }>();
  const code = String(params.id ?? '');
  const topicCode = String(params.topic ?? MATERIALS_TOPIC);
  useEffect(() => setMeterTopic(topicCode), [topicCode]);
  const fromRecommended = params.from === 'recommended';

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
  // When each version was last seen, for Relearn (D-55(4)). Never fails: {} when offline.
  const lastSeenQuery = useQuery({
    queryKey: ['lastSeen', code],
    queryFn: () => fetchLastSeen(code),
    staleTime: Infinity,
    retry: false,
  });
  const segment = useSegment(code);
  // Versions shown in this visit: newer than anything the server has yet.
  const [seenNow, setSeenNow] = useState<Record<string, number>>({});
  const [downloaded, setDownloaded] = useState(false);
  // A try with no verdict (safeguarding, S22) starts the same try again from a fresh answer.
  const [restarts, setRestarts] = useState(0);

  // Open round 1 once the saved state is known (start_segment_round, D-54).
  const startedRef = useRef(false);
  const { ready, state, dispatch: send } = segment;
  useEffect(() => {
    if (ready && state.phase === 'before' && !startedRef.current) {
      startedRef.current = true;
      void send({ type: 'started' }).catch((e: unknown) => console.warn('segment start failed', e));
    }
  }, [ready, state.phase, send]);

  const dispatch = useCallback(
    (event: EngineEvent) => {
      const label = event.type === 'attemptJudged' ? event.attempt.version_label : null;
      if (label) setSeenNow((seen) => ({ ...seen, [label]: Date.now() }));
      return send(event);
    },
    [send],
  );

  // Opened from Recommended: a fresh 3 tries at once (FR-26), once per visit.
  const [returnTried, setReturnTried] = useState(false);
  const returning = ready && !returnTried && returnOnOpen(state, fromRecommended);
  useEffect(() => {
    if (!returning) return;
    void send({ type: 'returnedLater' })
      .catch((e: unknown) => console.warn('segment return failed', e))
      .finally(() => setReturnTried(true));
  }, [returning, send]);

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
  // Last-seen times only matter for try 1 of a later round (Relearn, a return); never wait otherwise.
  const needsLastSeen = state.phase === 'trying' && state.round > 1 && state.triesUsed === 0;
  if (!media || !content || !ready || (needsLastSeen && lastSeenQuery.isPending) || returning) {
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

  const lastSeen = { ...(lastSeenQuery.data ?? {}), ...seenNow };
  const plan = planTry(state, seg.versions, content.content.interests, lastSeen);
  // A new try (or round) is a new key, so the board and the answer start fresh.
  const tryKey = plan.kind === 'ended' ? `ended-${state.round}` : `${state.round}-${plan.tryNumber}-${restarts}`;
  return (
    <SegmentTry
      key={tryKey}
      code={code}
      plan={plan}
      seg={seg}
      lesson={content.content}
      media={media.media}
      state={state}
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
  state,
  onMissing,
  dispatch,
  onRestart,
}: {
  code: string;
  plan: TryPlan;
  seg: SegmentContent;
  lesson: LessonContent;
  media: TopicMedia;
  state: SegmentState;
  onMissing: () => void;
  dispatch: (event: EngineEvent) => Promise<TriesResult>;
  onRestart: () => void;
}) {
  const scroll = useBoardScroll();
  const [draft, onDraft] = useReducer(draftReducer, emptyDraft);
  const [answer, setAnswer] = useState<AnswerRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const topic = lesson.topic;
  const shortTitle = topic.title.split(': ').pop() ?? topic.title;
  const breadcrumb = COPY.board.breadcrumb(topic.classLevel, topic.subject, shortTitle);
  const where = journey(topic.segmentCodes, code);
  const journeyLabel = where ? COPY.segment.part(where.position, where.total) : code;

  if (plan.kind === 'ended') {
    const end = outcomeOf(state, plan);
    const kind = end.kind === 'complete' ? 'complete' : 'comeBack';
    const reasoning = end.kind === 'complete' ? (itemForTry(seg.checkItems, end.tryNumber)?.referenceReasoning ?? '') : '';
    // "Next part": the way forward is saved (the reducer already raised the stalled
    // flag and Recommended), then the next segment, or the exam after the last one.
    const goNext = async () => {
      setBusy(true);
      if (state.phase === 'ended') {
        await dispatch({ type: 'movedOn' }).catch((e: unknown) => console.warn('move on failed', e));
      }
      const next = nextPart(topic.segmentCodes, code);
      if (next.kind === 'segment') {
        router.replace({ pathname: '/segment/[id]', params: { id: next.code, topic: topic.topicCode } });
      } else if (next.kind === 'exam') {
        router.replace({ pathname: '/exam/[id]', params: { id: topic.topicCode } });
      } else {
        router.replace({ pathname: '/topic/[id]', params: { id: topic.topicCode } });
      }
    };
    // "Relearn" (D-48): the same segment as a fresh round of 3 tries. Status never goes down.
    const relearn = () => {
      setBusy(true);
      void dispatch({ type: 'returnedLater' })
        .catch((e: unknown) => console.warn('relearn failed', e))
        .finally(() => setBusy(false));
    };
    return (
      <Screen>
        <BoardHeader breadcrumb={breadcrumb} title={seg.title} journey={journeyLabel} />
        <OutcomeCard kind={kind} reasoning={reasoning} busy={busy} onNext={() => void goNext()} onRelearn={relearn} />
        <DevSignOut />
      </Screen>
    );
  }

  // Try 2 or 3 after a failed try (FR-20). Never a verdict, never red.
  const anotherWay =
    outcomeOf(state, plan).kind === 'anotherWay' ? <Body accessibilityLiveRegion="polite">{COPY.segment.anotherWay}</Body> : null;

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
        tapOnly={item.tapOnly}
        photo={{ segmentCode: code, questionId: item.id }}
        draft={draft}
        onDraft={onDraft}
        onNext={() => setAnswer(toAnswerRecord(draft, Date.now()))}
      />
    )
  ) : (
    <Body>{COPY.segment.notReady}</Body>
  );

  if (plan.kind === 'workedExample') {
    // No unseen version left: the worked-example card instead of a video (FR-20).
    return (
      <Screen>
        <BoardHeader breadcrumb={breadcrumb} title={seg.title} journey={journeyLabel} />
        {anotherWay}
        <WorkedExampleCard example={seg.workedExample} topicCode={topic.topicCode} segmentCode={code} />
        {turn}
        {ForceVerdictPanel ? <ForceVerdictPanel /> : null}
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
      {anotherWay}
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
      {ForceVerdictPanel ? <ForceVerdictPanel /> : null}
      <DevSignOut />
    </Screen>
  );
}

const styles = StyleSheet.create({
  turn: { alignSelf: 'stretch', gap: spacing.lg },
});
