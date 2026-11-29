import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useReducer, useRef, useState } from 'react';
import { StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { Card } from '@/components/common/Card';
import { CalmError } from '@/components/common/CalmError';
import { COPY } from '@/components/common/copy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { MASTERY_COPY } from '@/components/common/masteryCopy';
import { PillButton } from '@/components/common/PillButton';
import { RECHECK_COPY } from '@/components/common/recheckCopy';
import { Screen } from '@/components/common/Screen';
import { Heading, Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { WhyFlow } from '@/components/lesson/WhyFlow';
import { YourTurn } from '@/components/lesson/YourTurn';
import { clearRecheckSnooze, fetchRecheckItems, markRecheckFinished, queueRecheckAnswer, snoozeRecheck } from '@/data/recheck';
import { toCheckItem, type RecheckItem } from '@/data/recheckData';
import type { EngineEvent } from '@/data/segmentEngine';
import { recheckOutcome, type RecheckAnswer } from '@/domain/mastery';
import { draftReducer, emptyDraft, toAnswerRecord, type AnswerRecord } from '@/domain/segmentScreen';

type Stage = { kind: 'intro' } | { kind: 'item'; index: number; round: number } | { kind: 'end'; passed: boolean };

/**
 * The spaced re-check (runbook S33; FR-35; specs/framework.md stage 8; D-71).
 * The id is the topic code; due names the sitting (its recheck_due_at).
 *
 * Intro with "Start" and "Later today" (asked again after 4 hours). Then the 3
 * items, each with the segment loop's answer input: the answer, sure or not
 * sure, "Why do you think so?", ai-check with every fallback, and the
 * read-back shown with no edit. Answers are kept on the phone and sent to
 * save-recheck, which decides on the server; the end line comes from the same
 * rule on the phone, so it shows with no network. No score, nothing red.
 */
export default function Recheck() {
  const params = useLocalSearchParams<{ id: string; due?: string; title?: string }>();
  const topicCode = String(params.id ?? '');
  const dueAt = String(params.due ?? '');
  const name = MASTERY_COPY.shortName(String(params.title ?? ''));
  const query = useQuery({ queryKey: ['recheckItems', topicCode], queryFn: () => fetchRecheckItems(topicCode), retry: false });
  const [stage, setStage] = useState<Stage>({ kind: 'intro' });
  const answers = useRef<RecheckAnswer[]>([]);

  const later = () => {
    void snoozeRecheck(topicCode).finally(() => router.replace('/home'));
  };
  const back = () => router.replace('/home');

  if (query.isPending) {
    return (
      <Screen>
        <LoadingCalm />
      </Screen>
    );
  }
  const items = query.data ?? [];
  if (items.length === 0) {
    return (
      <Screen>
        <CalmError message={COPY.offline} onRetry={() => void query.refetch()} />
        <PillButton variant="secondary" label={RECHECK_COPY.later} onPress={later} />
      </Screen>
    );
  }

  if (stage.kind === 'intro') {
    return (
      <Screen>
        <View style={styles.stack}>
          <Heading>{RECHECK_COPY.intro(name)}</Heading>
          <PillButton label={RECHECK_COPY.start} onPress={() => setStage({ kind: 'item', index: 0, round: 0 })} />
          <PillButton variant="secondary" label={RECHECK_COPY.later} onPress={later} />
        </View>
      </Screen>
    );
  }

  if (stage.kind === 'end') {
    return (
      <Screen>
        <View style={styles.stack}>
          <Heading accessibilityLiveRegion="polite">{stage.passed ? RECHECK_COPY.passed : RECHECK_COPY.missed}</Heading>
          <PillButton label={RECHECK_COPY.back} onPress={back} />
        </View>
      </Screen>
    );
  }

  const item = items[stage.index]!;
  const finishItem = (a: RecheckAnswer) => {
    answers.current = [...answers.current, a];
    const next = stage.index + 1;
    if (next < items.length) {
      setStage({ kind: 'item', index: next, round: 0 });
      return;
    }
    const outcome = recheckOutcome(answers.current);
    void clearRecheckSnooze(topicCode);
    if (dueAt) void markRecheckFinished(topicCode, dueAt);
    setStage({ kind: 'end', passed: outcome.passed });
  };

  return (
    <RecheckItemView
      // A fresh view per item, and per safeguarding re-ask.
      key={`${item.id}-${stage.round}`}
      item={item}
      position={stage.index + 1}
      total={items.length}
      topicCode={topicCode}
      onDone={finishItem}
      onAskAgain={() => setStage({ ...stage, round: stage.round + 1 })}
    />
  );
}

function RecheckItemView({
  item,
  position,
  total,
  topicCode,
  onDone,
  onAskAgain,
}: {
  item: RecheckItem;
  position: number;
  total: number;
  topicCode: string;
  onDone: (a: RecheckAnswer) => void;
  onAskAgain: () => void;
}) {
  const [draft, onDraft] = useReducer(draftReducer, emptyDraft);
  const [answer, setAnswer] = useState<AnswerRecord | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const checkItem = toCheckItem(item);

  // The same event the segment engine takes. A judged answer is queued for save-recheck;
  // an unjudged one (safeguarding) is not saved, and the same item is asked again.
  const dispatch = async (event: EngineEvent): Promise<{ ok: true } | { ok: false; reason: string }> => {
    if (event.type !== 'attemptJudged') return { ok: true };
    const a = event.attempt;
    await queueRecheckAnswer(item.segmentCode, {
      answer_id: a.attempt_id,
      topic_code: topicCode,
      item_id: item.id,
      answer_text: a.answer_text,
      answer_mode: a.answer_mode,
      reason_text: a.reason_text,
      reason_mode: a.reason_mode,
      sure: a.sure,
      time_taken_ms: a.time_taken_ms,
      read_back_confirmed: a.read_back_confirmed,
      tap_answer: a.tap_answer,
      tap_reason: a.tap_reason,
      client_created_at: a.client_created_at,
    });
    onDone({ segmentCode: item.segmentCode, answerCorrect: event.answerCorrect, reasoningSound: event.reasoningSound });
    return { ok: true };
  };

  return (
    <Screen scrollRef={scroll}>
      <View style={styles.stack}>
        <Label>{RECHECK_COPY.progress(position, total)}</Label>
        {answer ? (
          <WhyFlow
            item={checkItem}
            answer={answer}
            segmentCode={item.segmentCode}
            tryNumber={1}
            versionLabel={null}
            dispatch={dispatch}
            onGrow={() => scroll.current?.scrollToEnd({ animated: true })}
            onContinue={onAskAgain}
            recheck
          />
        ) : (
          <Card>
            <YourTurn
              question={item.question}
              tapOptions={item.tapOptions}
              draft={draft}
              onDraft={onDraft}
              onNext={() => setAnswer(toAnswerRecord(draft, Date.now()))}
            />
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
});
