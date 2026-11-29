/**
 * Exam results (runbook S31; specs/prd.md FR-31 and FR-32; specs/framework.md
 * stage 7; CLAUDE.md rules 6, 7 and 14; D-69). Pure TypeScript.
 *
 * The top line is the score, then one card for every question where marks
 * were lost: the pupil's answer, what was credited, what was missing, a good
 * answer, and a link back to its part. Wrong answers are never shown as red
 * (the screen shows the pupil's answer in inkSoft and the good one in teal). A
 * theory answer still waiting for a teacher shows "Being checked by a teacher"
 * and no mark; an answer held for safeguarding shows only a neutral line.
 */

export type ItemStatus = 'marked' | 'checking' | 'marking' | 'held';

export type ResultItem = {
  /** The question's place in its section, from 1. */
  number: number;
  kind: 'objective' | 'theory';
  question: string;
  marks: number;
  awarded: number | null;
  status: ItemStatus;
  segmentCode: string | null;
  options: string[];
  chosen: number | null;
  correct: number | null;
  answer: string | null;
  credited: string[];
  missing: string[];
  suggested: string;
};

export type ResultsInput = {
  paper: 'A' | 'B';
  repeat: boolean;
  state: 'marking' | 'provisional' | 'final';
  total: number;
  max: number;
  items: ResultItem[];
};

export type ResultCard = {
  key: string;
  label: string;
  question: string;
  marksLine: string | null;
  yourAnswer: string | null;
  goodAnswer: string | null;
  credited: string[] | null;
  missing: string[] | null;
  note: string | null;
  watch: { segmentCode: string; label: string } | null;
};

export const RESULTS_COPY = {
  scored: (total: number, max: number) => `You scored ${total} out of ${max}.`,
  stillMarking: 'Your paper is still being marked. Your results will show here soon.',
  provisional: 'Some answers are being checked by a teacher. Your score may go up.',
  repeat: 'This was a repeat paper: the same questions as before, in a new order.',
  objectiveLabel: (n: number) => `Objective question ${n}`,
  theoryLabel: (n: number) => `Theory question ${n}`,
  marksLine: (awarded: number, marks: number) => `${awarded} of ${marks} ${marks === 1 ? 'mark' : 'marks'}`,
  noAnswer: 'No answer',
  checking: 'Being checked by a teacher',
  stillMarkingOne: 'Still being marked',
  held: 'Thank you for sharing. A teacher may check in with you.',
  watch: (code: string) => `Watch part ${code} again`,
} as const;

const lostMarks = (i: ResultItem) => i.status === 'marked' && typeof i.awarded === 'number' && i.awarded < i.marks;
const shown = (i: ResultItem) => lostMarks(i) || i.status === 'checking' || i.status === 'held';

function card(i: ResultItem): ResultCard {
  const key = `${i.kind}-${i.number}`;
  const label = i.kind === 'objective' ? RESULTS_COPY.objectiveLabel(i.number) : RESULTS_COPY.theoryLabel(i.number);
  if (i.status === 'held') {
    // Rule 14: no verdict for this answer, not even a good answer beside it.
    return { key, label, question: i.question, marksLine: null, yourAnswer: null, goodAnswer: null, credited: null, missing: null, note: RESULTS_COPY.held, watch: null };
  }
  const watch = i.segmentCode ? { segmentCode: i.segmentCode, label: RESULTS_COPY.watch(i.segmentCode) } : null;
  const checking = i.status === 'checking';
  const marksLine = checking || i.awarded === null ? null : RESULTS_COPY.marksLine(i.awarded, i.marks);
  if (i.kind === 'objective') {
    const yourAnswer = i.chosen === null ? RESULTS_COPY.noAnswer : (i.options[i.chosen] ?? RESULTS_COPY.noAnswer);
    const goodAnswer = i.correct === null ? null : (i.options[i.correct] ?? null);
    return { key, label, question: i.question, marksLine, yourAnswer, goodAnswer, credited: null, missing: null, note: null, watch };
  }
  const typed = (i.answer ?? '').trim();
  return {
    key,
    label,
    question: i.question,
    marksLine,
    yourAnswer: typed.length > 0 ? typed : RESULTS_COPY.noAnswer,
    goodAnswer: i.suggested.trim() || null,
    credited: checking ? null : i.credited,
    missing: checking ? null : i.missing,
    note: checking ? RESULTS_COPY.checking : null,
    watch,
  };
}

const bySection = (a: ResultItem, b: ResultItem) => (a.kind === b.kind ? a.number - b.number : a.kind === 'objective' ? -1 : 1);

export function buildResults(input: ResultsInput) {
  if (input.state === 'marking') {
    return { headline: RESULTS_COPY.stillMarking, provisionalNote: null, repeatNote: input.repeat ? RESULTS_COPY.repeat : null, cards: [] as ResultCard[], weakSegments: [] as string[] };
  }
  const items = [...input.items].sort(bySection);
  const weak = new Set(items.filter((i) => lostMarks(i) && i.segmentCode).map((i) => i.segmentCode as string));
  return {
    headline: RESULTS_COPY.scored(input.total, input.max),
    provisionalNote: input.state === 'provisional' ? RESULTS_COPY.provisional : null,
    repeatNote: input.repeat ? RESULTS_COPY.repeat : null,
    cards: items.filter(shown).map(card),
    weakSegments: [...weak].sort(),
  };
}

/** Weak parts the pupil has not worked on since the exam (no lesson attempt after it). Kept in step with exam_revision_segments. */
export function stillToRevise(weak: string[], revisedSince: string[]): string[] {
  const revised = new Set(revisedSince);
  return weak.filter((s) => !revised.has(s));
}

const partsText = (codes: string[]) => {
  if (codes.length === 1) return `part ${codes[0]}`;
  return `parts ${codes.slice(0, -1).join(', ')} and ${codes[codes.length - 1]}`;
};

/** A retake that did not go up, with no weak part revised in between: one gentle line, else null. */
export function retakeNudge(r: { previous: { percent: number; weakSegments: string[] } | null; percent: number; revisedSince: string[] }): string | null {
  if (!r.previous || r.previous.weakSegments.length === 0) return null;
  if (r.percent > r.previous.percent) return null;
  if (r.previous.weakSegments.some((s) => r.revisedSince.includes(s))) return null;
  return `It might help to look at ${partsText(r.previous.weakSegments)} again before your next try.`;
}

/** Sitting n (0 = the first): A, B, then A and B again as repeat papers in a new question order. Kept in step with start_exam. */
export function sittingFor(handedIn: number): { paper: 'A' | 'B'; repeat: boolean } {
  if (!Number.isInteger(handedIn) || handedIn < 0) throw new Error('the number of papers handed in must be a whole number, 0 or more');
  return { paper: handedIn % 2 === 0 ? 'A' : 'B', repeat: handedIn >= 2 };
}
