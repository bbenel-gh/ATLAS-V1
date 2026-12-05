import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { useLook } from '@/components/common/AppearanceProvider';
import { SurfaceLayers, surfaceStyle } from '@/components/common/Card';
import { useFocusRing } from '@/components/common/focusRing';
import { spacing, typography } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * A pill the pupil picks: one of a set (class level, would-you-rather) or a
 * toggle (interests). Selected is filled with the look's highlight (hot pink
 * in Night, burnt orange in Classic); not selected is a surface button in the
 * pupil's style. At least 48 tall. Never red, never marked right or wrong.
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
  const look = useLook();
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
      {selected ? null : <SurfaceLayers look={look} surface={look.secondaryButton} />}
      <Text style={[typography.bodyStrong, selected ? styles.onText : styles.offText]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((look) => ({
  base: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { ...look.primaryButton, backgroundColor: look.c.accent, borderColor: look.c.accent },
  off: { ...surfaceStyle(look, look.secondaryButton) },
  onText: { color: look.c.onAccent },
  offText: { color: look.c.text },
  // An instant change, not an animation, so it is fine under reduced motion.
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
}));
