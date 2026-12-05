import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useLook } from '@/components/common/AppearanceProvider';
import { SurfaceLayers, surfaceStyle } from '@/components/common/Card';
import { COPY } from '@/components/common/copy';
import { useFocusRing } from '@/components/common/focusRing';
import { Body, Heading, Label } from '@/components/common/Text';
import { spacing } from '@/components/common/theme';
import type { TopicPart } from '@/domain/outcome';
import { makeStyles } from '@/components/common/useThemedStyles';

/**
 * The topic's parts with a quiet status (runbook S23 item 6): done, in
 * progress, waiting for you, or nothing before a part starts. Words in text
 * and textSoft only: no ticks, no red or green. Each row opens that part.
 */
export function PartsList({ parts, onOpen }: { parts: TopicPart[]; onOpen: (code: string) => void }) {
  const styles = useStyles();
  if (parts.length === 0) return null;
  return (
    <View style={styles.list}>
      <Heading size="heading">{COPY.topic.parts}</Heading>
      {parts.map((p) => (
        <PartRow key={p.code} part={p} onPress={() => onOpen(p.code)} />
      ))}
    </View>
  );
}

function PartRow({ part, onPress }: { part: TopicPart; onPress: () => void }) {
  const styles = useStyles();
  const look = useLook();
  const focusRing = useFocusRing();
  const [focused, setFocused] = useState(false);
  const status = COPY.topic.partStatus[part.status];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[COPY.topic.openPart(part.code, part.title), status].filter(Boolean).join('. ')}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, focused && focusRing]}
    >
      <SurfaceLayers look={look} surface={look.card} />
      <Label>{COPY.home.reteachLabel(part.code)}</Label>
      <Body style={styles.title}>{part.title}</Body>
      {status ? <Body muted>{status}</Body> : null}
    </Pressable>
  );
}

const useStyles = makeStyles((look) => ({
  list: { gap: spacing.sm, alignSelf: 'stretch', paddingTop: spacing.xl },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    ...surfaceStyle(look, look.card),
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  // An instant change, not an animation, so it is fine under reduced motion.
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  title: { flex: 1 },
}));
