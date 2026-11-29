/**
 * Exam scoring (runbook S28 item 2; specs/prd.md FR-30; CLAUDE.md rule 10; D-28, D-66).
 * Written before src/domain/scoring.ts. Pure, so the server can mark objective
 * items with it on submission and the answer key never reaches the phone.
 */
import { scoreObjective, theoryItemMarks, totalScore, type ObjectiveItem } from './scoring';

const items: ObjectiveItem[] = [
  { id: 'o1', correctOption: 0 },
  { id: 'o2', correctOption: 3 },
  { id: 'o3', correctOption: 1 },
  { id: 'o4', correctOption: 2, marks: 2 },
];

describe('scoreObjective', () => {
  it('all unanswered: 0, and every item at 0', () => {
    expect(scoreObjective(items, {})).toEqual({ marks: 0, max: 5, perItem: { o1: 0, o2: 0, o3: 0, o4: 0 } });
  });

  it('an answer left empty (null) is unanswered', () => {
    expect(scoreObjective(items, { o1: null, o2: null }).marks).toBe(0);
  });

  it('all correct: 1 mark each, and the item that says 2 gives 2', () => {
    expect(scoreObjective(items, { o1: 0, o2: 3, o3: 1, o4: 2 })).toEqual({ marks: 5, max: 5, perItem: { o1: 1, o2: 1, o3: 1, o4: 2 } });
  });

  it('mixed: wrong options score 0', () => {
    expect(scoreObjective(items, { o1: 0, o2: 2, o3: 1, o4: 0 })).toEqual({ marks: 2, max: 5, perItem: { o1: 1, o2: 0, o3: 1, o4: 0 } });
  });

  it('answers to items not on the paper are ignored', () => {
    expect(scoreObjective(items, { o1: 0, other: 1 }).marks).toBe(1);
  });

  it('an option outside 0 to 3, or not a whole number, is refused', () => {
    expect(() => scoreObjective(items, { o1: 4 })).toThrow();
    expect(() => scoreObjective(items, { o1: -1 })).toThrow();
    expect(() => scoreObjective(items, { o1: 1.5 })).toThrow();
  });

  it('an item worth 0 or less is refused', () => {
    expect(() => scoreObjective([{ id: 'x', correctOption: 0, marks: 0 }], {})).toThrow();
  });
});

describe('theoryItemMarks', () => {
  it('partial theory: the sum of the scheme points awarded', () => {
    expect(theoryItemMarks([{ awarded: 2 }, { awarded: 0 }, { awarded: 1 }], 5)).toBe(3);
  });

  it('a result above the item maximum is capped at the maximum', () => {
    expect(theoryItemMarks([{ awarded: 3 }, { awarded: 3 }], 4)).toBe(4);
  });

  it('nothing awarded, or no scheme results: 0', () => {
    expect(theoryItemMarks([{ awarded: 0 }], 4)).toBe(0);
    expect(theoryItemMarks([], 4)).toBe(0);
  });

  it('a negative or part mark is refused', () => {
    expect(() => theoryItemMarks([{ awarded: -1 }], 4)).toThrow();
    expect(() => theoryItemMarks([{ awarded: 0.5 }], 4)).toThrow();
  });

  it('an item maximum of 0 or less is refused', () => {
    expect(() => theoryItemMarks([{ awarded: 1 }], 0)).toThrow();
  });
});

describe('totalScore', () => {
  it('adds the sections and gives a whole percentage', () => {
    expect(totalScore(8, 10, 20)).toEqual({ total: 18, max: 20, percent: 90 });
  });

  it('rounds down: 79.9% is 79, so a mark just under 80% never shows as 80', () => {
    expect(totalScore(799, 0, 1000)).toEqual({ total: 799, max: 1000, percent: 79 });
    expect(totalScore(2, 0, 3).percent).toBe(66);
  });

  it('all unanswered: 0%', () => {
    expect(totalScore(0, 0, 25)).toEqual({ total: 0, max: 25, percent: 0 });
  });

  it('full marks: 100%', () => {
    expect(totalScore(10, 15, 25).percent).toBe(100);
  });

  it('a maximum of 0, a total above the maximum, or a negative part is refused', () => {
    expect(() => totalScore(0, 0, 0)).toThrow();
    expect(() => totalScore(20, 6, 25)).toThrow();
    expect(() => totalScore(-1, 0, 25)).toThrow();
  });
});
