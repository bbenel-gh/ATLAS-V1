/**
 * ATLAS looks (D-85). A pupil picks a palette (Night or Classic) and a style
 * (Flat, Glass, Soft, Clay, Liquid glass) in Settings; `buildLook` turns the
 * pair into everything a component needs.
 *
 * The palette values live in theme.ts (the only file allowed hex values, see
 * copy.test.ts), quoted from CLAUDE.md "Look". Do not invent a colour:
 * theme.test.ts checks every token against CLAUDE.md, and themes.test.ts
 * checks text contrast on all 10 looks, blur on and off.
 *
 * No React imports, so the tests can run every look without React Native.
 *
 * Usage in a component: const { look } = useAppearance(); look.c.text, look.card
 * (or useThemedStyles, see useThemedStyles.ts).
 */
import type { PaletteId, StyleId } from '@/domain/appearance';
import { usesBlur } from '@/domain/appearance';
import { withAlpha } from '@/domain/colour';

import { paletteColours, shadowColours, type Colours } from './theme';

export type { Colours } from './theme';

export type Palette = {
  id: PaletteId;
  /** Shown in Settings. */
  name: string;
  /** Drives the status bar and the blur tint. */
  scheme: 'dark' | 'light';
  c: Colours;
};

export const palettes: Record<PaletteId, Palette> = {
  night: {
    id: 'night',
    name: 'Night',
    scheme: 'dark',
    c: paletteColours.night,
  },
  classic: {
    id: 'classic',
    name: 'Classic',
    scheme: 'light',
    c: paletteColours.classic,
  },
};

export const styleNames: Record<StyleId, string> = {
  flat: 'Flat',
  glass: 'Glass',
  soft: 'Soft',
  clay: 'Clay',
  liquid: 'Liquid glass',
};

/** A surface: card, button, input or selected choice. Plain values, ready for a StyleSheet. */
export type Surface = {
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  /** Only Soft and Clay set this. */
  boxShadow?: string;
};

/** A pool of soft coloured light behind the screen (Glass and Liquid glass). */
export type Glow = {
  /** See-through colour, as rgba. */
  colour: string;
  /** Diameter as a share of the screen width. */
  size: number;
  /** Centre, as shares of the screen width and height. */
  x: number;
  y: number;
};

export type Look = {
  /** Stable id for caching styles per look, like "night.glass.blur". */
  key: string;
  palette: PaletteId;
  style: StyleId;
  scheme: 'dark' | 'light';
  c: Colours;
  /** The screen's background. The palette's bg, except Soft in Night, which sits on the lighter surface navy so both of its shadows can show. */
  ground: string;
  radius: { card: number; control: number; pill: number };
  card: Surface;
  primaryButton: Surface;
  secondaryButton: Surface;
  input: Surface;
  /** A chosen tile, chip or option. */
  selected: Surface;
  /** Progress track: empty part and filled part. */
  track: { empty: string; fill: string };
  /** Behind a bottom sheet or dialog. */
  scrim: string;
  backdrop: { glows: Glow[] };
  /** Real blur on the cards, or null for an opaque or frosted fill. */
  blur: { intensity: number; tint: 'dark' | 'light' } | null;
  /** Liquid glass only: a soft light sweep across the top of each card (CSS gradient). */
  sheen: string | null;
};

const PILL = 999;
const { white: WHITE, black: BLACK } = shadowColours;

function flat(c: Colours): Partial<Look> {
  return {
    radius: { card: 16, control: PILL, pill: PILL },
    card: {
      backgroundColor: c.surface,
      borderColor: c.line,
      borderWidth: 1,
      borderRadius: 16,
    },
    primaryButton: {
      backgroundColor: c.primary,
      borderColor: c.primary,
      borderWidth: 1,
      borderRadius: PILL,
    },
    secondaryButton: {
      backgroundColor: c.surface,
      borderColor: c.line,
      borderWidth: 1,
      borderRadius: PILL,
    },
    input: {
      backgroundColor: c.surface,
      borderColor: c.line,
      borderWidth: 1,
      borderRadius: 16,
    },
    selected: {
      backgroundColor: c.accentSoft,
      borderColor: c.accent,
      borderWidth: 1,
      borderRadius: PILL,
    },
    track: { empty: c.line, fill: c.accent },
    backdrop: { glows: [] },
  };
}

