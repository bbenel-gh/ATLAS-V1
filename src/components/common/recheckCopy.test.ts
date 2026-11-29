import { readFileSync } from 'fs';
import { join } from 'path';

import { RECHECK_COPY } from './recheckCopy';

/** Runbook S33 items 1, 4 and 5 (D-71): the copy word for word, no score and no "failed". Written before the copy. */

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : typeof v === 'function' ? [String((v as (...a: unknown[]) => unknown)('Materials', 1, 3))] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

describe('re-check copy', () => {
  it('is the runbook copy, word for word', () => {
    expect(RECHECK_COPY.intro('Materials')).toBe('Quick check on Materials. 3 questions. It takes about 2 minutes.');
    expect(RECHECK_COPY.start).toBe('Start');
    expect(RECHECK_COPY.later).toBe('Later today');
    expect(RECHECK_COPY.passed).toBe('Your learning has stayed with you. Well done for coming back to it.');
    expect(RECHECK_COPY.missed).toBe("Let's look at a few parts again.");
    expect(RECHECK_COPY.back).toBe('Back to my lessons');
  });

  it('says which question the pupil is on, never a score', () => {
    expect(RECHECK_COPY.progress(1, 3)).toBe('Question 1 of 3');
  });

  it('has no score, "failed", points or exclamation marks', () => {
    for (const s of strings(RECHECK_COPY)) {
      expect(s).not.toMatch(/fail|score|\b(points?|badges?|streaks?)\b|!|%/i);
    }
  });

  it('the re-check screen has no "fail" anywhere', () => {
    const root = join(__dirname, '..', '..', '..');
    expect(readFileSync(join(root, 'app/(lessons)/recheck/[id].tsx'), 'utf8')).not.toMatch(/fail/i);
  });
});
