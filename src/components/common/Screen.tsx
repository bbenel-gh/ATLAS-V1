import type { ReactNode, RefObject } from 'react';
import { StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from './theme';

/** Space kept between the focused box and the top of the keyboard: just above it, as in WhatsApp (D-61). */
const KEYBOARD_GAP = 8;

/**
 * The page wrapper for every screen: paper background, safe area, scrolling,
 * 16 padding.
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
 * The keyboard (BUG-1, D-60): the page moves up with the keyboard as it opens,
 * frame by frame, and keeps the box being typed in above it, as in WhatsApp.
 * react-native-keyboard-controller does this (the app is wrapped in its
 * KeyboardProvider in app/_layout.tsx); it is in Expo Go, so no new build.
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
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAwareScrollView
        // The board only calls ScrollView methods (scrollTo, scrollToEnd), which this ref has.
        ref={scrollRef as RefObject<KeyboardAwareScrollViewRef | null> | undefined}
        style={styles.safe}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bottomOffset={KEYBOARD_GAP}
        onScroll={onScroll}
        scrollEventThrottle={onScroll ? 100 : undefined}
      >
        {children}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  content: {
    flexGrow: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
});
