import { ActivityIndicator, Text, View } from 'react-native';

import { spacing, typography } from './theme';
import { useReducedMotion } from './useReducedMotion';

import { useLook } from '@/components/common/AppearanceProvider';
import { makeStyles } from '@/components/common/useThemedStyles';
/**
 * A quiet loading state: "One moment" with a small spinner in inkSoft.
 * With reduced motion on, the spinner is left out and only the text shows.
 *
 * Usage: if (isLoading) return <LoadingCalm />;
 *        <LoadingCalm label="Reading your answer" />
 */
export function LoadingCalm({ label = 'One moment' }: { label?: string } = {}) {
  const look = useLook();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
    >
      {reduceMotion ? null : <ActivityIndicator size="small" color={look.c.textSoft} />}
      <Text style={[typography.small, styles.text]}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((look) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  text: { color: look.c.textSoft },
}));
