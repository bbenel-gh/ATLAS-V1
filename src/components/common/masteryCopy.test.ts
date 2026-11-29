import { readFileSync } from 'fs';
import { join } from 'path';

import { RESULTS_COPY } from '@/domain/results';

import { EXAM_COPY } from './examCopy';
import { MASTERY_COPY } from './masteryCopy';

/**
 * Runbook S32 items 3 and 4 (D-70): the celebration copy word for word, and
 * no "failed" anywhere a pupil reads results. Written before the copy.
 */

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : typeof v === 'function' ? [String((v as (...a: unknown[]) => unknown)('Materials', 1, 2))] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

describe('mastery copy', () => {
  it('is the runbook copy, word for word', () => {
    expect(MASTERY_COPY.title('Materials')).toBe('You have mastered Materials.');
    expect(MASTERY_COPY.body).toBe('You worked through every part and explained your thinking.');
    expect(MASTERY_COPY.back).toBe('Back to my lessons');
    expect(MASTERY_COPY.homeBadge).toBe('Mastered');
  });

  it('names a topic by its short name: "Diversity of Matter: Materials" is Materials', () => {
    expect(MASTERY_COPY.shortName('Diversity of Matter: Materials')).toBe('Materials');
    expect(MASTERY_COPY.shortName('Living things')).toBe('Living things');
    expect(MASTERY_COPY.shortName('')).toBe('this topic');
  });

  it('has no points, badges, streaks or loud words', () => {
    for (const s of strings(MASTERY_COPY)) {
      expect(s).not.toMatch(/\b(points?|badges?|streaks?|xp)\b|level up|amazing|awesome|!/i);
    }
  });
});

describe('no "failed" where a pupil reads results (runbook S32 item 4)', () => {
  it('in the results, exam and mastery copy', () => {
    for (const s of [...strings(RESULTS_COPY), ...strings(EXAM_COPY), ...strings(MASTERY_COPY)]) {
      expect(s).not.toMatch(/fail/i);
    }
  });

  it('on the results and celebration screens', () => {
    const root = join(__dirname, '..', '..', '..');
    for (const file of ['app/(lessons)/results/[id].tsx', 'app/(lessons)/mastered/[id].tsx', 'src/components/exam/ResultCard.tsx']) {
      expect(readFileSync(join(root, file), 'utf8')).not.toMatch(/fail/i);
    }
  });
});
