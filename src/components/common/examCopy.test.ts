import { EXAM_COPY } from './examCopy';

const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : typeof value === 'function'
      ? [0, 1, 3].map((n) => String((value as (a: number, b?: number) => string)(n, n)))
      : value && typeof value === 'object'
        ? Object.values(value).flatMap(strings)
        : [];

describe('exam copy (runbook S29)', () => {
  it('uses the runbook lines word for word', () => {
    expect(EXAM_COPY.unlocked).toBe('You have worked through every part. When you are ready, you can take the topic exam.');
    expect(EXAM_COPY.rules.move).toBe('You can move between questions in a section');
    expect(EXAM_COPY.rules.results).toBe('You will see your results after you finish');
    expect(EXAM_COPY.rules.timeUp).toBe('When time is up, a sound plays and your paper is handed in');
    expect(EXAM_COPY.start).toBe('Start exam');
    expect(EXAM_COPY.toTheory).toBe('Go to the theory section');
    expect(EXAM_COPY.handIn).toBe('Hand in my paper');
    expect(EXAM_COPY.timeIsUp).toBe('Time is up. Your paper has been handed in.');
    expect(EXAM_COPY.savedOffline).toBe('Your paper is saved. Results will show when you are back online.');
    expect(EXAM_COPY.leave).toBe('Leave the exam? Your time keeps running.');
  });

  it('counts plainly, in the singular and the plural', () => {
    expect(EXAM_COPY.marks(1)).toBe('1 mark');
    expect(EXAM_COPY.marks(5)).toBe('5 marks');
    expect(EXAM_COPY.rules.sections(10, 3)).toBe('10 objective questions, then 3 theory questions');
    expect(EXAM_COPY.rules.sections(1, 1)).toBe('1 objective question, then 1 theory question');
    expect(EXAM_COPY.rules.time(30)).toBe('30 minutes');
    expect(EXAM_COPY.rules.time(1)).toBe('1 minute');
    expect(EXAM_COPY.confirmHandIn(0)).toBe('Every question has an answer. Hand in your paper now?');
    expect(EXAM_COPY.confirmHandIn(1)).toBe('1 question has no answer yet. Hand in your paper now?');
    expect(EXAM_COPY.confirmHandIn(3)).toBe('3 questions have no answer yet. Hand in your paper now?');
    expect(EXAM_COPY.questionOf(2, 10)).toBe('Question 2 of 10');
  });

  it('has no exclamation mark or em dash anywhere (CLAUDE.md rule 7)', () => {
    for (const s of strings(EXAM_COPY)) {
      expect(s).not.toContain('!');
      expect(s).not.toContain(String.fromCharCode(0x2014));
    }
  });

  it('gives no feedback: never right, wrong or correct (FR-28)', () => {
    for (const s of strings(EXAM_COPY)) {
      expect(s).not.toMatch(/\b(right|wrong|correct|incorrect|well done)\b/i);
    }
  });
});
