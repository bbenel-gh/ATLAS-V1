import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { useFocusRing } from '@/components/common/focusRing';
import { borderWidth, radius, spacing, typography } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * A compact pill for table rows on a laptop. Same look as the secondary
 * PillButton, shorter, so a row of actions fits in one table cell.
 */
export function SmallButton({
  label,
  onPress,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  const focusRing = useFocusRing();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.base,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
        focused && focusRing,
      ]}
    >
      <Text style={[typography.small, styles.text]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((look) => ({
  base: {
    alignSelf: 'flex-start',
    minHeight: 32,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth,
    borderColor: look.c.line,
    backgroundColor: look.c.surface,
    justifyContent: 'center',
  },
  pressed: { backgroundColor: look.c.accentSoft },
  disabled: { opacity: 0.5 },
  text: { color: look.c.text },
}));