function glows(p: Palette, strength: number): Glow[] {
  const { c } = p;
  // Night: royal blue and hot pink light. Classic: warm peach and sand light,
  // kept pale so ink text stays readable over it.
  return p.scheme === 'dark'
    ? [
        {
          colour: withAlpha(c.primary, 0.55 * strength),
          size: 1.0,
          x: 0.18,
          y: 0.14,
        },
        {
          colour: withAlpha(c.accent, 0.4 * strength),
          size: 0.9,
          x: 0.82,
          y: 0.45,
        },
        {
          colour: withAlpha(c.primary, 0.35 * strength),
          size: 1.0,
          x: 0.3,
          y: 0.82,
        },
      ]
    : [
        {
          colour: withAlpha(c.accentSoft, Math.min(1, 0.95 * strength)),
          size: 1.0,
          x: 0.18,
          y: 0.14,
        },
        {
          colour: withAlpha(c.noticeSoft, Math.min(1, 0.9 * strength)),
          size: 0.9,
          x: 0.82,
          y: 0.45,
        },
        {
          colour: withAlpha(c.accent, 0.12 * strength),
          size: 1.0,
          x: 0.3,
          y: 0.82,
        },
      ];
}

function glass(p: Palette, blur: boolean): Partial<Look> {
  const { c } = p;
  const dark = p.scheme === 'dark';
  const edge = withAlpha(WHITE, dark ? 0.22 : 0.75);
  const fill = (alpha: number) => withAlpha(c.surface, alpha);
  return {
    radius: { card: 24, control: PILL, pill: PILL },
    card: {
      backgroundColor: fill(blur ? 0.55 : 0.8),
      borderColor: edge,
      borderWidth: 1,
      borderRadius: 24,
    },
    primaryButton: {
      backgroundColor: c.primary,
      borderColor: withAlpha(WHITE, 0.3),
      borderWidth: 1,
      borderRadius: PILL,
    },
    secondaryButton: {
      backgroundColor: fill(0.5),
      borderColor: edge,
      borderWidth: 1,
      borderRadius: PILL,
    },
    input: {
      backgroundColor: fill(0.85),
      borderColor: edge,
      borderWidth: 1,
      borderRadius: 18,
    },
    selected: {
      backgroundColor: withAlpha(c.accent, dark ? 0.22 : 0.16),
      borderColor: c.accent,
      borderWidth: 1,
      borderRadius: PILL,
    },
    track: { empty: withAlpha(c.text, 0.16), fill: c.accent },
    backdrop: { glows: glows(p, 1) },
    blur: blur ? { intensity: 40, tint: dark ? 'dark' : 'light' } : null,
  };
}

function liquid(p: Palette, blur: boolean): Partial<Look> {
  const { c } = p;
  const dark = p.scheme === 'dark';
  // Clearer than Glass: a thinner fill, a bright 1.5px rim and a strong light sweep.
  const edge = withAlpha(WHITE, dark ? 0.62 : 0.95);
  const fill = (alpha: number) => withAlpha(c.surface, alpha);
  return {
    radius: { card: 28, control: PILL, pill: PILL },
    card: {
      backgroundColor: fill(blur ? 0.46 : 0.66),
      borderColor: edge,
      borderWidth: 1.5,
      borderRadius: 28,
    },
    primaryButton: {
      backgroundColor: c.primary,
      borderColor: withAlpha(WHITE, 0.5),
      borderWidth: 1.5,
      borderRadius: PILL,
    },
    secondaryButton: {
      backgroundColor: fill(0.45),
      borderColor: edge,
      borderWidth: 1.5,
      borderRadius: PILL,
    },
    input: {
      backgroundColor: fill(0.85),
      borderColor: edge,
      borderWidth: 1.5,
      borderRadius: 22,
    },
    selected: {
      backgroundColor: withAlpha(c.accent, dark ? 0.26 : 0.18),
      borderColor: c.accent,
      borderWidth: 1.5,
      borderRadius: PILL,
    },
    track: { empty: withAlpha(c.text, 0.18), fill: c.accent },
    backdrop: { glows: glows(p, 1.25) },
    blur: blur ? { intensity: 60, tint: dark ? 'dark' : 'light' } : null,
    sheen: `linear-gradient(160deg, ${withAlpha(WHITE, dark ? 0.26 : 0.7)} 0%, ${withAlpha(WHITE, 0)} 34%, ${withAlpha(WHITE, 0)} 72%, ${withAlpha(WHITE, dark ? 0.1 : 0.35)} 100%)`,
  };
}

