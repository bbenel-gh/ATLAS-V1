import {
  DEFAULT_APPEARANCE,
  PALETTE_IDS,
  STYLE_IDS,
  canBlur,
  parseAppearance,
  usesBlur,
  usesShadow,
} from './appearance';

const GB = 1024 ** 3;

describe('appearance choices', () => {
  it('offers two palettes and five styles', () => {
    expect(PALETTE_IDS).toEqual(['night', 'classic']);
    expect(STYLE_IDS).toEqual(['flat', 'glass', 'soft', 'clay', 'liquid']);
  });

  it('starts every pupil on Night with Flat (D-85)', () => {
    expect(DEFAULT_APPEARANCE).toEqual({ palette: 'night', style: 'flat' });
  });
});

describe('parseAppearance', () => {
  it('keeps a valid saved choice', () => {
    expect(parseAppearance('{"palette":"classic","style":"clay"}')).toEqual({ palette: 'classic', style: 'clay' });
  });

  it('falls back to the default when nothing is saved', () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
  });

  it('falls back to the default for broken text', () => {
    expect(parseAppearance('{not json')).toEqual(DEFAULT_APPEARANCE);
  });

  it('falls back per field when a palette or style no longer exists', () => {
    expect(parseAppearance('{"palette":"sunset","style":"glass"}')).toEqual({ palette: 'night', style: 'glass' });
    expect(parseAppearance('{"palette":"classic","style":"chrome"}')).toEqual({ palette: 'classic', style: 'flat' });
  });

  it('ignores extra fields and wrong types', () => {
    expect(parseAppearance('{"palette":3,"style":"soft","extra":true}')).toEqual({ palette: 'night', style: 'soft' });
    expect(parseAppearance('"night"')).toEqual(DEFAULT_APPEARANCE);
  });
});

describe('canBlur', () => {
  const android = { os: 'android' as const, reduceTransparency: false };

  it('blurs on iPhone', () => {
    expect(canBlur({ os: 'ios', apiLevel: null, totalMemoryBytes: null, reduceTransparency: false })).toBe(true);
  });

  it('never blurs when the phone asks to reduce transparency', () => {
    expect(canBlur({ os: 'ios', apiLevel: null, totalMemoryBytes: null, reduceTransparency: true })).toBe(false);
    expect(canBlur({ ...android, apiLevel: 34, totalMemoryBytes: 8 * GB, reduceTransparency: true })).toBe(false);
  });

  it('blurs on Android 12 or later with a 4 GB phone (which reports a little less)', () => {
    expect(canBlur({ ...android, apiLevel: 31, totalMemoryBytes: 3.6 * GB })).toBe(true);
    expect(canBlur({ ...android, apiLevel: 35, totalMemoryBytes: 8 * GB })).toBe(true);
  });

  it('uses the frosted fill on older Android', () => {
    expect(canBlur({ ...android, apiLevel: 30, totalMemoryBytes: 8 * GB })).toBe(false);
  });

  it('uses the frosted fill on Android with 3 GB or less', () => {
    expect(canBlur({ ...android, apiLevel: 33, totalMemoryBytes: 2.8 * GB })).toBe(false);
  });

  it('uses the frosted fill when the memory or version is unknown', () => {
    expect(canBlur({ ...android, apiLevel: 33, totalMemoryBytes: null })).toBe(false);
    expect(canBlur({ ...android, apiLevel: null, totalMemoryBytes: 8 * GB })).toBe(false);
  });

  it('never blurs on the web dashboard', () => {
    expect(canBlur({ os: 'web', apiLevel: null, totalMemoryBytes: null, reduceTransparency: false })).toBe(false);
  });
});

describe('what each style may use', () => {
  it('allows shadows only in Soft and Clay', () => {
    expect(STYLE_IDS.filter(usesShadow)).toEqual(['soft', 'clay']);
  });

  it('allows see-through surfaces and blur only in Glass and Liquid glass', () => {
    expect(STYLE_IDS.filter(usesBlur)).toEqual(['glass', 'liquid']);
  });
});
