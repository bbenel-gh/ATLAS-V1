import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { scrollToShowField } from '@/domain/keyboard';

import { KeepInViewContext } from './keyboardContext';
import { useReducedMotion } from './useReducedMotion';
import { colors, spacing } from './theme';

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
 * The keyboard (D-58): Android runs edge to edge, so the keyboard draws over
 * the page instead of shrinking it. While it is open the page gets room at the
 * bottom, and the focused box is scrolled to sit above the keyboard, so the
 * pupil can always see what they are typing.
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
  const reduceMotion = useReducedMotion();
  const own = useRef<ScrollViewInstance | null>(null);
  const inner = scrollRef ?? own;
  const scrollY = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  /** Scroll the focused box above the keyboard, if it is hidden. */
  const keepInView = useCallback(() => {
    const top = keyboardTop.current;
    const scroll = inner.current;
    const input = TextInput.State.currentlyFocusedInput();
    if (top === null || !scroll || !input) return;
    scroll.measureInWindow((_sx, sy, _sw, sh) => {
      input.measureInWindow((_fx, fy, _fw, fh) => {
        const target = scrollToShowField({
          fieldTop: scrollY.current + (fy - sy),
          fieldHeight: fh,
          scrollY: scrollY.current,
          visibleHeight: Math.min(sh, top - sy),
        });
        if (target !== null) scroll.scrollTo({ y: target, animated: !reduceMotion });
      });
    });
  }, [inner, reduceMotion]);

  // Measure after the bottom room has been laid out.
  const keepInViewSoon = useCallback(() => {
    setTimeout(keepInView, 60);
  }, [keepInView]);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const onShow = (e: KeyboardEvent) => {
      const { height, screenY } = e.endCoordinates;
      keyboardTop.current = Number.isFinite(screenY) && screenY > 0 ? screenY : Dimensions.get('window').height - height;
      setKeyboardHeight(height);
      keepInViewSoon();
    };
    const onHide = () => {
      keyboardTop.current = null;
      setKeyboardHeight(0);
    };
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', onShow);
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', onHide);
    return () => {
      show.remove();
      hide.remove();
    };
  }, [keepInViewSoon]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
    [onScroll],
  );

  return (
    <KeepInViewContext.Provider value={keepInViewSoon}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <ScrollView
          ref={inner}
          style={styles.safe}
          contentContainerStyle={[styles.content, keyboardHeight > 0 && { paddingBottom: spacing.lg + keyboardHeight }]}
          keyboardShouldPersistTaps="handled"
          onScroll={handleScroll}
          scrollEventThrottle={onScroll ? 100 : 16}
          // A box that grows while typing stays above the keyboard.
          onContentSizeChange={keyboardHeight > 0 ? keepInView : undefined}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    </KeepInViewContext.Provider>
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
