import Feather from '@expo/vector-icons/Feather';
import { useState, type ComponentProps } from 'react';
import { Pressable } from 'react-native';

import { useLook } from './AppearanceProvider';
import { SurfaceLayers, surfaceStyle } from './Card';
import { useFocusRing } from './focusRing';
import { makeStyles } from './useThemedStyles';

type IconName = ComponentProps<typeof Feather>['name'];

/**
 * A round 48 by 48 button with one Feather icon, in the pupil's style.
 * The label is what a screen reader says; it is never shown.
 *
 * Usage: <IconButton icon="sliders" accessibilityLabel="Change how ATLAS looks" onPress={open} />
 */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
}: {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const look = useLook();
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
      hitSlop={4}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, focused && focusRing]}
    >
      <SurfaceLayers look={look} surface={look.secondaryButton} />
      <Feather name={icon} size={22} color={look.c.text} />
    </Pressable>
  );
}

const useStyles = makeStyles((look) => ({
  button: {
    ...surfaceStyle(look, look.secondaryButton),
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // An instant change, not an animation, so it is fine under reduced motion.
  pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
}));
