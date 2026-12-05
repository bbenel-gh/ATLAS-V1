import { composite, contrastRatio, hueOf, parseColour, withAlpha } from './colour';

describe('parseColour', () => {
  it('reads 6-digit hex as opaque', () => {
    expect(parseColour('#FF3D9A')).toEqual({ r: 255, g: 61, b: 154, a: 1 });
  });

  it('reads rgba with alpha', () => {
    expect(parseColour('rgba(11, 26, 63, 0.5)')).toEqual({ r: 11, g: 26, b: 63, a: 0.5 });
  });

  it('refuses anything else', () => {
    expect(() => parseColour('red')).toThrow();
    expect(() => parseColour('#FFF')).toThrow();
  });
});

describe('withAlpha', () => {
  it('writes an rgba string from a hex token', () => {
    expect(withAlpha('#0B1A3F', 0.4)).toBe('rgba(11, 26, 63, 0.4)');
  });

  it('keeps alpha between 0 and 1', () => {
    expect(() => withAlpha('#0B1A3F', 1.2)).toThrow();
    expect(() => withAlpha('#0B1A3F', -0.1)).toThrow();
  });
});

describe('composite', () => {
  it('returns the top colour when it is opaque', () => {
    expect(composite('#FF3D9A', '#0B1A3F')).toBe('#FF3D9A');
  });

  it('mixes a see-through colour over an opaque one', () => {
    expect(composite('rgba(255, 255, 255, 0.5)', '#000000')).toBe('#808080');
  });

  it('needs an opaque bottom colour', () => {
    expect(() => composite('#FFFFFF', 'rgba(0, 0, 0, 0.5)')).toThrow();
  });
});

describe('contrastRatio', () => {
  it('is 21 for black on white and 1 for a colour on itself', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#2E5BFF', '#2E5BFF')).toBeCloseTo(1, 5);
  });

  it('does not depend on order', () => {
    expect(contrastRatio('#FFFFFF', '#0B1A3F')).toBeCloseTo(contrastRatio('#0B1A3F', '#FFFFFF'), 10);
  });
});

describe('hueOf', () => {
  it('returns null for greys', () => {
    expect(hueOf('#808080')).toBeNull();
    expect(hueOf('#FFFFFF')).toBeNull();
  });

  it('places colours on the wheel', () => {
    expect(Math.round(hueOf('#FF0000')!)).toBe(0);
    expect(Math.round(hueOf('#00FF00')!)).toBe(120);
    expect(Math.round(hueOf('#0000FF')!)).toBe(240);
    expect(Math.round(hueOf('#FF3D9A')!)).toBe(331);
  });
});
