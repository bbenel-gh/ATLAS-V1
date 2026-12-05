import * as Device from 'expo-device';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { DEFAULT_APPEARANCE, canBlur, type Appearance, type DeviceFacts } from '@/domain/appearance';
import { useDevFlags } from '@/data/devFlags';
import { useUiStore } from '@/data/uiStore';

import { buildLook, type Look } from './themes';

type AppearanceValue = {
  look: Look;
  appearance: Appearance;
  /** null when the look is pinned (the dashboard) and cannot be changed. */
  setAppearance: ((next: Appearance) => void) | null;
  /** Whether this phone gets real blur in Glass and Liquid glass. */
  blurCapable: boolean;
};

const AppearanceContext = createContext<AppearanceValue | null>(null);

function deviceFacts(reduceTransparency: boolean): DeviceFacts {
  const os = Platform.OS;
  return {
    os: os === 'ios' || os === 'android' || os === 'web' || os === 'windows' || os === 'macos' ? os : 'web',
    apiLevel: os === 'android' && typeof Platform.Version === 'number' ? Platform.Version : null,
    totalMemoryBytes: Device.totalMemory ?? null,
    reduceTransparency,
  };
}

/** Follows the phone's "reduce transparency" setting (iPhone), live. */
function useReduceTransparency(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((v) => alive && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * Gives every component the pupil's look (D-85). The root layout wraps the app
 * in one; the dashboard wraps itself in another with `pinned` so it always
 * shows Night with Flat.
 *
 * Usage: <AppearanceProvider>{app}</AppearanceProvider>
 *        <AppearanceProvider pinned={DEFAULT_APPEARANCE}>{dashboard}</AppearanceProvider>
 *        <AppearanceProvider pinned={{ palette, style }} noBlur>{preview tile}</AppearanceProvider>
 */
export function AppearanceProvider({
  children,
  pinned,
  noBlur = false,
}: {
  children: ReactNode;
  pinned?: Appearance;
  /** Frosted fill instead of blur, for small previews (Settings tiles). */
  noBlur?: boolean;
}) {
  const chosen = useUiStore((s) => s.appearance);
  const setChosen = useUiStore((s) => s.setAppearance);
  const reduceTransparency = useReduceTransparency();
  // D-85 dev switch: see the frosted fill a low-end phone gets. Always false in a release build.
  const forceFrosted = useDevFlags((s) => s.forceFrosted) && __DEV__;
  const blurCapable = useMemo(
    () => !noBlur && !forceFrosted && canBlur(deviceFacts(reduceTransparency)),
    [noBlur, forceFrosted, reduceTransparency],
  );

  const appearance = pinned ?? chosen;
  const value = useMemo<AppearanceValue>(
    () => ({
      look: buildLook(appearance.palette, appearance.style, { blur: blurCapable }),
      appearance,
      setAppearance: pinned ? null : setChosen,
      blurCapable,
    }),
    [appearance, blurCapable, pinned, setChosen],
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

/**
 * Outside any provider (the root error screen, which replaces the root layout),
 * the default look without blur, so an error screen still draws.
 */
const FALLBACK: AppearanceValue = {
  look: buildLook(DEFAULT_APPEARANCE.palette, DEFAULT_APPEARANCE.style, { blur: false }),
  appearance: DEFAULT_APPEARANCE,
  setAppearance: null,
  blurCapable: false,
};

/** The current look and, outside the dashboard, a way to change it. */
export function useAppearance(): AppearanceValue {
  return useContext(AppearanceContext) ?? FALLBACK;
}

/** Shortcut for the current look. */
export function useLook(): Look {
  return useAppearance().look;
}
