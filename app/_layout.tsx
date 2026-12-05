import { Caveat_700Bold } from '@expo-google-fonts/caveat';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono';
import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import * as Sentry from '@sentry/react-native';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { Stack, useNavigationContainerRef, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Fragment, useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PinLock } from '@/components/auth/PinLock';
import { AppearanceProvider, useLook } from '@/components/common/AppearanceProvider';
import { keyboardLibrary } from '@/components/common/keyboardMode';

import { getEnv } from '@/data/env';
import { useLockStore } from '@/data/lockStore';
import { loadAppearance } from '@/data/uiStore';
import { sweepPhotoCache } from '@/data/handwriting';
import { startOfflineQueues } from '@/data/offlineQueue';
import { sweepSavedMedia } from '@/data/videoStream';
import { markSpeed } from '@/data/dataMeter';
import { scrubEvent } from '@/data/scrub';
import { makeStyles } from '@/components/common/useThemedStyles';

// S38 (dev only): JS start, for the cold start number in docs/data-use.md.
const JS_STARTED_AT = Date.now();

SplashScreen.preventAutoHideAsync();

// Checks .env before anything else runs. A missing or unsafe value stops the
// app here with a message naming the variable.
const env = getEnv();

Sentry.init({
  dsn: env.sentryDsn,
  environment: env.appEnv,
  sendDefaultPii: false,
  // Strip pupil fields (name, pin, code, answer, reason) before anything leaves the phone.
  beforeSend: (event) => scrubEvent(event),
  beforeBreadcrumb: (breadcrumb) => scrubEvent(breadcrumb),
});

const queryClient = new QueryClient();

// BUG-1 (D-62): the keyboard library's provider, only on phones that use it (see keyboardMode.ts).
const KeyboardProvider = keyboardLibrary?.KeyboardProvider ?? Fragment;

// S12: the app going to the background and coming back drives two things.
// 1. TanStack Query refetches on focus (so a withdrawn consent applies on return).
// 2. The PIN lock: more than 5 minutes away asks for the PIN again (lockRule).
// The web handles focus itself.
if (Platform.OS !== 'web') {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (state) => setFocused(state === 'active'));
    return () => sub.remove();
  });
}
AppState.addEventListener('change', (state) => {
  const store = useLockStore.getState();
  if (state === 'active') store.cameBack(Date.now());
  else store.wentToBackground(Date.now());
});

/**
 * The names below must match the values in src/components/common/theme.ts
 * `fonts`, because that is what every style refers to. theme.test.ts checks the
 * set matches runbook S02 exactly.
 *
 * The font files ship inside the app bundle (required from @expo-google-fonts)
 * and are registered at startup, so the app also works in Expo Go.
 */
function RootLayout() {
  const pathname = usePathname();
  // S34 (D-72): the web dashboard is for staff, so the pupil PIN lock never covers it.
  const onDashboard = Platform.OS === 'web' && pathname.startsWith('/admin');
  // D-85 (dev builds on the web only): the component gallery opens without the PIN lock, which
  // cannot run in a browser, so its looks can be screenshotted. Release builds have no gallery.
  const onDevGallery = __DEV__ && Platform.OS === 'web' && pathname.startsWith('/dev');
  const locked = useLockStore((s) => s.locked) && !onDashboard && !onDevGallery;
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Fraunces_600SemiBold,
    IBMPlexMono_500Medium,
    Caveat_700Bold,
  });
  // D-85: read the pupil's saved look before the splash hides, so the first screen is already in it.
  const [appearanceReady, setAppearanceReady] = useState(false);
  useEffect(() => {
    void loadAppearance().finally(() => setAppearanceReady(true));
  }, []);
  const ready = (loaded || !!error) && appearanceReady;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
      if (__DEV__) requestAnimationFrame(() => markSpeed('coldStart', Date.now() - JS_STARTED_AT));
    }
  }, [ready]);

  // S38 (dev only): from a navigation change to two frames later (the new screen painted).
  const navRef = useNavigationContainerRef();
  useEffect(() => {
    if (!__DEV__) return undefined;
    return navRef.addListener('state', () => {
      const from = Date.now();
      requestAnimationFrame(() => requestAnimationFrame(() => markSpeed('screenChange', Date.now() - from)));
    });
  }, [navRef]);

  // S14: onboarding answers saved offline are sent when the network returns.
  // S17: overview answers saved offline are sent the same way.
  // S20: segment attempts, round starts and flags too.
  useEffect(() => {
    // S39: one scheduler for all five queues (src/data/offlineQueue.ts).
    startOfflineQueues();
    // S40 (D-78): any handwriting photo left by an app killed mid-photo is deleted.
    sweepPhotoCache();
    // D-82: lessons are never kept on the phone; remove any a build before D-82 downloaded.
    void sweepSavedMedia();
  }, []);

  // Hold the splash screen while the fonts load. If they fail, carry on with
  // the system font rather than trapping the pupil on a blank screen.
  if (!ready) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      {/* BUG-1 (D-60 to D-62): the box sits above the keyboard; see Screen. */}
      <KeyboardProvider>
        <SafeAreaProvider>
          <AppearanceProvider>
            <AppShell locked={locked} />
          </AppearanceProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </QueryClientProvider>
  );
}

/** Everything inside the look (D-85): the screens, the status bar, the PIN cover. */
function AppShell({ locked }: { locked: boolean }) {
  const look = useLook();
  const styles = useStyles();
  return (
    <>
      <StatusBar style={look.scheme === 'dark' ? 'light' : 'dark'} />
      {/* While locked, the app underneath is hidden from screen readers and covered. */}
      <View
        style={styles.fill}
        importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={locked}
      >
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: look.ground },
          }}
        />
      </View>
      {locked ? (
        <View style={styles.cover}>
          <PinLock />
        </View>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((look) => ({
  fill: { flex: 1 },
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: look.ground },
}));

// S39: any screen that throws while drawing shows a calm message and "Try again" (runbook S39 item 2).
export { ScreenError as ErrorBoundary } from '@/components/common/ScreenError';

export default Sentry.wrap(RootLayout);
