import { useAudioPlayer } from 'expo-audio';
import { router, useNavigation, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { Card } from '@/components/common/Card';
import { EXAM_COPY } from '@/components/common/examCopy';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { MarkingStatusCard } from '@/components/exam/MarkingStatusCard';
import { PillButton } from '@/components/common/PillButton';
import { Body, Heading, Label } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { fonts, radius, spacing } from '@/components/common/theme';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { clearSavedExam, measureOffset, saveExam, type SavedExam } from '@/data/exam';
import { queueExamAnswer, queueExamSubmit, submitPending, syncExam } from '@/data/examQueue';
import { ANSWER_TEXT_MAX, reduceExam, sectionItems, unansweredCount, type ExamEvent, type ExamState } from '@/domain/examFlow';
import { anchorClock, phoneToServer, remaining, serverNowFrom, shouldAutoSubmit, type ServerClock } from '@/domain/examTimer';
import { makeStyles } from '@/components/common/useThemedStyles';

// Our own sound (docs/sounds.md), under 2 seconds.
const STOP_WORK = require('../../../assets/sounds/stop-work.wav') as number;
const TEXT_SAVE_MS = 800;
const PENDING_CHECK_MS = 10_000;

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const mono = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * The exam paper (runbook S29 items 3 to 10; FR-28, FR-29; D-67).
 * One question per screen, objective then theory, the timer always at the
 * top. Every answer is kept on the phone at once and queued to the server.
 * At zero: the stop-work sound, then the paper hands itself in. No feedback
 * of any kind until it is handed in. Leaving asks first: the time keeps running.
 */
export function ExamPaper({ exam, onDone }: { exam: SavedExam; onDone: () => void }) {
  const styles = useStyles();
  const [state, send] = useReducer((s: ExamState, e: ExamEvent) => reduceExam(s, e, exam.items), exam.state);
  const player = useAudioPlayer(STOP_WORK);
  const navigation = useNavigation();

  // The clock: server time from the uptime clock, so changing the phone clock changes nothing.
  const [firstAnchor] = useState(() => anchorClock(phoneToServer(Date.now(), exam.offsetMs), mono()));
  const anchor = useRef<ServerClock>(firstAnchor);
  const [left, setLeft] = useState(() => remaining(exam.startedAt, exam.durationSeconds, serverNowFrom(firstAnchor, mono())));
  useEffect(() => {
    let live = true;
    // Online, measure the offset again: the phone clock may have changed while the app was closed.
    void measureOffset().then((offset) => {
      if (live && offset !== null) anchor.current = anchorClock(phoneToServer(Date.now(), offset), mono());
    });
    const tick = setInterval(() => setLeft(remaining(exam.startedAt, exam.durationSeconds, serverNowFrom(anchor.current, mono()))), 500);
    return () => {
      live = false;
      clearInterval(tick);
    };
  }, [exam.startedAt, exam.durationSeconds]);

  // At zero: the sound, then hand in.
  useEffect(() => {
    if (!shouldAutoSubmit(left) || state.handIn !== 'none') return;
    try {
      player.seekTo(0);
      player.play();
    } catch {
      // No sound is never a reason not to hand in.
    }
    send({ type: 'timeUp' });
  }, [left, state.handIn, player]);

  // Kept on the phone at every change, so a closed app reopens here.
  useEffect(() => {
    void saveExam({ ...exam, state });
  }, [exam, state]);

  // Answers: a tap is queued at once; typing is queued once the pupil pauses.
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answersRef = useRef(state.answers);
  useEffect(() => {
    answersRef.current = state.answers;
  }, [state.answers]);

  // Handing in: queued, then sent; offline it waits and the pupil is told.
  useEffect(() => {
    if (state.handIn !== 'handingIn' && state.handIn !== 'savedOffline') return;
    let live = true;
    const check = async () => {
      await syncExam();
      const pending = await submitPending(exam.attemptId);
      if (!live) return;
      send(pending ? { type: 'savedOffline' } : { type: 'handedIn' });
    };
    // The last words typed (still waiting for the pause) go in before the paper.
    const flush = async () => {
      if (textTimer.current) clearTimeout(textTimer.current);
      for (const [itemId, a] of Object.entries(answersRef.current)) {
        if (a.kind === 'theory') await queueExamAnswer({ attemptId: exam.attemptId, itemId, option: null, text: a.text });
      }
      await queueExamSubmit(exam.attemptId, state.auto, phoneToServer(Date.now(), exam.offsetMs));
    };
    void (state.handIn === 'handingIn' ? flush().then(check) : check());
    const again = setInterval(() => void check(), PENDING_CHECK_MS);
    return () => {
      live = false;
      clearInterval(again);
    };
  }, [state.handIn, state.auto, exam.attemptId, exam.offsetMs]);

  useEffect(() => {
    if (state.handIn === 'handedIn') void clearSavedExam(exam.attemptId);
  }, [state.handIn, exam.attemptId]);

  // Leaving during the exam asks first (hardware back, gesture or header back).
  usePreventRemove(state.handIn === 'none', ({ data }) => {
    Alert.alert(EXAM_COPY.leave, undefined, [
      { text: EXAM_COPY.leaveNo, style: 'cancel' },
      { text: EXAM_COPY.leaveYes, onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const choose = (itemId: string, option: number) => {
    send({ type: 'choose', itemId, option });
    void queueExamAnswer({ attemptId: exam.attemptId, itemId, option, text: null }).then(() => syncExam());
  };
  const typeAnswer = useCallback(
    (itemId: string, text: string) => {
      send({ type: 'type', itemId, text });
      if (textTimer.current) clearTimeout(textTimer.current);
      textTimer.current = setTimeout(() => {
        void queueExamAnswer({ attemptId: exam.attemptId, itemId, option: null, text: text.slice(0, ANSWER_TEXT_MAX) }).then(() => syncExam());
      }, TEXT_SAVE_MS);
    },
    [exam.attemptId],
  );

  if (state.handIn !== 'none') {
    const message =
      state.handIn === 'handingIn'
        ? null
        : state.handIn === 'savedOffline'
          ? EXAM_COPY.savedOffline
          : state.auto
            ? EXAM_COPY.timeIsUp
            : EXAM_COPY.handedIn;
    return (
      <View style={styles.stack}>
        <Heading>{EXAM_COPY.title}</Heading>
        {message ? (
          <Card>
            <Body accessibilityLiveRegion="polite">{state.auto && state.handIn === 'savedOffline' ? `${EXAM_COPY.timeIsUp} ${message}` : message}</Body>
          </Card>
        ) : (
          <LoadingCalm label={EXAM_COPY.handingIn} />
        )}
        {state.handIn === 'handedIn' ? <MarkingStatusCard attemptId={exam.attemptId} /> : null}
        {state.handIn === 'handedIn' ? (
          <PillButton label={EXAM_COPY.seeResults} onPress={() => router.replace({ pathname: '/results/[id]', params: { id: exam.attemptId } })} />
        ) : null}
        {state.handIn === 'handedIn' ? <PillButton variant="secondary" label={EXAM_COPY.backToTopic} onPress={onDone} /> : null}
      </View>
    );
  }

  const items = sectionItems(exam.items, state.section);
  const item = items[state.index];
  const answer = item ? state.answers[item.id] : undefined;
  const isLast = state.index === items.length - 1;
  const hasTheory = state.section === 'objective' && sectionItems(exam.items, 'theory').length > 0;

  return (
    <View style={styles.stack}>
      <View style={styles.timerRow} accessibilityRole="timer" accessibilityLabel={`${EXAM_COPY.timeLeft} ${mmss(left)}`}>
        <Label>{EXAM_COPY.timeLeft}</Label>
        <Text style={styles.timer}>{mmss(left)}</Text>
      </View>
      <Label>{state.section === 'objective' ? EXAM_COPY.objective : EXAM_COPY.theory}</Label>

      <View style={styles.dots} accessibilityRole="tablist">
        {items.map((it, i) => {
          const done = state.answers[it.id] !== undefined;
          return (
            <Pressable
              key={it.id}
              accessibilityRole="tab"
              accessibilityLabel={EXAM_COPY.questionOf(i + 1, items.length)}
              accessibilityState={{ selected: i === state.index }}
              onPress={() => send({ type: 'jump', index: i })}
              style={[styles.dot, done && styles.dotDone, i === state.index && styles.dotHere]}
              hitSlop={4}
            >
              <Text style={[styles.dotText, done && styles.dotTextDone]}>{i + 1}</Text>
            </Pressable>
          );
        })}
      </View>

      {item ? (
        <Card style={styles.stack}>
          <Label>{`${EXAM_COPY.questionOf(state.index + 1, items.length)}  ·  ${EXAM_COPY.marks(item.marks)}`}</Label>
          <Body>{item.question}</Body>
          {item.kind === 'objective' ? (
            <View accessibilityRole="radiogroup" style={styles.stack}>
              {item.options.map((o, i) => (
                <ChoicePill
                  key={`${item.id}-${i}`}
                  kind="radio"
                  label={o}
                  selected={answer?.kind === 'objective' && answer.option === i}
                  onPress={() => choose(item.id, i)}
                />
              ))}
            </View>
          ) : (
            <TextField
              key={item.id}
              accessibilityLabel={EXAM_COPY.typeHint}
              placeholder={EXAM_COPY.typeHint}
              value={answer?.kind === 'theory' ? answer.text : ''}
              onChangeText={(t) => typeAnswer(item.id, t)}
              multiline
              maxLength={ANSWER_TEXT_MAX}
            />
          )}
        </Card>
      ) : null}

      <View style={styles.row}>
        <PillButton variant="secondary" label={EXAM_COPY.previous} onPress={() => send({ type: 'previous' })} disabled={state.index === 0} />
        <PillButton variant="secondary" label={EXAM_COPY.next} onPress={() => send({ type: 'next' })} disabled={isLast} />
      </View>

      {state.confirm === 'theory' ? (
        <Card style={styles.stack}>
          <Body accessibilityLiveRegion="polite">{EXAM_COPY.toTheoryNote}</Body>
          <View style={styles.row}>
            <PillButton label={EXAM_COPY.goOn} onPress={() => send({ type: 'goTheory' })} />
            <PillButton variant="secondary" label={EXAM_COPY.stay} onPress={() => send({ type: 'cancel' })} />
          </View>
        </Card>
      ) : state.confirm === 'handIn' ? (
        <Card style={styles.stack}>
          <Body accessibilityLiveRegion="polite">{EXAM_COPY.confirmHandIn(unansweredCount(exam.items, state.answers))}</Body>
          <View style={styles.row}>
            <PillButton label={EXAM_COPY.handInNow} onPress={() => send({ type: 'handIn' })} />
            <PillButton variant="secondary" label={EXAM_COPY.keepWorking} onPress={() => send({ type: 'cancel' })} />
          </View>
        </Card>
      ) : hasTheory ? (
        <PillButton label={EXAM_COPY.toTheory} onPress={() => send({ type: 'askTheory' })} />
      ) : (
        <PillButton label={EXAM_COPY.handIn} onPress={() => send({ type: 'askHandIn' })} />
      )}
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  stack: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  timerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  // Calm: ink, never a colour change, never flashing.
  timer: { fontFamily: fonts.label, fontSize: 22, color: look.c.text },
  dots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  dot: {
    minWidth: 32,
    height: 32,
    ...look.secondaryButton,
    borderRadius: radius.pill,
    borderWidth: Math.max(1, look.secondaryButton.borderWidth),
    borderColor: look.c.line,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  // Answered, not right or wrong: the same ink for every answered question.
  dotDone: { borderColor: look.c.textSoft },
  dotHere: { borderColor: look.c.text, borderWidth: 2 },
  dotText: { fontFamily: fonts.label, fontSize: 13, color: look.c.textSoft },
  dotTextDone: { color: look.c.text },
}));
