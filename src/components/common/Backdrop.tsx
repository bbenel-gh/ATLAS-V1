import { BlurTargetView } from 'expo-blur';
import { createContext, useContext, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { parseColour } from '@/domain/colour';

import { useLook } from './AppearanceProvider';
import type { Glow } from './themes';

type Target = RefObject<ComponentRef<typeof View> | null> | null;

const BackdropTarget = createContext<Target>(null);

/** The view a glass card blurs on Android (expo-blur needs it named). Null elsewhere. */
export function useBackdropTarget(): Target {
  return useContext(BackdropTarget);
}

function GlowSpot({ glow, width, height }: { glow: Glow; width: number; height: number }) {
  const d = glow.size * width;
  const { r, g, b } = parseColour(glow.colour);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: d,
        height: d,
        left: glow.x * width - d / 2,
        top: glow.y * height - d / 2,
        backgroundImage: `radial-gradient(circle closest-side, ${glow.colour} 0%, rgba(${r}, ${g}, ${b}, 0) 100%)`,
      }}
    />
  );
}

/**
 * The screen's background: the palette colour, plus soft pools of coloured
 * light in Glass and Liquid glass so the see-through cards have something to
 * show. Content goes on top. The lesson video is never inside the blurred
 * target, so it is never blurred.
 *
 * Usage: <Backdrop>{scrolling page}</Backdrop> (Screen does this for you).
 */
export function Backdrop({ children }: { children: ReactNode }) {
  const look = useLook();
  const { width, height } = useWindowDimensions();
  const target = useRef<ComponentRef<typeof View>>(null);
  const glows = look.backdrop.glows.map((glow, i) => (
    <GlowSpot key={i} glow={glow} width={width} height={height} />
  ));
  // On Android a blurring card must name the view it blurs; on iPhone the blur sees whatever is behind.
  const androidBlur = Platform.OS === 'android' && look.blur !== null;

  return (
    <View style={[styles.fill, { backgroundColor: look.ground }]}>
      {glows.length > 0 ? (
        androidBlur ? (
          <BlurTargetView ref={target} style={styles.glows} pointerEvents="none">
            {glows}
          </BlurTargetView>
        ) : (
          <View style={styles.glows} pointerEvents="none">
            {glows}
          </View>
        )
      ) : null}
      <BackdropTarget.Provider value={androidBlur ? target : null}>{children}</BackdropTarget.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  // The light pools reach past the edges; clip them to the screen.
  glows: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
});
