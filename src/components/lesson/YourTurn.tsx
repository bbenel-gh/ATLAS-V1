import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { COPY } from '@/components/common/copy';
import { PillButton } from '@/components/common/PillButton';
import { Body } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { fonts, spacing } from '@/components/common/theme';
import { useReducedMotion } from '@/components/common/useReducedMotion';
import { PhotoAnswer, type PhotoTarget } from '@/components/lesson/PhotoAnswer';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { CHECK_TEXT_MAX } from '@/domain/check';
import { canGoNext, type AnswerDraft, type DraftEvent } from '@/domain/segmentScreen';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * "Your turn" under the board (runbook S21 items 3 to 7, FR-15). Typing first;
 * "Choose an answer instead" shows the 3 tap options. Controlled by the
 * segment screen, so "Watch again" keeps the draft. No right or wrong here.
 * S27 (D-65): a tap-only question shows the options only, with no typing.
 * S40 (D-78): with `photo` (segment questions only), "Take a photo of my
 * writing" under the box; the confirmed text fills it in photo mode.
 */
export function YourTurn({
  question,
  tapOptions,
  draft,
  onDraft,
  onNext,
  tapOnly = false,
  photo,
}: {
  question: string;
  tapOptions: string[];
  tapOnly?: boolean;
  draft: AnswerDraft;
  onDraft: (e: DraftEvent) => void;
  onNext: () => void;
  /** S40: the question a photo of writing answers. Left out on the re-check. */
  photo?: PhotoTarget;
}) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const fade = reduceMotion ? undefined : FadeIn.duration(400);

  // The clock starts when the question first shows (FR-23 time taken); the draft keeps the first time.
  useEffect(() => {
    onDraft({ type: 'shown', at: Date.now() });
  }, [onDraft]);

  useEffect(() => {
    if (tapOnly && draft.mode !== 'tap') onDraft({ type: 'showTaps' });
  }, [tapOnly, draft.mode, onDraft]);

  return (
    <Animated.View entering={fade} style={styles.stack}>
      <Text accessibilityRole="header" style={styles.hand}>
        {COPY.segment.yourTurn}
      </Text>
      <Body>{question}</Body>
      {draft.mode !== 'tap' ? (
        <TextField
          accessibilityLabel={question}
          placeholder={COPY.segment.typeHint}
          value={draft.text}
          onChangeText={(text) => onDraft({ type: 'typed', text })}
          onBlur={() => onDraft({ type: 'blurred' })}
          multiline
          maxLength={CHECK_TEXT_MAX}
        />
      ) : (
        <View accessibilityRole="radiogroup" style={styles.options}>
          {tapOptions.map((option) => (
            <ChoicePill
              key={option}
              kind="radio"
              label={option}
              selected={draft.tap === option}
              onPress={() => onDraft({ type: 'tapped', option })}
            />
          ))}
        </View>
      )}
      {tapOnly ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={() => onDraft({ type: draft.mode === 'tap' ? 'showTyping' : 'showTaps' })}
          style={styles.quiet}
          hitSlop={8}
        >
          <Body muted>{draft.mode === 'tap' ? COPY.segment.typeInstead : COPY.segment.chooseInstead}</Body>
        </Pressable>
      )}
      {photo && draft.mode !== 'tap' ? (
        <PhotoAnswer target={photo} field="answer" tapOnly={tapOnly} onConfirm={(text) => onDraft({ type: 'photoText', text })} />
      ) : null}
      <PillButton label={COPY.segment.next} onPress={onNext} disabled={!canGoNext(draft)} />
    </Animated.View>
  );
}

const useStyles = makeStyles((look) => ({
  stack: { gap: spacing.lg, alignSelf: 'stretch' },
  hand: { fontFamily: fonts.hand, fontSize: 32, lineHeight: 40, color: look.c.text },
  options: { gap: spacing.md, alignItems: 'flex-start' },
  quiet: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
}));
