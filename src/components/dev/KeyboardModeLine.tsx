import { Label } from '@/components/common/Text';
import { KEYBOARD_MODE, type KeyboardMode } from '@/components/common/keyboardMode';

/** Searched for by `npm run check:stripped` (S24): never in a preview or production bundle. */
export const DEV_KEYBOARD_MARKER = 'atlas-dev-keyboard-line';

const TEXT: Record<KeyboardMode, string> = {
  ios: 'Keyboard: iOS built-in',
  androidLibrary: 'Keyboard: Android library',
  androidFallback: 'Keyboard: Android fallback',
  web: 'Keyboard: web',
};

/**
 * Dev builds only (BUG-1, D-62): says which keyboard handling this phone
 * uses, so a tester can report it with the keyboard checks. Loaded only when
 * __DEV__ is true, so it is left out of release bundles.
 */
export function KeyboardModeLine() {
  if (!__DEV__) return null;
  return <Label nativeID={DEV_KEYBOARD_MARKER}>{TEXT[KEYBOARD_MODE]}</Label>;
}
