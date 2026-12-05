import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { useFocusRing } from '@/components/common/focusRing';
import { borderWidth, radius, spacing, typography } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * A pill the pupil picks: one of a set (class level, would-you-rather) or a
 * toggle (interests). Selected is ink with paper text; not selected is card
 * with a 1px line. At least 48 tall. Never red, never marked right or wrong.
 */
export function ChoicePill({
  label,
  selected,
  onPress,
  kind,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** radio: one of a set. checkbox: a toggle. button: tapping it answers. */
  kind: 'radio' | 'checkbox' | 'button';
}) {
  const styles = useStyles();
  const focusRing = useFocusRing();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityLabel={label}
      accessibilityState={kind === 'button' ? undefined : kind === 'radio' ? { selected } : { checked: selected }}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.base, selected ? styles.on : styles.off, pressed && styles.pressed, focused && focusRing]}
    >
      <Text style={[typography.bodyStrong, selected ? styles.onText : styles.offText]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((look) => ({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    borderWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { backgroundColor: look.c.text, borderColor: look.c.text },
  off: { backgroundColor: look.c.surface, borderColor: look.c.line },
  onText: { color: look.c.bg },
  offText: { color: look.c.text },
  pressed: { opacity: 0.85 },
}));
