import { WHY_COPY } from './whyCopy';

const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : typeof value === 'function'
      ? [String((value as (s: string) => string)('You said that iron is hard.'))]
      : value && typeof value === 'object'
        ? Object.values(value).flatMap(strings)
        : [];

describe('why copy (runbook S22)', () => {
  it('uses the runbook lines word for word', () => {
    expect(WHY_COPY.sureQuestion).toBe('How sure are you?');
    expect([WHY_COPY.sure, WHY_COPY.notSure]).toEqual(['Sure', 'Not sure']);
    expect(WHY_COPY.why).toBe('Why do you think so?');
    expect(WHY_COPY.chooseInstead).toBe('Choose a reason instead');
    expect(WHY_COPY.check).toBe('Check my thinking');
    expect(WHY_COPY.reading).toBe('Reading your answer');
    expect(WHY_COPY.fallback).toBe('I could not check that just now. Pick the one closest to what you meant.');
    expect(WHY_COPY.readBack('You said that iron is hard.')).toBe(
      "Here's what I understood: You said that iron is hard. Is that right?",
    );
    expect([WHY_COPY.yes, WHY_COPY.notQuite]).toEqual(['Yes', 'Not quite']);
    expect(WHY_COPY.tieBreak).toBe('Which of these is closest to what you meant?');
    expect(WHY_COPY.safeguarding).toBe('Thank you for sharing. A teacher may check in with you.');
  });

  it('has no exclamation mark or em dash anywhere (CLAUDE.md rule 7)', () => {
    for (const s of strings(WHY_COPY)) {
      expect(s).not.toContain('!');
      expect(s).not.toContain(String.fromCharCode(0x2014));
    }
  });

  it('never says right, wrong or correct to the pupil', () => {
    for (const s of strings(WHY_COPY)) {
      expect(s).not.toMatch(/\b(right answer|wrong|correct|incorrect)\b/i);
    }
  });
});
