import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import type { ForceKind } from '@/domain/forceKinds';

/**
 * Dev-only switches, kept on the phone so they survive a restart. Every
 * switch is off and cannot be turned on in a release build (__DEV__ false).
 *
 * fakePrerequisite (runbook S15 item 6): gives the Materials topic a fake
 * prerequisite, so the "I'd suggest this first" nudge can be seen on a phone.
 *
 * forceNext (runbook S24, D-59): the verdict the next check gives, with no AI
 * call. One shot, never kept across a restart.
 *
 * forceFrosted (D-85): Glass and Liquid glass use the frosted fill even on a
 * phone that can blur, to check how a low-end phone sees them. Not kept.
 */
export const FAKE_PREREQ = {
  topicCode: 'B7-MATERIALS',
  code: 'DEV-FAKE-PREREQ',
  title: 'Matter and its properties (dev test)',
} as const;

type DevFlags = {
  fakePrerequisite: boolean;
  setFakePrerequisite: (on: boolean) => void;
  forceNext: ForceKind | null;
  setForceNext: (kind: ForceKind | null) => void;
  forceFrosted: boolean;
  setForceFrosted: (on: boolean) => void;
};

const STORAGE_KEY = 'atlas.dev.flags';

export const useDevFlags = create<DevFlags>((set) => ({
  fakePrerequisite: false,
  setFakePrerequisite: (on) => {
    if (!__DEV__) return;
    set({ fakePrerequisite: on });
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ fakePrerequisite: on })).catch(() => undefined);
  },
  forceNext: null,
  setForceNext: (kind) => {
    if (!__DEV__) return;
    set({ forceNext: kind });
  },
  forceFrosted: false,
  setForceFrosted: (on) => {
    if (!__DEV__) return;
    set({ forceFrosted: on });
  },
}));

/** The armed forced verdict, cleared as it is taken. Always null in a release build. */
export function takeForce(): ForceKind | null {
  if (!__DEV__) return null;
  const kind = useDevFlags.getState().forceNext;
  if (kind) useDevFlags.setState({ forceNext: null });
  return kind;
}

if (__DEV__) {
  void AsyncStorage.getItem(STORAGE_KEY)
    .then((text) => {
      if (!text) return;
      const saved = JSON.parse(text) as { fakePrerequisite?: unknown };
      if (saved.fakePrerequisite === true) useDevFlags.setState({ fakePrerequisite: true });
    })
    .catch(() => undefined);
}
