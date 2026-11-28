/**
 * Keeping a typed box above the keyboard (D-58). Written before
 * src/domain/keyboard.ts.
 *
 * All numbers are in the scroll content's coordinates: fieldTop is the box's
 * top inside the page, scrollY how far the page is scrolled, visibleHeight
 * how much of the page shows above the keyboard.
 */
import { FIELD_MARGIN, scrollToShowField } from './keyboard';

const base = { fieldHeight: 96, scrollY: 0, visibleHeight: 400, margin: 24 };

describe('scrollToShowField', () => {
  it('uses a 24 point margin by default', () => {
    expect(FIELD_MARGIN).toBe(24);
  });

  it('a box already in view above the keyboard: no scroll', () => {
    expect(scrollToShowField({ ...base, fieldTop: 100 })).toBeNull();
    // Bottom exactly at the margin line still counts as in view.
    expect(scrollToShowField({ ...base, fieldTop: 400 - 24 - 96 })).toBeNull();
  });

  it('a box behind the keyboard: scrolls so its bottom sits the margin above the keyboard', () => {
    // Box from 600 to 696; it must end at scrollY + 400 - 24.
    expect(scrollToShowField({ ...base, fieldTop: 600 })).toBe(600 + 96 + 24 - 400);
  });

  it('works from a page that is already scrolled', () => {
    expect(scrollToShowField({ ...base, fieldTop: 900, scrollY: 300 })).toBe(900 + 96 + 24 - 400);
    expect(scrollToShowField({ ...base, fieldTop: 450, scrollY: 300 })).toBeNull();
  });

  it('a box taller than the space left keeps its top in view, where the words start', () => {
    expect(scrollToShowField({ ...base, fieldTop: 600, fieldHeight: 380 })).toBe(600 - 24);
  });

  it('a box above the view scrolls back up to it', () => {
    expect(scrollToShowField({ ...base, fieldTop: 100, scrollY: 500 })).toBe(100 - 24);
  });

  it('never scrolls above the top of the page', () => {
    expect(scrollToShowField({ ...base, fieldTop: 10, scrollY: 200 })).toBe(0);
  });

  it('with no keyboard space to show anything, does nothing', () => {
    expect(scrollToShowField({ ...base, fieldTop: 600, visibleHeight: 0 })).toBeNull();
    expect(scrollToShowField({ ...base, fieldTop: 600, visibleHeight: -50 })).toBeNull();
  });

  it('ignores numbers that are not real measurements', () => {
    expect(scrollToShowField({ ...base, fieldTop: Number.NaN })).toBeNull();
    expect(scrollToShowField({ ...base, fieldTop: 600, fieldHeight: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it('rounds to whole points', () => {
    expect(scrollToShowField({ ...base, fieldTop: 600.4 })).toBe(Math.round(600.4 + 96 + 24 - 400));
  });

  it('takes the default margin when none is given', () => {
    expect(scrollToShowField({ fieldTop: 600, fieldHeight: 96, scrollY: 0, visibleHeight: 400 })).toBe(600 + 96 + 24 - 400);
  });
});
