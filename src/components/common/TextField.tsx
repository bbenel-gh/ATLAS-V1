import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { useLook } from './AppearanceProvider';
import { useFocusRing } from './focusRing';
import { Label } from './Text';
import { spacing, typography } from './theme';
import { makeStyles } from './useThemedStyles';

type Props = Omit<TextInputProps, 'style' | 'accessibilityLabel'> & {
  /** Required: what a screen reader says for this field. */
  accessibilityLabel: string;
  /** Optional visible label above the field, in IBM Plex Mono. */
  label?: string;
};

/**
 * Pill-shaped text input in the pupil's style, with a highlight-colour focus ring.
 *
 * Usage:
 *   <TextField label="Your first name" accessibilityLabel="Your first name"
 *     value={name} onChangeText={setName} />
 *
 * The Screen around it keeps it above the keyboard (D-60). A multi-line box
 * grows to about 5 lines, then scrolls inside itself, so the line being typed
 * never slides under the keyboard (D-58).
 */
export function TextField({ label, accessibilityLabel, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const look = useLook();
  const styles = useStyles();
  const focusRing = useFocusRing();

  return (
    <View style={styles.wrap}>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        accessibilityLabel={accessibilityLabel}
        placeholderTextColor={look.c.textSoft}
        selectionColor={look.c.accent}
        cursorColor={look.c.text}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, rest.multiline && styles.multiline, focused && styles.inputFocused, focused && focusRing]}
        {...rest}
      />
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  wrap: { gap: spacing.sm },
  input: {
    ...typography.body,
    ...look.input,
    color: look.c.text,
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: look.radius.pill,
  },
  inputFocused: { borderColor: look.c.accent, borderWidth: Math.max(1, look.input.borderWidth) },
  // Several lines of writing: card corners, and the text starts at the top.
  multiline: {
    borderRadius: look.input.borderRadius,
    minHeight: 96,
    maxHeight: 160,
    paddingHorizontal: spacing.lg,
    textAlignVertical: 'top',
  },
}));
