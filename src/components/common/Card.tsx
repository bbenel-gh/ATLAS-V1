import { BlurView } from 'expo-blur';
import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';

import { useLook } from './AppearanceProvider';
import { useBackdropTarget } from './Backdrop';
import { spacing } from './theme';
import type { Look, Surface } from './themes';

/**
 * The layers that make a surface look like its style: real blur (Glass and
 * Liquid glass on capable phones), the tinted fill over it, and the Liquid
 * glass sheen. Drawn behind the children. Used by Card and anything else
 * shaped like a card.
 */
export function SurfaceLayers({ look, surface }: { look: Look; surface: Surface }) {
  const target = useBackdropTarget();
  const radius = { borderRadius: surface.borderRadius };
  return (
    <>
      {look.blur ? (
        <>
          <BlurView
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, radius]}
            intensity={look.blur.intensity}
            tint={look.blur.tint}
            blurMethod="dimezisBlurViewSdk31Plus"
            blurTarget={target ?? undefined}
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, radius, { backgroundColor: surface.backgroundColor }]} />
        </>
      ) : null}
      {look.sheen ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, radius, { backgroundImage: look.sheen }]} />
      ) : null}
    </>
  );
}

/** The container style for a surface: with blur, the fill moves into SurfaceLayers. */
export function surfaceStyle(look: Look, surface: Surface): ViewStyle {
  const layered = look.blur !== null || look.sheen !== null;
  return {
    ...surface,
    backgroundColor: look.blur ? 'transparent' : surface.backgroundColor,
    overflow: layered ? 'hidden' : 'visible',
  };
}

/**
 * Card in the pupil's style: Flat hairline, Glass frosted, Soft raised from the
 * background, Clay puffy, Liquid glass clear with a bright edge.
 *
 * Usage: <Card><Heading size="heading">Segment 1A</Heading><Body>...</Body></Card>
 */
export function Card({ style, children, ...rest }: ViewProps) {
  const look = useLook();
  return (
    <View style={[surfaceStyle(look, look.card), base.card, style]} {...rest}>
      <SurfaceLayers look={look} surface={look.card} />
      {children}
    </View>
  );
}

const base = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
