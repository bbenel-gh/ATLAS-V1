import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { COPY } from '@/components/common/copy';
import { PillButton } from '@/components/common/PillButton';
import { Body } from '@/components/common/Text';
import { TextField } from '@/components/common/TextField';
import { colors, fonts, spacing } from '@/components/common/theme';
import { useReducedMotion } from '@/components/common/useReducedMotion';
import { ChoicePill } from '@/components/onboarding/ChoicePill';
import { CHECK_TEXT_MAX } from '@/domain/check';
import { canGoNext, type AnswerDraft, type DraftEvent } from '@/domain/segmentScreen';

/**
 * "Your turn" under the board (runbook S21 items 3 to 7, FR-15). Typing first;
 * "Choose an answer instead" shows the 3 tap options. Controlled by the
 * segment screen, so "Watch again" keeps the draft. No right or wrong here.
 * S27 (D-65): a tap-only question shows the options only, with no typing.
 */
export function YourTurn({
  question,
  tapOptions,
  draft,
  onDraft,
  onNext,
  tapOnly = false,
}: {
  question: string;
  tapOptions: string[];
  tapOnly?: boolean;
  draft: AnswerDraft;
  onDraft: (e: DraftEvent) => void;
  onNext: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const fade = reduceMotion ? undefined : FadeIn.duration(400);

  // The clock starts when the question first shows (FR-23 time taken); the draft keeps the first time.
  useEffect(() => {
    onDraft({ type: 'shown', at: Date.now() });
  }, [onDraft]);

  useEffect(() => {
    if (tapOnly && draft.mode === 'typing') onDraft({ type: 'showTaps' });
  }, [tapOnly, draft.mode, onDraft]);

  return (
    <Animated.View entering={fade} style={styles.stack}>
      <Text accessibilityRole="header" style={styles.hand}>
        {COPY.segment.yourTurn}
      </Text>
      <Body>{question}</Body>
      {draft.mode === 'typing' ? (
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
          onPress={() => onDraft({ type: draft.mode === 'typing' ? 'showTaps' : 'showTyping' })}
          style={styles.quiet}
          hitSlop={8}
        >
          <Body muted>{draft.mode === 'typing' ? COPY.segment.chooseInstead : COPY.segment.typeInstead}</Body>
        </Pressable>
      )}
      <PillButton label={COPY.segment.next} onPress={onNext} disabled={!canGoNext(draft)} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg, alignSelf: 'stretch' },
  hand: { fontFamily: fonts.hand, fontSize: 32, lineHeight: 40, color: colors.ink },
  options: { gap: spacing.md, alignItems: 'flex-start' },
  quiet: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
});
