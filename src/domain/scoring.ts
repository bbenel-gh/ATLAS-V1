/**
 * Exam scoring (runbook S28 item 2; specs/prd.md FR-30; D-28, D-66).
 *
 * Pure, so the server marks objective items with it when the paper is
 * submitted and the answer key never reaches the phone before then. A value
 * that cannot be right (an option outside 0 to 3, a negative mark) is refused
 * rather than guessed, so a bad paper or a bad AI mark is caught, not hidden.
 */

export const OPTION_COUNT = 4;
const DEFAULT_OBJECTIVE_MARKS = 1;

/** correctOption is 0-based. marks: 1 unless the item says otherwise. */
export type ObjectiveItem = { id: string; correctOption: number; marks?: number };
/** The chosen option per item id; missing or null is unanswered. */
export type ObjectiveAnswers = Record<string, number | null | undefined>;

const isWholeAtLeast = (n: number, min: number) => Number.isInteger(n) && n >= min;

export function scoreObjective(items: ObjectiveItem[], answers: ObjectiveAnswers) {
  const perItem: Record<string, number> = {};
  let marks = 0;
  let max = 0;
  for (const item of items) {
    const worth = item.marks ?? DEFAULT_OBJECTIVE_MARKS;
    if (!isWholeAtLeast(worth, 1)) throw new Error(`item ${item.id} must be worth a whole mark or more`);
    const chosen = answers[item.id];
    if (chosen !== null && chosen !== undefined && !(isWholeAtLeast(chosen, 0) && chosen < OPTION_COUNT)) {
      throw new Error(`the answer to ${item.id} must be an option from 0 to ${OPTION_COUNT - 1}`);
    }
    const got = chosen === item.correctOption ? worth : 0;
    perItem[item.id] = got;
    marks += got;
    max += worth;
  }
  return { marks, max, perItem };
}

/** The scheme points awarded for one theory answer, never above the item's maximum. */
export function theoryItemMarks(schemePointResults: { awarded: number }[], itemMax: number): number {
  if (!isWholeAtLeast(itemMax, 1)) throw new Error('a theory item must be worth a whole mark or more');
  let sum = 0;
  for (const r of schemePointResults) {
    if (!isWholeAtLeast(r.awarded, 0)) throw new Error('an awarded mark must be a whole number, 0 or more');
    sum += r.awarded;
  }
  return Math.min(sum, itemMax);
}

/** The total and a whole percentage, rounded down (79.9% is 79, never 80). */
export function totalScore(objectiveMarks: number, theoryMarks: number, maxMarks: number) {
  if (!isWholeAtLeast(maxMarks, 1)) throw new Error('the paper must be worth a whole mark or more');
  if (!isWholeAtLeast(objectiveMarks, 0) || !isWholeAtLeast(theoryMarks, 0)) throw new Error('marks must be whole numbers, 0 or more');
  const total = objectiveMarks + theoryMarks;
  if (total > maxMarks) throw new Error('the total cannot be above the paper maximum');
  return { total, max: maxMarks, percent: Math.floor((total * 100) / maxMarks) };
}
