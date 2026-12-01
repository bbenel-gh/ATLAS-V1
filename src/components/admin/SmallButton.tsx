import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { focusRing } from '@/components/common/focusRing';
import { borderWidth, colors, radius, spacing, typography } from '@/components/common/theme';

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

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    minHeight: 32,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth,
    borderColor: colors.line,
    backgroundColor: colors.card,
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.tealSoft },
  disabled: { opacity: 0.5 },
  text: { color: colors.ink },
});
