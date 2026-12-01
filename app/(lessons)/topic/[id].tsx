import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { DevSignOut } from '@/components/auth/DevSignOut';
import { TopicDownload } from '@/components/board/TopicDownload';
import { useBoardScroll } from '@/components/board/useBoardScroll';
import { VersionBoard } from '@/components/board/VersionBoard';
import { CalmError } from '@/components/common/CalmError';
import { COPY } from '@/components/common/copy';
import { EXAM_COPY } from '@/components/common/examCopy';
import { PillButton } from '@/components/common/PillButton';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { Screen } from '@/components/common/Screen';
import { Body, Heading } from '@/components/common/Text';
import { OverviewQuestions, type OverviewAnswers } from '@/components/lesson/OverviewQuestions';
import { PartsList } from '@/components/lesson/PartsList';
import { useHome } from '@/data/home';
import { setMeterTopic } from '@/data/dataMeter';
import { queueOverview } from '@/data/overviewQueue';
import { prepareTopicOffline } from '@/data/topicPack';
import { fetchLatestAttempt } from '@/data/results';
import { examUnlocked } from '@/domain/examUnlock';
import { topicParts } from '@/domain/outcome';
import { loadTopicForPlay } from '@/data/topicMedia';
import type { TopicMedia } from '@/domain/videoPlan';

/**
 * Topic screen (runbook S16). The id is the topic code (D-44). First visit:
 * "Download this topic". Once the topic is on the phone: the overview board.
 * Under the board, after the video: the overview questions (S17). Below
 * that, each part with its quiet status (S23), from the Home data.
 */
export default function Topic() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const code = String(id ?? '');
  const query = useQuery({ queryKey: ['topicMedia', code], queryFn: () => loadTopicForPlay(code), staleTime: Infinity, retry: false });
  const [downloaded, setDownloaded] = useState(false);
  const state = query.data ?? { kind: 'loading' as const };
  const load = () => void query.refetch();
  const onPhone = state.kind === 'ok' && (state.ready || downloaded);
  useEffect(() => setMeterTopic(code), [code]);
  // S38: on each visit, bring the phone copy of the content and the next exam paper up to date (quietly; offline it keeps what it has).
  useEffect(() => {
    if (onPhone) void prepareTopicOffline(code);
  }, [onPhone, code]);
  const missing = () => {
    setDownloaded(false);
    load();
  };

  // A failed load shows a calm retry, never an endless loading screen.
  if (query.isError && !query.isFetching) {
    console.warn('topic load failed', query.error);
    return (
      <Screen>
        <CalmError message={COPY.topic.loadFailed} onRetry={load} />
        <DevSignOut />
      </Screen>
    );
  }
  if (state.kind === 'loading') {
    return (
      <Screen>
        <LoadingCalm />
      </Screen>
    );
  }
  if (state.kind !== 'ok') {
    return (
      <Screen>
        {state.kind === 'offline' ? (
          <CalmError message={COPY.offline} onRetry={load} />
        ) : (
          <Body>{COPY.topic.notFound}</Body>
        )}
        <DevSignOut />
      </Screen>
    );
  }
  if (!state.ready && !downloaded) {
    return (
      <Screen>
        <Heading>{state.media.title ?? code}</Heading>
        <TopicDownload media={state.media} onReady={() => setDownloaded(true)} />
      </Screen>
    );
  }
  return <OverviewBoard media={state.media} onMissing={missing} />;
}

function OverviewBoard({ media, onMissing }: { media: TopicMedia; onMissing: () => void }) {
  const scroll = useBoardScroll();
  const overview = media.versions.find((v) => v.segmentCode === 'OV');
  const title = media.title ?? media.topicCode;
  const shortTitle = title.split(': ').pop() ?? title;
  // Kept here, not in the questions, so "Watch again" keeps what the pupil typed.
  const [answers, setAnswers] = useState<OverviewAnswers>({ summary: '', confusing: '' });
  const [sent, setSent] = useState(false);
  // The answer is safe on the phone before the thanks shows; sending happens later (FR-13).
  const finish = (a: OverviewAnswers) => {
    void queueOverview(media.topicCode, a.summary, a.confusing)
      .catch((e: unknown) => console.warn('queueOverview failed', e))
      .finally(() => setSent(true));
  };
  const firstSegment = media.versions.find((v) => v.segmentCode !== 'OV')?.segmentCode ?? '1A';
  const home = useHome();
  // S31: the latest handed-in paper, for "Your exam results". Offline it is simply not shown.
  const latest = useQuery({ queryKey: ['latestExam', media.topicCode], queryFn: () => fetchLatestAttempt(media.topicCode), retry: false });
  const latestAttempt = latest.data ?? null;
  const { parts, examOpen } = useMemo(() => {
    if (home.kind !== 'ready') return { parts: [], examOpen: false };
    const topic = home.input.topics.find((t) => t.code === media.topicCode);
    return topic
      ? { parts: topicParts(topic, home.input.segmentStatus), examOpen: examUnlocked(topic.segments, home.input.segmentStatus) }
      : { parts: [], examOpen: false };
  }, [home, media.topicCode]);
  const openPart = (segmentCode: string) =>
    router.push({ pathname: '/segment/[id]', params: { id: segmentCode, topic: media.topicCode } });
  return (
    <Screen onScroll={scroll.onScroll} scrollRef={scroll.scrollRef}>
      {overview ? (
        <VersionBoard
          topicCode={media.topicCode}
          version={overview}
          breadcrumb={COPY.board.breadcrumb(media.classLevel ?? '', media.subject ?? '', shortTitle)}
          title={title}
          journey={COPY.topic.overview}
          visible={scroll.visible}
          onBoardLayout={scroll.onBoardLayout}
          scrollToBoard={scroll.scrollToBoard}
          onEnded={scroll.scrollToEnd}
          onMissing={onMissing}
          after={
            <OverviewQuestions
              answers={answers}
              onChange={setAnswers}
              sent={sent}
              onSend={() => finish(answers)}
              onSkip={() => finish({ summary: '', confusing: '' })}
              onNext={() => router.push({ pathname: '/segment/[id]', params: { id: firstSegment, topic: media.topicCode } })}
            />
          }
        />
      ) : (
        <Body>{COPY.topic.notFound}</Body>
      )}
      <PartsList parts={parts} onOpen={openPart} />
      {/* S29 (FR-27): once every part is complete or moved on. */}
      {examOpen ? (
        <PillButton label={EXAM_COPY.takeExam} onPress={() => router.push({ pathname: '/exam/[id]', params: { id: media.topicCode } })} />
      ) : null}
      {/* S31: the latest handed-in paper, if any. */}
      {latestAttempt ? (
        <PillButton variant="secondary" label={EXAM_COPY.yourResults} onPress={() => router.push({ pathname: '/results/[id]', params: { id: latestAttempt } })} />
      ) : null}
      <DevSignOut />
    </Screen>
  );
}
