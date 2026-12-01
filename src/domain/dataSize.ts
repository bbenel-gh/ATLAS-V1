/**
 * Download size and free space (runbook S38 items 2 and 3; specs/prd.md
 * section 11 "Data use"). Megabytes are 1,000,000 bytes, as phones show them.
 */

const MB = 1_000_000;

/** The topic must fit with this much left over, so the phone keeps working. */
export const SPACE_MARGIN_BYTES = 50 * MB;

const good = (n: number) => Number.isFinite(n) && n > 0;

/** Megabytes with one decimal, for "This topic needs <size> MB". A real file never shows 0.0. */
export function formatMb(bytes: number): string {
  if (!good(bytes)) return '0.0';
  return Math.max(0.1, Math.round(bytes / (MB / 10)) / 10).toFixed(1);
}

/** The total of the sizes, skipping any that cannot be read. */
export function sumBytes(sizes: readonly number[]): number {
  return sizes.reduce((total, n) => (good(n) ? total + n : total), 0);
}

/**
 * Whole megabytes the phone still needs (rounded up), or null when it has
 * room for the topic plus the margin. A phone that does not say how much
 * space it has is not blocked: the download itself will stop calmly if it
 * runs out.
 */
export function spaceShortMb(r: { needBytes: number; freeBytes: number | null }): number | null {
  if (r.freeBytes === null || !Number.isFinite(r.freeBytes) || r.freeBytes < 0) return null;
  const short = Math.max(0, r.needBytes) + SPACE_MARGIN_BYTES - r.freeBytes;
  return short > 0 ? Math.ceil(short / MB) : null;
}
