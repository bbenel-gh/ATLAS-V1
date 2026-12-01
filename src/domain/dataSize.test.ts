/**
 * Download size and free space (runbook S38 items 2 and 3). Written before
 * src/domain/dataSize.ts.
 */
import { formatMb, SPACE_MARGIN_BYTES, spaceShortMb, sumBytes } from './dataSize';

describe('formatMb', () => {
  it('shows megabytes with one decimal', () => {
    expect(formatMb(12_345_678)).toBe('12.3');
    expect(formatMb(150_000_000)).toBe('150.0');
  });

  it('rounds to the nearest tenth', () => {
    expect(formatMb(1_250_000)).toBe('1.3');
    expect(formatMb(1_240_000)).toBe('1.2');
  });

  it('never shows 0.0 for a real file', () => {
    expect(formatMb(1)).toBe('0.1');
    expect(formatMb(49_999)).toBe('0.1');
  });

  it('shows 0.0 for nothing, and for a broken count', () => {
    expect(formatMb(0)).toBe('0.0');
    expect(formatMb(-5)).toBe('0.0');
    expect(formatMb(Number.NaN)).toBe('0.0');
  });
});

describe('sumBytes', () => {
  it('adds the sizes, skipping broken ones', () => {
    expect(sumBytes([100, 200, Number.NaN, -1, 300])).toBe(600);
    expect(sumBytes([])).toBe(0);
  });
});

describe('spaceShortMb', () => {
  it('keeps a 50 MB margin', () => {
    expect(SPACE_MARGIN_BYTES).toBe(50_000_000);
  });

  it('is null when the phone has the topic plus 50 MB', () => {
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: 150_000_000 })).toBeNull();
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: 900_000_000 })).toBeNull();
  });

  it('gives the whole megabytes still missing, rounded up', () => {
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: 149_999_999 })).toBe(1);
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: 20_000_000 })).toBe(130);
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: 0 })).toBe(150);
  });

  it('asks only for the margin when nothing is left to download', () => {
    expect(spaceShortMb({ needBytes: 0, freeBytes: 60_000_000 })).toBeNull();
    expect(spaceShortMb({ needBytes: 0, freeBytes: 10_000_000 })).toBe(40);
  });

  it('is null when the phone does not say how much space it has, so the download is not blocked', () => {
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: null })).toBeNull();
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: Number.NaN })).toBeNull();
    expect(spaceShortMb({ needBytes: 100_000_000, freeBytes: -1 })).toBeNull();
  });
});
