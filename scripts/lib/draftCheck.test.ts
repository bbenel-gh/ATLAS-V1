/**
 * Release guard (runbook S41; specs/prd.md section 12; D-79): no "DRAFT:" text
 * goes to pupils. content:import -- --prod and content:check -- --release
 * refuse while any is left. Written before scripts/lib/draftCheck.ts.
 */
import { draftPaths, refuseDraftsForProd } from './draftCheck';

const content = {
  topic: { title: 'Materials' },
  segments: [
    { code: '1A', title: 'DRAFT: Metals', checkQuestions: [{ question: 'Why?', tapOptions: ['a', 'DRAFT: b', 'c'] }] },
    { code: '1B', title: 'Plastics', note: 'Not a DRAFT: marker in the middle' },
  ],
  exam: { paperA: [{ question: '  DRAFT: leading spaces count too' }] },
};

describe('draftPaths', () => {
  it('lists every text that starts with DRAFT:, by its place in the file', () => {
    expect(draftPaths(content)).toEqual([
      'segments[0].title',
      'segments[0].checkQuestions[0].tapOptions[1]',
      'exam.paperA[0].question',
    ]);
  });

  it('nothing when the content is final', () => {
    expect(draftPaths({ a: ['x', { b: 'y' }], n: 3, t: true, z: null })).toEqual([]);
  });
});

describe('refuseDraftsForProd', () => {
  it('refuses with the count and the first places', () => {
    expect(() => refuseDraftsForProd(content)).toThrow('Refusing to import to prod: 3 texts still start with "DRAFT:" (segments[0].title, segments[0].checkQuestions[0].tapOptions[1], exam.paperA[0].question).');
  });

  it('shows at most 5 places', () => {
    const many = { list: Array.from({ length: 8 }, () => 'DRAFT: x') };
    expect(() => refuseDraftsForProd(many)).toThrow('8 texts still start with "DRAFT:" (list[0], list[1], list[2], list[3], list[4], and 3 more)');
  });

  it('final content passes', () => {
    expect(() => refuseDraftsForProd({ a: 'final' })).not.toThrow();
  });
});
