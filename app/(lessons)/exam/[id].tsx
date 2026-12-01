import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DevSignOut } from '@/components/auth/DevSignOut';
import { Card } from '@/components/common/Card';
import { CalmError } from '@/components/common/CalmError';
import { COPY } from '@/components/common/copy';
import { EXAM_COPY } from '@/components/common/examCopy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Screen } from '@/components/common/Screen';
import { Body, Heading, Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import { ExamPaper } from '@/components/exam/ExamPaper';
import {
  dropReservation,
  fetchExamItems,
  loadExamOutline,
  loadSavedExam,
  saveExam,
  startExam,
  startExamOffline,
  type ExamOutline,
  type SavedExam,
} from '@/data/exam';
import { setMeterTopic } from '@/data/dataMeter';
import { queueExamStart, syncExam } from '@/data/examQueue';
import { useHome } from '@/data/home';
import { initialExam } from '@/domain/examFlow';
import { examUnlocked } from '@/domain/examUnlock';

/**
 * The topic exam (runbook S29; FR-27 to FR-29; D-67). The id is the topic
 * code. An exam already on this phone opens where it was (time keeps
 * running while the app is closed). Otherwise, once every part is complete or
 * moved on: the rules card and "Start exam". The server picks the paper,
 * keeps the start time and gives the questions without the key.
 *
 * S38 (D-76): with no network, the paper reserved while online opens on the
 * phone clock, and the server hears of it when the network returns.
 */
export default function Exam() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const code = String(id ?? '');
  const home = useHome();
  const [saved, setSaved] = useState<SavedExam | null | undefined>(undefined);
  const [outline, setOutline] = useState<ExamOutline | null | undefined>(undefined);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'offline' | 'locked' | 'anotherOpen'>('idle');
  useEffect(() => setMeterTopic(code), [code]);

  useEffect(() => {
    void loadSavedExam().then((s) => setSaved(s && s.topicCode === code ? s : null));
  }, [code]);

  const unlocked = useMemo(() => {
    if (home.kind !== 'ready') return null;
    const topic = home.input.topics.find((t) => t.code === code);
    return topic ? examUnlocked(topic.segments, home.input.segmentStatus) : false;
  }, [home, code]);

  useEffect(() => {
    if (saved === null && unlocked) void loadExamOutline(code).then(setOutline);
  }, [saved, unlocked, code]);

  const start = async () => {
    setPhase('starting');
    const r = await startExam(code);
    if (r.kind === 'offline') {
      const off = await startExamOffline(code);
      if (!off) {
        setPhase('offline');
        return;
      }
      await queueExamStart({ attemptId: off.exam.attemptId, reservationId: off.reservationId, startedAt: off.exam.startedAt });
      void syncExam();
      setSaved(off.exam);
      setPhase('idle');
      return;
    }
    if (r.kind !== 'ok') {
      setPhase(r.kind);
      return;
    }
    await dropReservation(code);
    const items = await fetchExamItems(r.exam.attemptId);
    if (!items) {
      setPhase('offline');
      return;
    }
    const exam: SavedExam = { ...r.exam, items, state: initialExam(items) };
    // On the phone before the first question shows, so closing the app never loses the paper.
    await saveExam(exam);
    setSaved(exam);
    setPhase('idle');
  };

  const back = () => router.replace({ pathname: '/topic/[id]', params: { id: code } });

  if (saved) {
    return (
      <Screen>
        <ExamPaper exam={saved} onDone={back} />
      </Screen>
    );
  }
  if (saved === undefined || unlocked === null || phase === 'starting') {
    return (
      <Screen>
        <LoadingCalm label={phase === 'starting' ? EXAM_COPY.starting : undefined} />
      </Screen>
    );
  }
  if (!unlocked || phase === 'locked') {
    return (
      <Screen>
        <Heading>{EXAM_COPY.title}</Heading>
        <Body>{EXAM_COPY.notOpen}</Body>
        <PillButton variant="secondary" label={EXAM_COPY.backToTopic} onPress={back} />
      </Screen>
    );
  }
  if (phase === 'anotherOpen') {
    return (
      <Screen>
        <Heading>{EXAM_COPY.title}</Heading>
        <Body>{EXAM_COPY.anotherOpen}</Body>
        <PillButton variant="secondary" label={EXAM_COPY.backToTopic} onPress={back} />
      </Screen>
    );
  }
  if (phase === 'offline' || outline === null) {
    return (
      <Screen>
        <CalmError
          message={COPY.offline}
          onRetry={() => {
            setPhase('idle');
            setOutline(undefined);
            void loadExamOutline(code).then(setOutline);
          }}
        />
        <DevSignOut />
      </Screen>
    );
  }
  if (outline === undefined) {
    return (
      <Screen>
        <LoadingCalm />
      </Screen>
    );
  }
  return (
    <Screen>
      <Heading>{EXAM_COPY.title}</Heading>
      <Body>{EXAM_COPY.unlocked}</Body>
      <Card style={styles.stack}>
        <Label>{EXAM_COPY.rules.heading}</Label>
        <Body>{EXAM_COPY.rules.sections(outline.objective, outline.theory)}</Body>
        <Body>{EXAM_COPY.rules.time(outline.minutes)}</Body>
        <Body>{EXAM_COPY.rules.move}</Body>
        <Body>{EXAM_COPY.rules.results}</Body>
        <Body>{EXAM_COPY.rules.timeUp}</Body>
      </Card>
      <View style={styles.stack}>
        <PillButton label={EXAM_COPY.start} onPress={() => void start()} />
      </View>
      <DevSignOut />
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
});
