import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { DEFAULT_APPEARANCE, parseAppearance, type Appearance } from '@/domain/appearance';

/**
 * UI state shared across screens (Zustand). Server data does not go here;
 * that is TanStack Query's job.
 *
 * Usage: const appearance = useUiStore((s) => s.appearance);
 *
 * `appearance` is the pupil's chosen look (D-85). It is kept on this phone
 * only, never sent to the server, and read once at app start by
 * loadAppearance() before the splash screen hides, so the first screen is
 * already in the right look.
 */
export type UiState = {
  version: number;
  appearance: Appearance;
  setAppearance: (next: Appearance) => void;
};

export const APPEARANCE_KEY = 'atlas.appearance.v1';

export const useUiStore = create<UiState>((set) => ({
  version: 1,
  appearance: DEFAULT_APPEARANCE,
  setAppearance: (next) => {
    set({ appearance: next });
    // Saving can fail (full storage); the look still changes for this session.
    AsyncStorage.setItem(APPEARANCE_KEY, JSON.stringify(next)).catch(() => undefined);
  },
}));

/** Reads the saved look into the store. Never throws: a failure keeps the default. */
export async function loadAppearance(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(APPEARANCE_KEY);
    useUiStore.setState({ appearance: parseAppearance(saved) });
  } catch {
    // Keep the default look.
  }
}
