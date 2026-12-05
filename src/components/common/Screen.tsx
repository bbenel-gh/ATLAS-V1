import type { ReactNode, RefObject } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Backdrop } from './Backdrop';
import { KEYBOARD_MODE, keyboardLibrary } from './keyboardMode';
import { spacing } from './theme';

/** Space kept between the focused box and the top of the keyboard: just above it, as in WhatsApp (D-61). */
const KEYBOARD_GAP = 8;

/**
 * The page wrapper for every screen: the look's background (with its coloured
 * light in Glass and Liquid glass), safe area, scrolling, 16 padding.
 *
 * Usage:
 *   <Screen>
 *     <Heading>Choose a topic</Heading>
 *     <Body>...</Body>
 *   </Screen>
 *
 * A screen with a board video passes `onScroll` (to pause the board when it
 * scrolls off screen, specs/video-board.md P6) and `scrollRef` (to scroll back
 * to the board on "Watch again", P9).
 *
 * The keyboard (BUG-1, D-60 to D-62): wherever someone types, the box sits just
 * above the keyboard, as in WhatsApp. iPhone: React Native's own ScrollView
 * does it (automaticallyAdjustKeyboardInsets). Android: the keyboard library's
 * scroll view when its native part is in the app, else the page shrinks above
 * the keyboard (KeyboardAvoidingView). See keyboardMode.ts.
 */
export function Screen({
  children,
  onScroll,
  scrollRef,
}: {
  children: ReactNode;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollRef?: RefObject<ScrollViewInstance | null>;
}) {
  const shared = {
    style: styles.safe,
    contentContainerStyle: styles.content,
    keyboardShouldPersistTaps: 'handled' as const,
    onScroll,
    scrollEventThrottle: onScroll ? 100 : undefined,
  };

  let page: ReactNode;
  if (keyboardLibrary) {
    const { KeyboardAwareScrollView } = keyboardLibrary;
    page = (
      <KeyboardAwareScrollView ref={scrollRef} bottomOffset={KEYBOARD_GAP} {...shared}>
        {children}
      </KeyboardAwareScrollView>
    );
  } else if (KEYBOARD_MODE === 'androidFallback') {
    page = (
      <KeyboardAvoidingView style={styles.safe} behavior="height">
        <ScrollView ref={scrollRef} {...shared}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  } else {
    page = (
      <ScrollView ref={scrollRef} automaticallyAdjustKeyboardInsets {...shared}>
        {children}
      </ScrollView>
    );
  }

  return (
    <Backdrop>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        {page}
      </SafeAreaView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
});
