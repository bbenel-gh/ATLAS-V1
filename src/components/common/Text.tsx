import { Text, type TextProps } from 'react-native';

import { typography } from './theme';
import { makeStyles } from './useThemedStyles';

type HeadingSize = 'display' | 'title' | 'heading';

/**
 * Heading in Fraunces. Announced as a header to screen readers.
 *
 * Usage: <Heading>Materials</Heading> or <Heading size="heading">Segment 1A</Heading>
 * Sizes: display 40, title 28 (default), heading 20.
 */
export function Heading({ size = 'title', style, ...rest }: TextProps & { size?: HeadingSize }) {
  const styles = useStyles();
  return <Text accessibilityRole="header" style={[styles.ink, typography[size], style]} {...rest} />;
}

/**
 * Body text in Inter 16. Pass `muted` for secondary text (textSoft).
 *
 * Usage: <Body>Watch the board, then answer below.</Body>
 */
export function Body({ muted = false, style, ...rest }: TextProps & { muted?: boolean }) {
  const styles = useStyles();
  return <Text style={[muted ? styles.inkSoft : styles.ink, typography.body, style]} {...rest} />;
}

/**
 * Small uppercase label in IBM Plex Mono, textSoft.
 *
 * Usage: <Label>Segment 1A</Label>
 */
export function Label({ style, ...rest }: TextProps) {
  const styles = useStyles();
  return <Text style={[styles.inkSoft, typography.label, styles.upper, style]} {...rest} />;
}

const useStyles = makeStyles((look) => ({
  ink: { color: look.c.text },
  inkSoft: { color: look.c.textSoft },
  upper: { textTransform: 'uppercase' },
}));
