/**
 * ATLAS design tokens that do not change with the pupil's look: board colours,
 * fonts, type, spacing. Colours that do change (palette and style, D-85) live
 * in themes.ts and reach components through useAppearance or useThemedStyles.
 *
 * This module has no imports on purpose, so theme.test.ts can check every
 * value without pulling in React Native.
 *
 * Usage: import { typography, spacing } from '@/components/common/theme';
 */

export type Colours = {
  /** Screen background. */
  bg: string;
  /** Cards and sheets. */
  surface: string;
  /** A card that sits higher than another card. */
  raised: string;
  /** Body text and headings. */
  text: string;
  /** Secondary text. */
  textSoft: string;
  /** Main button fill (royal blue in Night, ink in Classic). */
  primary: string;
  onPrimary: string;
  /** Highlight: selection, progress, the current part. Never marks a wrong answer. */
  accent: string;
  /** Highlight used as text on a card (lighter in Night so it stays readable). */
  accentText: string;
  onAccent: string;
  /** Tinted fill behind a selected choice. */
  accentSoft: string;
  /** Hairlines and borders. */
  line: string;
  /** Something for a teacher to notice (dashboard flags, "being checked"). Not an error colour. */
  notice: string;
  noticeSoft: string;
};

/**
 * Palette colours (D-85), quoted from CLAUDE.md "Look". themes.ts builds the
 * looks from these; theme.test.ts checks them against CLAUDE.md.
 */
export const paletteColours: { night: Colours; classic: Colours } = {
  night: {
    bg: '#0B1A3F',
    surface: '#13285C',
    raised: '#1A3370',
    text: '#FFFFFF',
    textSoft: '#C3CDEA',
    primary: '#2E5BFF',
    onPrimary: '#FFFFFF',
    accent: '#FF3D9A',
    accentText: '#FF85BF',
    onAccent: '#0B1A3F',
    accentSoft: '#3A1D55',
    line: '#2A4382',
    notice: '#FFC15A',
    noticeSoft: '#3A3320',
  },
  classic: {
    bg: '#F5EEDC',
    surface: '#FFF9EC',
    raised: '#FFFFFF',
    text: '#17130E',
    textSoft: '#584F44',
    primary: '#17130E',
    onPrimary: '#FFF9EC',
    accent: '#A84500',
    accentText: '#A84500',
    onAccent: '#FFFFFF',
    accentSoft: '#F6DCC4',
    line: '#DCCFB2',
    notice: '#7A5600',
    noticeSoft: '#F3E3B5',
  },
};

/** Plain white and black, used only at low opacity for highlights and shadows in Soft, Clay and the glass edges. */
export const shadowColours = { white: '#FFFFFF', black: '#000000' } as const;

/**
 * Board colours. The lesson video area only, per specs/video-board.md.
 * The video background must match `board` exactly so the player has no visible
 * edge. Never use these for app chrome.
 */
export const board = {
  board: '#F6F0E6',
  boardInk: '#1C2740',
  boardMuted: '#6B6558',
  boardLine: '#E4DCCB',
} as const;

/**
 * Font families, keyed by role. Exactly the runbook S02 set: Inter 400 and 600,
 * Fraunces 600, IBM Plex Mono 500, Caveat 700. The values are the names
 * registered by useFonts() in app/_layout.tsx, so they must match the
 * @expo-google-fonts exports exactly.
 */
export const fonts = {
  /** Body text. */
  body: 'Inter_400Regular',
  bodySemiBold: 'Inter_600SemiBold',
  /** Headings. */
  heading: 'Fraunces_600SemiBold',
  /** Labels. */
  label: 'IBMPlexMono_500Medium',
  /** Handwriting, for board-related text only (specs/video-board.md). */
  hand: 'Caveat_700Bold',
} as const;

/**
 * Text styles. Body text is Inter 16px.
 * Named `typography`, not `type`, because `import { type }` collides with
 * TypeScript's `import { type Foo }` syntax.
 */
export const typography = {
  display: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 48 },
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 36 },
  heading: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 28 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.bodySemiBold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  label: {
    fontFamily: fonts.label,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.4,
  },
  caption: {
    fontFamily: fonts.label,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
  },
} as const;

/**
 * Spacing scale 4, 8, 12, 16, 24, 32, exactly as the runbook S02 states.
 * Do not add a step without changing the runbook first.
 */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

/** Pill buttons and inputs, rounded cards. */
export const radius = {
  card: 16,
  pill: 999,
} as const;

/** 1px line border in the Flat style. Shadows only in Soft and Clay (D-85, themes.ts). */
export const borderWidth = 1;

export const theme = {
  board,
  fonts,
  typography,
  spacing,
  radius,
  borderWidth,
} as const;

export type Theme = typeof theme;
