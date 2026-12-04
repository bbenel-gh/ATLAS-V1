import { randomUUID } from 'expo-crypto';
import { useEffect, useReducer, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Card } from '@/components/common/Card';
import { LoadingCalm } from '@/components/common/LoadingCalm';
import { PillButton } from '@/components/common/PillButton';
import { Body, Label } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { spacing } from '@/components/common/theme';
import { useReducedMotion } from '@/components/common/useReducedMotion';
import { WHY_COPY } from '@/components/common/whyCopy';
import { PhotoAnswer } from '@/components/lesson/PhotoAnswer';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { requestCheck } from '@/data/aiCheck';
import { queueCheckForRecord } from '@/data/checkQueue';
import { takeForce } from '@/data/devFlags';
import type { SegmentCheckItem } from '@/data/segmentContent';
import type { AttemptRecord, EngineEvent } from '@/data/segmentEngine';
import type { CheckResult } from '@/domain/aiSchemas';
import { CHECK_TEXT_MAX } from '@/domain/check';
import type { AnswerRecord } from '@/domain/segmentScreen';
import { finalVerdict, twoTapCheck } from '@/domain/tieBreak';
import { canFinishPick, canSubmit, initialWhy, reasonOf, reduceWhy, type WhyState, type WhyStep } from '@/domain/whyFlow';

/**
 * After "Next" on the segment screen (runbook S22; FR-15 to FR-18, FR-22;
 * CLAUDE.md rules 3, 5, 7, 14). The steps live in src/domain/whyFlow.ts, the
 * verdict in src/domain/tieBreak.ts (the server's rule, D-29, D-56).
 *
 * Sure or not sure, then "Why do you think so?", then the check: two taps on
 * the phone, otherwise ai-check (20 s, else tap options). The read-back can be
 * corrected once. A judged attempt goes to the tries reducer and is saved; the
 * segment screen then shows the next try or the end (S23). Safeguarding: the
 * neutral line only, no try used, and onContinue asks the same question again.
 * Nothing here says right or wrong, and nothing is red.
 */
