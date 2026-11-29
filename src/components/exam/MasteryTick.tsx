import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { useReducedMotion } from '@/components/common/useReducedMotion';
import { board, radius } from '@/components/common/theme';

/**
 * A quiet tick drawn in the board style (runbook S32 item 3): board ink on the
 * board colour, two rounded strokes drawn one after the other, like a pen.
 * Under reduced motion the tick is simply there. No sound, no confetti.
 * Decorative: the heading says it in words.
 */
const SIZE = 132;
const THICK = 9;
// Stroke 1 from (34, 70) down to (58, 94); stroke 2 from there up to (100, 44).
const S1 = { x: 34, y: 70, len: Math.hypot(24, 24), deg: 45 };
const S2 = { x: 58, y: 94, len: Math.hypot(42, 50), deg: -(Math.atan2(50, 42) * 180) / Math.PI };

export function MasteryTick() {
  const reduceMotion = useReducedMotion();
  const [first] = useState(() => new Animated.Value(0));
  const [second] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      first.setValue(1);
      second.setValue(1);
      return;
    }
    const run = Animated.sequence([
      Animated.timing(first, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.timing(second, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: false }),
    ]);
    run.start();
    return () => run.stop();
  }, [reduceMotion, first, second]);

  const stroke = (s: typeof S1, v: Animated.Value) => (
    <Animated.View
      style={[
        styles.stroke,
        {
          left: s.x,
          top: s.y - THICK / 2,
          width: v.interpolate({ inputRange: [0, 1], outputRange: [THICK, s.len + THICK / 2] }),
          opacity: v.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 1] }),
          transform: [{ rotate: `${s.deg}deg` }],
        },
      ]}
    />
  );

  return (
    <View style={styles.board} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {stroke(S1, first)}
      {stroke(S2, second)}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { width: SIZE, height: SIZE, backgroundColor: board.board, borderRadius: radius.card, alignSelf: 'center' },
  stroke: {
    position: 'absolute',
    height: THICK,
    borderRadius: THICK / 2,
    backgroundColor: board.boardInk,
    transformOrigin: `${THICK / 2}px ${THICK / 2}px`,
  },
});
