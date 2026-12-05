/**
 * Colour arithmetic for the theme system (D-85). Pure, no React.
 *
 * Colours are written either as six-digit hex or as `rgba(r, g, b, a)`. These
 * helpers exist so the tests can prove every look keeps text readable, and so
 * the styles can derive see-through fills from the palette tokens.
 */

export type Rgba = { r: number; g: number; b: number; a: number };

const HEX = /^#([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})$/;
const RGBA = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*([01](?:\.\d+)?)\s*\)$/;

export function parseColour(colour: string): Rgba {
  const hex = HEX.exec(colour);
  if (hex) {
    return { r: parseInt(hex[1]!, 16), g: parseInt(hex[2]!, 16), b: parseInt(hex[3]!, 16), a: 1 };
  }
  const rgba = RGBA.exec(colour);
  if (rgba) {
    return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: Number(rgba[4]) };
  }
  throw new Error(`Not a six-digit hex or rgba() colour: ${colour}`);
}

/** Night's navy at 40% becomes `rgba(11, 26, 63, 0.4)`. */
export function withAlpha(hex: string, alpha: number): string {
  if (alpha < 0 || alpha > 1) throw new Error(`Alpha must be between 0 and 1: ${alpha}`);
  const { r, g, b } = parseColour(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function toHex({ r, g, b }: Rgba): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0').toUpperCase()).join('')}`;
}

/** The opaque colour seen when `top` is painted over an opaque `bottom`. */
export function composite(top: string, bottom: string): string {
  const t = parseColour(top);
  const b = parseColour(bottom);
  if (b.a !== 1) throw new Error(`The bottom colour must be opaque: ${bottom}`);
  return toHex({
    r: t.r * t.a + b.r * (1 - t.a),
    g: t.g * t.a + b.g * (1 - t.a),
    b: t.b * t.a + b.b * (1 - t.a),
    a: 1,
  });
}

function luminance(colour: string): number {
  const { r, g, b } = parseColour(colour);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two opaque colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Hue in degrees, 0 to 360. Returns null for a grey, which has no hue. */
export function hueOf(colour: string): number | null {
  const { r: r255, g: g255, b: b255 } = parseColour(colour);
  const r = r255 / 255;
  const g = g255 / 255;
  const b = b255 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.04) return null;
  let h: number;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}
