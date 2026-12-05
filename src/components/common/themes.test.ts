import { PALETTE_IDS, STYLE_IDS, type PaletteId, type StyleId } from '@/domain/appearance';
import { composite, contrastRatio } from '@/domain/colour';

import { buildLook, palettes } from './themes';

/**
 * Every look a pupil can pick (2 palettes x 5 styles), with blur on and off,
 * must keep text readable: at least 4.5:1 (WCAG AA) on every surface it sits on.
 * See-through surfaces are checked over every colour that can sit behind them.
 */

const ALL: { palette: PaletteId; style: StyleId; blur: boolean }[] = [];
for (const palette of PALETTE_IDS) {
  for (const style of STYLE_IDS) {
    ALL.push({ palette, style, blur: false }, { palette, style, blur: true });
  }
}

const AA = 4.5;

describe.each(ALL)('$palette + $style (blur $blur)', ({ palette, style, blur }) => {
  const look = buildLook(palette, style, { blur });
  const c = look.c;

  /** Every opaque colour that can sit behind a card on this look. */
  const behind = [look.ground, ...look.backdrop.glows.map((g) => composite(g.colour, look.ground))];

  /** The colour a card actually shows, over each thing behind it. */
  const cardFaces = behind.map((b) => composite(look.card.backgroundColor, b));

  it('keeps body and soft text readable on the background', () => {
    for (const b of behind) {
      expect(contrastRatio(c.text, b)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(c.textSoft, b)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('keeps body, soft and highlight text readable on cards', () => {
    for (const face of cardFaces) {
      expect(contrastRatio(c.text, face)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(c.textSoft, face)).toBeGreaterThanOrEqual(AA);
      expect(contrastRatio(c.accentText, face)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('keeps button text readable', () => {
    expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(c.onAccent, c.accent)).toBeGreaterThanOrEqual(AA);
    for (const b of behind) {
      const secondary = composite(look.secondaryButton.backgroundColor, composite(look.card.backgroundColor, b));
      expect(contrastRatio(c.text, secondary)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('keeps text readable on a selected choice and on a notice', () => {
    for (const face of cardFaces) {
      expect(contrastRatio(c.text, composite(look.selected.backgroundColor, face))).toBeGreaterThanOrEqual(AA);
    }
    expect(contrastRatio(c.text, c.noticeSoft)).toBeGreaterThanOrEqual(AA);
    expect(contrastRatio(c.notice, c.noticeSoft)).toBeGreaterThanOrEqual(AA);
  });

  it('keeps inputs readable', () => {
    for (const b of behind) {
      expect(contrastRatio(c.text, composite(look.input.backgroundColor, b))).toBeGreaterThanOrEqual(AA);
    }
  });

  it('blurs only when the style is glass and the phone can', () => {
    const glassy = style === 'glass' || style === 'liquid';
    expect(look.blur !== null).toBe(glassy && blur);
  });

  it('casts shadows only in Soft and Clay', () => {
    const shadowed = [look.card, look.primaryButton, look.secondaryButton, look.input, look.selected].some(
      (s) => s.boxShadow !== undefined,
    );
    expect(shadowed).toBe(style === 'soft' || style === 'clay');
  });

  it('shows coloured light behind the surfaces only in Glass and Liquid glass', () => {
    expect(look.backdrop.glows.length > 0).toBe(style === 'glass' || style === 'liquid');
  });

  it('keeps Flat flat: 1px line border, opaque card', () => {
    if (style !== 'flat') return;
    expect(look.card.borderWidth).toBe(1);
    expect(look.card.borderColor).toBe(c.line);
    expect(look.card.backgroundColor).toBe(c.surface);
  });

  it('keeps targets pill-shaped', () => {
    expect(look.radius.pill).toBeGreaterThanOrEqual(999);
  });
});

describe('palettes', () => {
  it('marks Night dark and Classic light, for the status bar', () => {
    expect(palettes.night.scheme).toBe('dark');
    expect(palettes.classic.scheme).toBe('light');
  });

  it('gives a look a stable key, so styles can be cached per look', () => {
    expect(buildLook('night', 'glass', { blur: true }).key).toBe('night.glass.blur');
    expect(buildLook('classic', 'flat', { blur: false }).key).toBe('classic.flat');
  });
});
