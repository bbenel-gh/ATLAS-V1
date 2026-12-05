import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useLook } from '@/components/common/AppearanceProvider';
import { SurfaceLayers, surfaceStyle } from '@/components/common/Card';
import { COPY } from '@/components/common/copy';
import { MASTERY_COPY } from '@/components/common/masteryCopy';
import { useFocusRing } from '@/components/common/focusRing';
import { Body, Heading, Label } from '@/components/common/Text';
import { fonts, spacing } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * Home cards (runbook S15), in the pupil's style (D-85). The whole card is one
 * button, at least 48 tall, with the focus ring in the highlight colour.
 */
function CardButton({
  onPress,
  accessibilityLabel,
  children,
}: {
  onPress: () => void;
  accessibilityLabel: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  const look = useLook();
  const focusRing = useFocusRing();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed, focused && focusRing]}
    >
      <SurfaceLayers look={look} surface={look.card} />
      {children}
    </Pressable>
  );
}

/**
 * The quiet progress line: one short bar per part, done parts in the
 * highlight colour, the rest in the track colour. No numbers, no percentage on screen. A screen
 * reader hears "2 of 5 parts done".
 */
export function PartsLine({ parts, done }: { parts: number; done: number }) {
  const styles = useStyles();
  if (parts === 0) return null;
  return (
    <View
      style={styles.line}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={COPY.home.progress(done, parts)}
      accessibilityValue={{ min: 0, max: parts, now: done }}
    >
      {Array.from({ length: parts }, (_, i) => (
        <View key={i} style={[styles.bar, i < done ? styles.barDone : styles.barTodo]} />
      ))}
    </View>
  );
}

export function TopicCard({
  title,
  parts,
  done,
  label,
  mastered = false,
  onPress,
}: {
  title: string;
  parts: number;
  done: number;
  /** A small label above the title, like "From your class". */
  label?: string;
  /** Runbook S32 item 5: "Mastered" in the highlight colour. Nothing is locked. */
  mastered?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const said = `${title}. ${mastered ? `${MASTERY_COPY.homeBadge}. ` : ''}${COPY.home.parts(parts)}. ${COPY.home.progress(done, parts)}`;
  return (
    <CardButton onPress={onPress} accessibilityLabel={said}>
      {label ? <Label>{label}</Label> : null}
      <Heading size="heading">{title}</Heading>
      {mastered ? <Body style={styles.mastered}>{MASTERY_COPY.homeBadge}</Body> : null}
      <Body muted>{COPY.home.parts(parts)}</Body>
      <PartsLine parts={parts} done={done} />
    </CardButton>
  );
}

export function NoteCard({
  label,
  title,
  body,
  onPress,
}: {
  label: string;
  title: string;
  body: string;
  onPress: () => void;
}) {
  return (
    <CardButton onPress={onPress} accessibilityLabel={`${label}. ${title}. ${body}`}>
      <Label>{label}</Label>
      <Heading size="heading">{title}</Heading>
      <Body muted>{body}</Body>
    </CardButton>
  );
}

const useStyles = makeStyles((look) => ({
  card: {
    ...surfaceStyle(look, look.card),
    minHeight: 48,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  // An instant change, not an animation, so it is fine under reduced motion.
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  mastered: { color: look.c.accentText, fontFamily: fonts.bodySemiBold },
  line: { flexDirection: 'row', gap: 6, paddingTop: spacing.sm },
  bar: { flex: 1, height: 6, borderRadius: 3, maxWidth: 56 },
  barDone: { backgroundColor: look.track.fill },
  barTodo: { backgroundColor: look.track.empty },
}));
