import type { ComponentType, ReactNode } from 'react';
import { Platform, TurboModuleRegistry } from 'react-native';

/**
 * Which keyboard handling this phone uses (BUG-1, D-62).
 *
 * iPhone: React Native's own ScrollView keeps the focused box above the
 * keyboard (automaticallyAdjustKeyboardInsets), so no library is needed and it
 * works in Expo Go. Android: react-native-keyboard-controller when its native
 * part is in the app; otherwise React Native's KeyboardAvoidingView. The
 * library is only loaded when its native part is there, so it can never throw
 * "not linked".
 */
export type KeyboardMode = 'ios' | 'androidLibrary' | 'androidFallback' | 'web';

const libraryLinked = Platform.OS === 'android' && TurboModuleRegistry.get('KeyboardController') != null;

export const KEYBOARD_MODE: KeyboardMode =
  Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? (libraryLinked ? 'androidLibrary' : 'androidFallback') : 'web';

type Library = {
  KeyboardProvider: ComponentType<{ children: ReactNode }>;
  KeyboardAwareScrollView: ComponentType<Record<string, unknown>>;
};

/** The keyboard library, or null when this phone does not use it. */
export const keyboardLibrary: Library | null =
  KEYBOARD_MODE === 'androidLibrary'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('react-native-keyboard-controller') as Library)
    : null;
