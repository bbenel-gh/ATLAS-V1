/**
 * Tests for the marking status after hand-in (runbook S30 item 3; FR-30;
 * CLAUDE.md "Borderline theory marks show 'Being checked by a teacher'").
 * Written before the code.
 */
import { markingLines, parseMarkingStatus, shouldAskAgain } from './markingStatus';

describe('parseMarkingStatus', () => {
  test('reads the server reply', () => {
    expect(
      parseMarkingStatus({
        state: 'provisional',
        theory: [
          { number: 1, status: 'marked' },
          { number: 2, status: 'checking' },
        ],
      }),
    ).toEqual({ state: 'provisional', theory: [{ number: 1, status: 'marked' }, { number: 2, status: 'checking' }] });
  });

  test.each([null, undefined, {}, { state: 'done', theory: [] }, { state: 'final', theory: [{ number: 1, status: 'right' }] }])('%p is not a status', (raw) => {
    expect(parseMarkingStatus(raw)).toBeNull();
  });
});

describe('markingLines', () => {
  test('while marking: one calm line, no marks', () => {
    const lines = markingLines({ state: 'marking', theory: [{ number: 1, status: 'marking' }] });
    expect(lines).toEqual({ summary: 'Your theory answers are being marked.', questions: [] });
  });

  test('provisional: the score may go up, and each waiting question says "Being checked by a teacher"', () => {
    const lines = markingLines({
      state: 'provisional',
      theory: [
        { number: 1, status: 'marked' },
        { number: 2, status: 'checking' },
        { number: 3, status: 'checking' },
      ],
    });
    expect(lines.summary).toBe('Some answers are being checked by a teacher. Your score may go up.');
    expect(lines.questions).toEqual(['Theory question 2: Being checked by a teacher', 'Theory question 3: Being checked by a teacher']);
  });

  test('final: marked, nothing waits', () => {
    expect(markingLines({ state: 'final', theory: [{ number: 1, status: 'marked' }] })).toEqual({ summary: 'Your paper is marked.', questions: [] });
  });

  test('no line has an exclamation mark or a dash (rule 7)', () => {
    const all = (['marking', 'provisional', 'final'] as const).flatMap((state) => {
      const l = markingLines({ state, theory: [{ number: 1, status: 'checking' }] });
      return [l.summary, ...l.questions];
    });
    for (const line of all) expect(line).not.toMatch(/[!—–]/);
  });
});

describe('shouldAskAgain', () => {
  test('asks again while marking, for up to 5 minutes', () => {
    expect(shouldAskAgain('marking', 0)).toBe(true);
    expect(shouldAskAgain('marking', 4 * 60_000)).toBe(true);
    expect(shouldAskAgain('marking', 5 * 60_000 + 1)).toBe(false);
  });

  test('stops once provisional or final', () => {
    expect(shouldAskAgain('provisional', 0)).toBe(false);
    expect(shouldAskAgain('final', 0)).toBe(false);
  });

  test('asks again when the last ask failed (null)', () => {
    expect(shouldAskAgain(null, 1000)).toBe(true);
  });
});
