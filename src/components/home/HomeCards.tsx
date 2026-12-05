import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { COPY } from '@/components/common/copy';
import { MASTERY_COPY } from '@/components/common/masteryCopy';
import { useFocusRing } from '@/components/common/focusRing';
import { Body, Heading, Label } from '@/components/common/Text';
import { borderWidth, radius, spacing } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * Home cards (runbook S15). Rounded card, 1px line border, no shadow. The
 * whole card is one button, at least 48 tall, with the teal focus ring.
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
      {children}
    </Pressable>
  );
}

/**
 * The quiet progress line: one short bar per part, done parts in teal, the
 * rest in the line colour. No numbers, no percentage on screen. A screen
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
  /** Runbook S32 item 5: "Mastered" in teal text. Nothing is locked. */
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
    minHeight: 48,
    backgroundColor: look.c.surface,
    borderColor: look.c.line,
    borderWidth,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  pressed: { opacity: 0.85 },
  mastered: { color: look.c.accent },
  line: { flexDirection: 'row', gap: spacing.xs, paddingTop: spacing.xs },
  bar: { flex: 1, height: 4, borderRadius: 2, maxWidth: 48 },
  barDone: { backgroundColor: look.c.accent },
  barTodo: { backgroundColor: look.c.line },
}));