export function WhyFlow({
  item,
  answer,
  segmentCode,
  tryNumber,
  versionLabel,
  dispatch,
  onGrow,
  onContinue,
  onStep,
  recheck = false,
}: {
  item: SegmentCheckItem;
  answer: AnswerRecord;
  segmentCode: string;
  tryNumber: number;
  /** null for a worked-example try. */
  versionLabel: string | null;
  /** The segment engine, or the re-check screen (S33), which takes the same event. */
  dispatch: (event: EngineEvent) => Promise<{ ok: true } | { ok: false; reason: string }>;
  /** A new step appeared below: scroll it into view. */
  onGrow: () => void;
  /** After the safeguarding line: the same try starts again. */
  onContinue: () => void;
  /** D-82: each step and the latest check result, so the screen knows when the reason is sent. */
  onStep?: (step: WhyStep, check: CheckResult | null) => void;
  /** S33 (D-71): a re-check item. ai-check is told so, and the read-back has no "Not quite". */
  recheck?: boolean;
}) {
  const [s, send] = useReducer(reduceWhy, undefined, () => initialWhy(randomUUID(), answer.answer_mode, { readBackEdit: !recheck }));
  const reduceMotion = useReducedMotion();
  const fade = reduceMotion ? undefined : FadeIn.duration(300);

  // The check, once per entry into "checking" (the first check, then at most one re-check).
  const checkedRound = useRef<string | null>(null);
  useEffect(() => {
    if (s.step !== 'checking') return;
    const key = s.edited ? 'second' : 'first';
    if (checkedRound.current === key) return;
    checkedRound.current = key;
    const reason = reasonOf(s);
    if (!reason) return;
    // Dev builds only (S24): a forced verdict skips the AI and the two-tap shortcut.
    const force = __DEV__ ? takeForce() : null;
    const local = force ? null : twoTapCheck(item, answer.answer_text, answer.answer_mode, reason.text, reason.mode);
    if (local) {
      send({ type: 'checked', result: local });
      return;
    }
    let live = true;
    void requestCheck({
      attemptId: s.attemptId,
      segmentCode,
      tryNumber,
      questionId: item.id,
      answerText: answer.answer_text,
      answerMode: answer.answer_mode,
      reasonText: reason.text,
      reasonMode: reason.mode,
      recheck,
    }, force).then((outcome) => {
      // S27 (D-65): typed words that could not be checked are kept and checked later, for the
      // record and for safeguarding. Kept even if the screen has moved on.
      if (!('ok' in outcome)) {
        void queueCheckForRecord({
          attemptId: s.attemptId,
          segmentCode,
          tryNumber,
          questionId: item.id,
          answerText: answer.answer_text,
          answerMode: answer.answer_mode,
          reasonText: reason.text,
          reasonMode: reason.mode,
          recheck,
        });
      }
      if (!live) return;
      // A fresh attempt id, so a late AI result can never overrule the pupil's taps (D-56).
      send(
        'ok' in outcome
          ? { type: 'checked', result: outcome.result }
          : { type: 'fallback', attemptId: randomUUID(), capped: outcome.capped === true },
      );
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on entering the step only
  }, [s.step, s.edited]);

  // Save once at the end: a verdict for the tries reducer, or no verdict (no try used).
  const saved = useRef(false);
  useEffect(() => {
    if ((s.step !== 'done' && s.step !== 'safeguarding') || saved.current) return;
    saved.current = true;
    const event = toEngineEvent(s, item, answer, segmentCode, versionLabel);
    void dispatch(event)
      .then((r) => {
        if (!r.ok) console.warn('attempt not applied', r.reason);
        // Unjudged without safeguarding (not expected): start the same try again, never trap the pupil.
        if (event.type === 'attemptUnjudged' && s.step === 'done') onContinue();
      })
      .catch((e: unknown) => console.warn('attempt save failed', e));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on reaching the end only
  }, [s.step]);

  useEffect(() => {
    onGrow();
  }, [s.step, onGrow]);

  useEffect(() => {
    onStep?.(s.step, s.check);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reports each step once
  }, [s.step, s.check]);

  // S27 (D-65): a tap-only question takes the reason by taps too, so no AI call is made.
  useEffect(() => {
    // reasonMode applies once the reason step is open, so this runs again on each step.
    if (item.tapOnly && s.reason.mode !== 'tap') send({ type: 'reasonMode', mode: 'tap' });
  }, [item.tapOnly, s.reason.mode, s.step]);

  const reason = s.reason;
  const showReasonInput = s.step === 'reason' || s.step === 'edit';
  const acceptedReadBack = s.edited && s.check && (s.step === 'pick' || s.step === 'done');

  return (
    <View style={styles.stack}>
      <Card>
        <Body>{item.question}</Body>
        <Body muted>{answer.answer_text}</Body>
      </Card>

      {s.step === 'sure' || s.step === 'reason' ? (
        <Animated.View entering={fade} style={styles.stack}>
          <Body>{WHY_COPY.sureQuestion}</Body>
          <View accessibilityRole="radiogroup" style={styles.row}>
            <ChoicePill kind="radio" label={WHY_COPY.sure} selected={s.sure === true} onPress={() => send({ type: 'sure', sure: true })} />
            <ChoicePill kind="radio" label={WHY_COPY.notSure} selected={s.sure === false} onPress={() => send({ type: 'sure', sure: false })} />
          </View>
        </Animated.View>
      ) : null}

      {showReasonInput ? (
        <Animated.View entering={fade} style={styles.stack}>
          <Body accessibilityRole="header">{WHY_COPY.why}</Body>
          {reason.mode !== 'tap' ? (
            <TextField
              accessibilityLabel={WHY_COPY.why}
              placeholder={WHY_COPY.typeHint}
              value={reason.text}
              onChangeText={(text) => send({ type: 'reasonTyped', text })}
              multiline
              maxLength={CHECK_TEXT_MAX}
            />
          ) : (
            <View accessibilityRole="radiogroup" style={styles.options}>
              {item.reasonOptions.map((o) => (
                <ChoicePill
                  key={o.text}
                  kind="radio"
                  label={o.text}
                  selected={reason.tap === o.text}
                  onPress={() => send({ type: 'reasonTapped', option: o.text })}
                />
              ))}
            </View>
          )}
          {item.tapOnly ? null : (
            <Pressable
              accessibilityRole="button"
              onPress={() => send({ type: 'reasonMode', mode: reason.mode === 'tap' ? 'typing' : 'tap' })}
              style={styles.quiet}
              hitSlop={8}
            >
              <Body muted>{reason.mode === 'tap' ? WHY_COPY.typeInstead : WHY_COPY.chooseInstead}</Body>
            </Pressable>
          )}
          {/* S40 (D-78): segment questions only, never the re-check. */}
          {!recheck && reason.mode !== 'tap' ? (
            <PhotoAnswer
              target={{ segmentCode, questionId: item.id }}
              field="reason"
              tapOnly={item.tapOnly}
              onConfirm={(text) => send({ type: 'reasonPhoto', text })}
            />
          ) : null}
          <PillButton label={WHY_COPY.check} onPress={() => send({ type: 'submit' })} disabled={!canSubmit(s)} />
        </Animated.View>
      ) : null}

      {s.step === 'checking' ? <LoadingCalm label={WHY_COPY.reading} /> : null}

      {s.step === 'readBack' && s.check && s.readBackEdit ? (
        <Animated.View entering={fade} style={styles.stack}>
          <Body accessibilityLiveRegion="polite">{WHY_COPY.readBack(s.check.readBack)}</Body>
          <View style={styles.row}>
            <PillButton label={WHY_COPY.yes} onPress={() => send({ type: 'readBackYes' })} />
            <PillButton variant="secondary" label={WHY_COPY.notQuite} onPress={() => send({ type: 'readBackNotQuite' })} />
          </View>
        </Animated.View>
      ) : null}

      {/* S33 (D-71): the re-check shows the read-back with no edit, then goes on. */}
      {s.step === 'readBack' && s.check && !s.readBackEdit ? (
        <Animated.View entering={fade} style={styles.stack}>
          <Body accessibilityLiveRegion="polite">{WHY_COPY.readBackAccepted(s.check.readBack)}</Body>
          <PillButton label={WHY_COPY.next} onPress={() => send({ type: 'readBackYes' })} />
        </Animated.View>
      ) : null}

      {acceptedReadBack && s.check ? <Body>{WHY_COPY.readBackAccepted(s.check.readBack)}</Body> : null}

      {s.step === 'pick' ? (
        <Animated.View entering={fade} style={styles.stack}>
          <Body accessibilityLiveRegion="polite">{s.ask.why === 'fallback' ? (s.capped ? WHY_COPY.capFallback : WHY_COPY.fallback) : WHY_COPY.tieBreak}</Body>
          {s.ask.answer ? (
            <View accessibilityRole="radiogroup" style={styles.options}>
              <Label>{WHY_COPY.yourAnswer}</Label>
              {item.tapOptions.map((o) => (
                <ChoicePill key={o} kind="radio" label={o} selected={s.tapAnswer === o} onPress={() => send({ type: 'pickAnswer', option: o })} />
              ))}
            </View>
          ) : null}
          {s.ask.reason ? (
            <View accessibilityRole="radiogroup" style={styles.options}>
              <Label>{WHY_COPY.yourReason}</Label>
              {item.reasonOptions.map((o) => (
                <ChoicePill
                  key={o.text}
                  kind="radio"
                  label={o.text}
                  selected={s.tapReason === o.text}
                  onPress={() => send({ type: 'pickReason', option: o.text })}
                />
              ))}
            </View>
          ) : null}
          <PillButton label={WHY_COPY.next} onPress={() => send({ type: 'pickDone' })} disabled={!canFinishPick(s)} />
        </Animated.View>
      ) : null}

      {s.step === 'safeguarding' ? (
        <Animated.View entering={fade} style={styles.stack}>
          <Body accessibilityLiveRegion="polite">{WHY_COPY.safeguarding}</Body>
          <PillButton label={WHY_COPY.next} onPress={onContinue} />
        </Animated.View>
      ) : null}

      {s.step === 'done' ? <LoadingCalm /> : null}
    </View>
  );
}

/** The attempt and its verdict as the segment engine takes them (FR-23). */
function toEngineEvent(
  s: WhyState,
  item: SegmentCheckItem,
  answer: AnswerRecord,
  segmentCode: string,
  versionLabel: string | null,
): EngineEvent {
  const reason = reasonOf(s) ?? { text: '', mode: s.reason.mode };
  const attempt: AttemptRecord = {
    attempt_id: s.attemptId,
    segment_code: segmentCode,
    question_id: item.id,
    version_label: versionLabel,
    answer_text: answer.answer_text,
    answer_mode: answer.answer_mode,
    reason_text: reason.text,
    reason_mode: reason.mode,
    sure: s.sure ?? false,
    time_taken_ms: answer.time_taken_ms,
    changed_answer: answer.changed_answer,
    read_back_confirmed: s.readBackConfirmed,
    tap_answer: s.tapAnswer,
    tap_reason: s.tapReason,
    client_created_at: new Date().toISOString(),
  };
  const verdict = finalVerdict({
    item,
    answerText: answer.answer_text,
    answerMode: answer.answer_mode,
    reasonText: reason.text,
    reasonMode: reason.mode,
    check: s.check,
    tapAnswer: s.tapAnswer,
    tapReason: s.tapReason,
  });
  if (verdict.kind !== 'judged') return { type: 'attemptUnjudged', attempt };
  return {
    type: 'attemptJudged',
    attempt,
    answerCorrect: verdict.answerCorrect,
    reasoningSound: verdict.reasoningSound,
    codes: verdict.codes,
    borderline: verdict.borderline,
  };
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg, alignSelf: 'stretch' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  options: { gap: spacing.md, alignItems: 'flex-start' },
  quiet: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
});
