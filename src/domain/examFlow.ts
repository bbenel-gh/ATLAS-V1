/**
 * The exam on the phone (runbook S29; specs/prd.md FR-27 to FR-29; D-67).
 *
 * Objective section, then theory, one way: once in theory the objective
 * answers are fixed. Within a section the pupil moves freely (Previous, Next,
 * the question dots). No feedback of any kind before the paper is handed in.
 * Once handing in starts (by hand or at time up) nothing more can change.
 */

export const ANSWER_TEXT_MAX = 4000;

export type ExamSection = 'objective' | 'theory';
export type ExamItem = { id: string; kind: ExamSection; sortOrder: number; question: string; options: string[]; marks: number };
export type ExamAnswer = { kind: 'objective'; option: number } | { kind: 'theory'; text: string };
export type HandIn = 'none' | 'handingIn' | 'savedOffline' | 'handedIn';

export type ExamState = {
  section: ExamSection;
  index: number;
  answers: Record<string, ExamAnswer>;
  /** A question to the pupil before a one-way step. */
  confirm: 'theory' | 'handIn' | null;
  handIn: HandIn;
  /** Handed in by the timer, not by the pupil. */
  auto: boolean;
};

export type ExamEvent =
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'jump'; index: number }
  | { type: 'choose'; itemId: string; option: number }
  | { type: 'type'; itemId: string; text: string }
  | { type: 'askTheory' }
  | { type: 'goTheory' }
  | { type: 'askHandIn' }
  | { type: 'cancel' }
  | { type: 'handIn' }
  | { type: 'timeUp' }
  | { type: 'savedOffline' }
  | { type: 'handedIn' };

export function sectionItems(items: ExamItem[], section: ExamSection): ExamItem[] {
  return items.filter((i) => i.kind === section).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function initialExam(items: ExamItem[]): ExamState {
  const section: ExamSection = sectionItems(items, 'objective').length > 0 ? 'objective' : 'theory';
  return { section, index: 0, answers: {}, confirm: null, handIn: 'none', auto: false };
}

export function canAnswer(s: ExamState): boolean {
  return s.handIn === 'none';
}

const answered = (a: ExamAnswer | undefined) => (a === undefined ? false : a.kind === 'objective' || a.text.trim() !== '');

export function unansweredCount(items: ExamItem[], answers: Record<string, ExamAnswer>): number {
  return items.filter((i) => !answered(answers[i.id])).length;
}

export function reduceExam(s: ExamState, e: ExamEvent, items: ExamItem[]): ExamState {
  // After handing in starts, only the hand-in result moves the state on.
  if (s.handIn !== 'none') {
    if (e.type === 'savedOffline' && s.handIn === 'handingIn') return { ...s, handIn: 'savedOffline' };
    if (e.type === 'handedIn') return { ...s, handIn: 'handedIn' };
    return s;
  }
  const here = sectionItems(items, s.section);
  const hasTheory = s.section === 'objective' && sectionItems(items, 'theory').length > 0;
  switch (e.type) {
    case 'next':
      return { ...s, index: Math.min(s.index + 1, here.length - 1) };
    case 'previous':
      return { ...s, index: Math.max(s.index - 1, 0) };
    case 'jump':
      return Number.isInteger(e.index) && e.index >= 0 && e.index < here.length ? { ...s, index: e.index } : s;
    case 'choose': {
      const item = here.find((i) => i.id === e.itemId);
      if (!item || item.kind !== 'objective' || !Number.isInteger(e.option) || e.option < 0 || e.option >= item.options.length) return s;
      return { ...s, answers: { ...s.answers, [item.id]: { kind: 'objective', option: e.option } } };
    }
    case 'type': {
      const item = here.find((i) => i.id === e.itemId);
      if (!item || item.kind !== 'theory') return s;
      return { ...s, answers: { ...s.answers, [item.id]: { kind: 'theory', text: e.text.slice(0, ANSWER_TEXT_MAX) } } };
    }
    case 'askTheory':
      return hasTheory ? { ...s, confirm: 'theory' } : s;
    case 'goTheory':
      return hasTheory ? { ...s, section: 'theory', index: 0, confirm: null } : s;
    case 'askHandIn':
      return { ...s, confirm: 'handIn' };
    case 'cancel':
      return { ...s, confirm: null };
    case 'handIn':
      return { ...s, confirm: null, handIn: 'handingIn', auto: false };
    case 'timeUp':
      return { ...s, confirm: null, handIn: 'handingIn', auto: true };
    case 'savedOffline':
    case 'handedIn':
      return s;
  }
}
