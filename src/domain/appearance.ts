/**
 * The pupil's chosen look (D-85): a palette and a style, mixed freely.
 * Pure rules, no React. The look itself is built in
 * src/components/common/themes.ts.
 */

export const PALETTE_IDS = ['night', 'classic'] as const;
export const STYLE_IDS = ['flat', 'glass', 'soft', 'clay', 'liquid'] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];
export type StyleId = (typeof STYLE_IDS)[number];
export type Appearance = { palette: PaletteId; style: StyleId };

/** Every new pupil, and the dashboard always (D-85). */
export const DEFAULT_APPEARANCE: Appearance = { palette: 'night', style: 'flat' };

function isPalette(v: unknown): v is PaletteId {
  return typeof v === 'string' && (PALETTE_IDS as readonly string[]).includes(v);
}

function isStyle(v: unknown): v is StyleId {
  return typeof v === 'string' && (STYLE_IDS as readonly string[]).includes(v);
}

/**
 * Reads the saved choice. Anything missing, broken or no longer offered falls
 * back to the default, field by field, so a pupil never sees a broken screen.
 */
export function parseAppearance(saved: string | null): Appearance {
  if (saved === null) return DEFAULT_APPEARANCE;
  let raw: unknown;
  try {
    raw = JSON.parse(saved);
  } catch {
    return DEFAULT_APPEARANCE;
  }
  if (typeof raw !== 'object' || raw === null) return DEFAULT_APPEARANCE;
  const { palette, style } = raw as Record<string, unknown>;
  return {
    palette: isPalette(palette) ? palette : DEFAULT_APPEARANCE.palette,
    style: isStyle(style) ? style : DEFAULT_APPEARANCE.style,
  };
}

/** Android 12 (API 31) is where native blur stays smooth (expo-blur). */
const MIN_ANDROID_API = 31;
/** A "4 GB" phone reports a little less than 4 GiB; 3 GB phones report under 3. */
const MIN_MEMORY_BYTES = 3.3 * 1024 ** 3;

export type DeviceFacts = {
  os: 'ios' | 'android' | 'web' | 'windows' | 'macos';
  /** Android API level; null elsewhere or when unknown. */
  apiLevel: number | null;
  /** Total memory in bytes; null when unknown. */
  totalMemoryBytes: number | null;
  /** The phone's "reduce transparency" setting. */
  reduceTransparency: boolean;
};

/**
 * Whether this phone gets real blur in the Glass and Liquid glass styles.
 * Otherwise those styles use a frosted see-through fill, which costs nothing.
 */
export function canBlur(d: DeviceFacts): boolean {
  if (d.reduceTransparency) return false;
  if (d.os === 'ios') return true;
  if (d.os !== 'android') return false;
  if (d.apiLevel === null || d.totalMemoryBytes === null) return false;
  return d.apiLevel >= MIN_ANDROID_API && d.totalMemoryBytes >= MIN_MEMORY_BYTES;
}

/** Shadows belong only to the Soft and Clay styles. */
export function usesShadow(style: StyleId): boolean {
  return style === 'soft' || style === 'clay';
}

/** See-through surfaces and blur belong only to Glass and Liquid glass. */
export function usesBlur(style: StyleId): boolean {
  return style === 'glass' || style === 'liquid';
}
