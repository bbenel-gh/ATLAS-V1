import type { ViewStyle } from 'react-native';

import { makeStyles } from './useThemedStyles';

const useRing = makeStyles((look) => ({
  ring: {
    outlineColor: look.c.accent,
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineOffset: 2,
  },
}));

/**
 * The visible focus style for every touchable and input: a 2px outline in the
 * look's highlight colour, drawn outside the element, so it never shifts the
 * layout.
 *
 * Usage: const focusRing = useFocusRing();
 *        style={[styles.base, focused && focusRing]} with `focused` tracked
 *        from onFocus and onBlur.
 */
export function useFocusRing(): ViewStyle {
  return useRing().ring;
}