function soft(p: Palette): Partial<Look> {
  const { c } = p;
  const dark = p.scheme === 'dark';
  // Neumorphism needs a mid-tone ground: Night's soft cards sit on the surface navy, so the
  // light edge can show above and the shadow below.
  const ground = dark ? c.surface : c.bg;
  const light = dark ? withAlpha(WHITE, 0.12) : withAlpha(WHITE, 0.95);
  const shade = dark ? withAlpha(BLACK, 0.55) : withAlpha(c.notice, 0.22);
  const raised = `-7px -7px 16px ${light}, 7px 7px 18px ${shade}`;
  const raisedSmall = `-3px -3px 8px ${light}, 3px 3px 9px ${shade}`;
  const pressed = `inset 3px 3px 7px ${shade}, inset -3px -3px 7px ${light}`;
  return {
    radius: { card: 24, control: PILL, pill: PILL },
    ground,
    card: {
      backgroundColor: ground,
      borderColor: ground,
      borderWidth: 0,
      borderRadius: 24,
      boxShadow: raised,
    },
    primaryButton: {
      backgroundColor: c.primary,
      borderColor: c.primary,
      borderWidth: 0,
      borderRadius: PILL,
      boxShadow: raisedSmall,
    },
    secondaryButton: {
      backgroundColor: ground,
      borderColor: ground,
      borderWidth: 0,
      borderRadius: PILL,
      boxShadow: raisedSmall,
    },
    input: {
      backgroundColor: ground,
      borderColor: ground,
      borderWidth: 0,
      borderRadius: 18,
      boxShadow: pressed,
    },
    selected: {
      backgroundColor: c.accentSoft,
      borderColor: c.accent,
      borderWidth: 1,
      borderRadius: PILL,
      boxShadow: pressed,
    },
    track: {
      empty: dark ? withAlpha(BLACK, 0.3) : withAlpha(c.notice, 0.14),
      fill: c.accent,
    },
    backdrop: { glows: [] },
  };
}

function clay(p: Palette): Partial<Look> {
  const { c } = p;
  const dark = p.scheme === 'dark';
  // Puffy, not heavy: a soft drop, a lit top-left inside and a gentle shade bottom-right inside.
  const drop = dark ? withAlpha(BLACK, 0.26) : withAlpha(c.notice, 0.18);
  const innerShade = dark ? withAlpha(BLACK, 0.18) : withAlpha(c.notice, 0.1);
  const innerLight = dark ? withAlpha(WHITE, 0.2) : withAlpha(WHITE, 0.95);
  const puffy = `0px 10px 20px ${drop}, inset -6px -8px 14px ${innerShade}, inset 6px 6px 12px ${innerLight}`;
  const button = () =>
    `0px 6px 12px ${withAlpha(BLACK, dark ? 0.25 : 0.16)}, inset 0px -3px 6px ${withAlpha(BLACK, 0.2)}, inset 0px 3px 6px ${withAlpha(WHITE, 0.35)}`;
  return {
    radius: { card: 28, control: PILL, pill: PILL },
    card: {
      backgroundColor: c.raised,
      borderColor: c.raised,
      borderWidth: 0,
      borderRadius: 28,
      boxShadow: puffy,
    },
    primaryButton: {
      backgroundColor: c.primary,
      borderColor: c.primary,
      borderWidth: 0,
      borderRadius: PILL,
      boxShadow: button(),
    },
    secondaryButton: {
      backgroundColor: c.surface,
      borderColor: c.surface,
      borderWidth: 0,
      borderRadius: PILL,
      boxShadow: puffy,
    },
    input: {
      backgroundColor: c.surface,
      borderColor: c.surface,
      borderWidth: 0,
      borderRadius: 20,
      boxShadow: `inset 3px 4px 8px ${innerShade}, inset -2px -2px 6px ${innerLight}`,
    },
    selected: {
      backgroundColor: c.accentSoft,
      borderColor: c.accent,
      borderWidth: 1,
      borderRadius: PILL,
      boxShadow: puffy,
    },
    track: {
      empty: dark ? withAlpha(BLACK, 0.3) : withAlpha(c.notice, 0.14),
      fill: c.accent,
    },
    backdrop: { glows: [] },
  };
}

/**
 * The full look for a palette and style. `blur` says whether this phone gets
 * real blur (see canBlur in src/domain/appearance.ts); it only matters for
 * Glass and Liquid glass.
 */
export function buildLook(paletteId: PaletteId, style: StyleId, { blur }: { blur: boolean }): Look {
  const p = palettes[paletteId];
  const realBlur = blur && usesBlur(style);
  const base = flat(p.c);
  const recipe =
    style === 'glass'
      ? glass(p, realBlur)
      : style === 'liquid'
        ? liquid(p, realBlur)
        : style === 'soft'
          ? soft(p)
          : style === 'clay'
            ? clay(p)
            : base;
  return {
    key: `${paletteId}.${style}${realBlur ? '.blur' : ''}`,
    palette: paletteId,
    style,
    scheme: p.scheme,
    c: p.c,
    ground: p.c.bg,
    scrim: p.scheme === 'dark' ? withAlpha(BLACK, 0.6) : withAlpha(p.c.text, 0.4),
    blur: null,
    sheen: null,
    ...(base as Required<
      Pick<Look, 'radius' | 'card' | 'primaryButton' | 'secondaryButton' | 'input' | 'selected' | 'track' | 'backdrop'>
    >),
    ...recipe,
  };
}
