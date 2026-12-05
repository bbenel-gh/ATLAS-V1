import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useLook } from './AppearanceProvider';
import { SurfaceLayers, surfaceStyle } from './Card';
import { useFocusRing } from './focusRing';
import { spacing, typography } from './theme';
import { makeStyles } from './useThemedStyles';

type Variant = 'primary' | 'secondary';

type Props = {
  /** The visible text. */
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  /** What a screen reader says. Defaults to `label`; set it when the label alone is unclear. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
};

/**
 * Pill button in the pupil's style. Primary is the palette's button colour
 * (royal blue in Night, ink in Classic); secondary is a surface button. At
 * least 48 tall and 48 wide. Shows a focus ring in the highlight colour when
 * focused by keyboard or switch access.
 *
 * Usage: <PillButton label="Continue" onPress={next} />
 *        <PillButton variant="secondary" label="Watch again" onPress={replay} />
 */
export function PillButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
}: Props) {
  const [focused, setFocused] = useState(false);
  const primary = variant === 'primary';
  const look = useLook();
  const styles = useStyles();
  const focusRing = useFocusRing();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : styles.secondary,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
        focused && focusRing,
      ]}
    >
      {primary ? null : <SurfaceLayers look={look} surface={look.secondaryButton} />}
      <View pointerEvents="none">
        <Text style={[typography.bodyStrong, primary ? styles.primaryText : styles.secondaryText]}>{label}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((look) => ({
  base: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { ...look.primaryButton },
  secondary: { ...surfaceStyle(look, look.secondaryButton) },
  primaryText: { color: look.c.onPrimary },
  secondaryText: { color: look.c.text },
  // An instant change, not an animation, so it is fine under reduced motion.
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.4 },
}));
