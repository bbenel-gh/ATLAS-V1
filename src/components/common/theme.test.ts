import { board, borderWidth, fonts, radius, spacing, typography } from './theme';
import { palettes } from './themes';

/**
 * These values are quoted from CLAUDE.md "Look" (D-85). The test exists so a
 * token cannot drift, and so nobody can add an ad-hoc colour without this
 * failing. If a token genuinely has to change, CLAUDE.md changes first, and
 * only Bright may change CLAUDE.md.
 */

const TOKEN_NAMES = [
  'bg',
  'surface',
  'raised',
  'text',
  'textSoft',
  'primary',
  'onPrimary',
  'accent',
  'accentText',
  'onAccent',
  'accentSoft',
  'line',
  'notice',
  'noticeSoft',
];

describe('palette colour tokens', () => {
  it('Night matches CLAUDE.md exactly', () => {
    expect(palettes.night.c).toEqual({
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
    });
  });

  it('Classic matches CLAUDE.md exactly', () => {
    expect(palettes.classic.c).toEqual({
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
    });
  });

  it('has exactly the named tokens in every palette, no more', () => {
    for (const palette of Object.values(palettes)) {
      expect(Object.keys(palette.c).sort()).toEqual([...TOKEN_NAMES].sort());
    }
  });
});

/** Every app colour, from every palette, keyed by palette and token name. */
const colors: Record<string, string> = Object.fromEntries(
  Object.entries(palettes).flatMap(([id, p]) => Object.entries(p.c).map(([k, v]) => [`${id}.${k}`, v])),
);

describe('board colour tokens', () => {
  it('matches CLAUDE.md exactly', () => {
    expect(board).toEqual({
      board: '#F6F0E6',
      boardInk: '#1C2740',
      boardMuted: '#6B6558',
      boardLine: '#E4DCCB',
    });
  });

  it('has no colour outside the four named tokens', () => {
    expect(Object.keys(board)).toHaveLength(4);
  });

  it('keeps the board palette separate from the app palette', () => {
    const appValues = Object.values(colors) as string[];
    for (const boardValue of Object.values(board) as string[]) {
      expect(appValues).not.toContain(boardValue);
    }
  });
});

describe('colour format', () => {
  it('uses 6-digit uppercase hex everywhere', () => {
    for (const value of [...Object.values(colors), ...Object.values(board)]) {
      expect(value).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});

describe('typography', () => {
  it('uses Inter for body, Fraunces for headings, IBM Plex Mono for labels', () => {
    expect(fonts.body).toMatch(/^Inter_/);
    expect(fonts.heading).toMatch(/^Fraunces_/);
    expect(fonts.label).toMatch(/^IBMPlexMono_/);
    expect(fonts.hand).toMatch(/^Caveat_/);
  });

  it('loads exactly the runbook S02 font set', () => {
    expect(Object.values(fonts).sort()).toEqual(
      [
        'Caveat_700Bold',
        'Fraunces_600SemiBold',
        'IBMPlexMono_500Medium',
        'Inter_400Regular',
        'Inter_600SemiBold',
      ].sort(),
    );
  });

  it('only uses registered fonts in text styles', () => {
    const registered = Object.values(fonts) as string[];
    for (const style of Object.values(typography)) {
      expect(registered).toContain(style.fontFamily);
    }
  });

  it('sets body text at 16px', () => {
    expect(typography.body.fontSize).toBe(16);
    expect(typography.body.fontFamily).toBe(fonts.body);
  });

  it('gives every text style a family and a size', () => {
    for (const style of Object.values(typography)) {
      expect(typeof style.fontFamily).toBe('string');
      expect(style.fontFamily.length).toBeGreaterThan(0);
      expect(style.fontSize).toBeGreaterThan(0);
      expect(style.lineHeight).toBeGreaterThanOrEqual(style.fontSize);
    }
  });
});

describe('spacing', () => {
  it('matches the runbook scale 4, 8, 12, 16, 24, 32', () => {
    expect(Object.values(spacing)).toEqual([4, 8, 12, 16, 24, 32]);
  });
});

/** Hue in degrees, 0 to 360. Returns null for a grey, which has no hue. */
function hueOf(hex: string): number | null {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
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

describe('no red anywhere', () => {
  // Runbook S02: "There is NO red in the theme. Do not add one."
  // CLAUDE.md: wrong answers are never shown in red, errors never flash red.
  // Burnt orange #A84500 sits at about 25 degrees and hot pink #FF3D9A at about
  // 331, so neither is red. A real red lands under 20 or over 340, so that is
  // what this rejects, in every palette (D-85).
  it('has no token in the red part of the colour wheel', () => {
    for (const [name, hex] of Object.entries({ ...colors, ...board })) {
      const hue = hueOf(hex);
      if (hue === null) continue;
      const nearRed = hue < 20 || hue > 340;
      expect({ name, hex, hue: Math.round(hue), nearRed }).toMatchObject({
        nearRed: false,
      });
    }
  });

  it('has no token named like an error colour', () => {
    for (const name of Object.keys({ ...colors, ...board })) {
      expect(name).not.toMatch(/red|danger|error|alert/i);
    }
  });
});

describe('shape', () => {
  it('uses a 1px line border', () => {
    expect(borderWidth).toBe(1);
  });

  it('keeps a pill radius for buttons and inputs', () => {
    expect(radius.pill).toBeGreaterThanOrEqual(999);
  });

  it('rounds cards at 16', () => {
    expect(radius.card).toBe(16);
  });
});
