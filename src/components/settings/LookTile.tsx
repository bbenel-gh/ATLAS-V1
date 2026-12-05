import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';

import { AppearanceProvider, useLook } from '@/components/common/AppearanceProvider';
import { SurfaceLayers, surfaceStyle } from '@/components/common/Card';
import { useFocusRing } from '@/components/common/focusRing';
import { fonts, spacing, typography } from '@/components/common/theme';
import { makeStyles } from '@/components/common/useThemedStyles';
import { parseColour } from '@/domain/colour';
import type { Appearance } from '@/domain/appearance';

const PREVIEW_HEIGHT = 112;

/**
 * A small working picture of one look: its background (with its coloured
 * light), a card in its style holding a heading, the parts track and a button.
 * Drawn in that look whatever the current one is. Hidden from screen readers;
 * the tile around it says what it is.
 */
function Miniature() {
  const look = useLook();
  const styles = useMiniStyles();
  const [size, setSize] = useState({ width: 0, height: PREVIEW_HEIGHT });
  const onLayout = (e: LayoutChangeEvent) => setSize(e.nativeEvent.layout);

  return (
    <View style={styles.frame} onLayout={onLayout} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {look.backdrop.glows.map((g, i) => {
        const d = g.size * size.width;
        const { r, g: gg, b } = parseColour(g.colour);
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: d,
              height: d,
              left: g.x * size.width - d / 2,
              top: g.y * size.height - d / 2,
              backgroundImage: `radial-gradient(circle closest-side, ${g.colour} 0%, rgba(${r}, ${gg}, ${b}, 0) 100%)`,
            }}
          />
        );
      })}
      <View style={styles.card}>
        <SurfaceLayers look={look} surface={look.card} />
        <Text style={styles.title}>Aa</Text>
        <View style={styles.track}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[styles.bar, i < 2 ? styles.barDone : styles.barTodo]} />
          ))}
        </View>
        <View style={styles.button} />
      </View>
    </View>
  );
}

const useMiniStyles = makeStyles((look) => ({
  frame: {
    height: PREVIEW_HEIGHT,
    backgroundColor: look.ground,
    borderRadius: 14,
    overflow: 'hidden',
    padding: spacing.md,
    justifyContent: 'center',
  },
  card: {
    ...surfaceStyle(look, look.card),
    borderRadius: Math.min(look.card.borderRadius, 16),
    padding: spacing.md,
    gap: 6,
  },
  title: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 22, color: look.c.text },
  track: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  barDone: { backgroundColor: look.track.fill },
  barTodo: { backgroundColor: look.track.empty },
  button: { ...look.primaryButton, height: 14, width: '60%', borderRadius: 7 },
}));

/**
 * One choice in Settings: a miniature of the look it gives, its name and a
 * short hint. A radio button: one palette and one style are always chosen.
 *
 * Usage: <LookTile look={{ palette: 'night', style: 'glass' }} name="Glass" hint="Frosted glass"
 *          selected onPress={choose} />
 */
export function LookTile({
  look: shown,
  name,
  hint,
  selected,
  onPress,
}: {
  look: Appearance;
  name: string;
  hint: string;
  selected: boolean;
  onPress: () => void;
}) {
  const look = useLook();
  const styles = useStyles();
  const focusRing = useFocusRing();
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${name}. ${hint}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.tile, selected && styles.tileOn, pressed && styles.pressed, focused && focusRing]}
    >
      <SurfaceLayers look={look} surface={look.card} />
      <AppearanceProvider pinned={shown} noBlur>
        <Miniature />
      </AppearanceProvider>
      <View style={styles.words}>
        <View style={styles.nameRow}>
          <Text style={[typography.bodyStrong, styles.name]} numberOfLines={1}>
            {name}
          </Text>
          {selected ? (
            <View style={styles.check}>
              <Feather name="check" size={14} color={look.c.onAccent} />
            </View>
          ) : null}
        </View>
        <Text style={[typography.small, styles.hint]}>{hint}</Text>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((look) => ({
  tile: {
    ...surfaceStyle(look, look.card),
    flex: 1,
    minWidth: 140,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  // A 2px highlight ring around the chosen tile. Never used for anything wrong.
  tileOn: { borderColor: look.c.accent, borderWidth: 2 },
  // An instant change, not an animation, so it is fine under reduced motion.
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  words: { paddingHorizontal: spacing.xs, paddingBottom: spacing.xs, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { color: look.c.text, flexShrink: 1 },
  hint: { color: look.c.textSoft },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: look.c.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
