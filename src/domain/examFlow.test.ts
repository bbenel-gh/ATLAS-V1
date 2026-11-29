/**
 * The exam on the phone (runbook S29; specs/prd.md FR-27 to FR-29; D-67).
 * Written before src/domain/examFlow.ts.
 *
 * Objective section, then theory, one way. Move freely within a section. No
 * feedback of any kind before the paper is handed in. At time up nothing more
 * can be answered and the paper is handed in.
 */
import {
  ANSWER_TEXT_MAX,
  canAnswer,
  initialExam,
  reduceExam,
  sectionItems,
  unansweredCount,
  type ExamEvent,
  type ExamItem,
  type ExamState,
} from './examFlow';

const obj = (n: number): ExamItem => ({ id: `o${n}`, kind: 'objective', sortOrder: n, question: `O${n}`, options: ['a', 'b', 'c', 'd'], marks: 1 });
const thy = (n: number): ExamItem => ({ id: `t${n}`, kind: 'theory', sortOrder: 10 + n, question: `T${n}`, options: [], marks: 5 });
// Given out of order on purpose: the sections follow sort order.
const ITEMS = [thy(2), obj(2), obj(1), thy(1), obj(3)];
const run = (events: ExamEvent[], s: ExamState = initialExam(ITEMS)) => events.reduce((st, e) => reduceExam(st, e, ITEMS), s);

describe('sections', () => {
  it('objective items first, then theory, each in sort order', () => {
    expect(sectionItems(ITEMS, 'objective').map((i) => i.id)).toEqual(['o1', 'o2', 'o3']);
    expect(sectionItems(ITEMS, 'theory').map((i) => i.id)).toEqual(['t1', 't2']);
  });

  it('starts on the first objective question, nothing answered', () => {
    expect(initialExam(ITEMS)).toEqual({
      section: 'objective', index: 0, answers: {}, confirm: null, handIn: 'none', auto: false,
    });
  });

  it('a paper with no objective items starts on theory', () => {
    expect(initialExam([thy(1)]).section).toBe('theory');
  });
});

describe('moving within a section', () => {
  it('next and previous stay inside the section', () => {
    const s = run([{ type: 'next' }, { type: 'next' }, { type: 'next' }]);
    expect(s.index).toBe(2);
    expect(run([{ type: 'previous' }]).index).toBe(0);
  });

  it('the dots jump to any question in the section, and nowhere else', () => {
    expect(run([{ type: 'jump', index: 2 }]).index).toBe(2);
    expect(run([{ type: 'jump', index: 7 }]).index).toBe(0);
    expect(run([{ type: 'jump', index: -1 }]).index).toBe(0);
  });
});

describe('answering', () => {
  it('chooses one option, and may change it', () => {
    const s = run([{ type: 'choose', itemId: 'o1', option: 2 }, { type: 'choose', itemId: 'o1', option: 0 }]);
    expect(s.answers).toEqual({ o1: { kind: 'objective', option: 0 } });
  });

  it('an option that does not exist is ignored', () => {
    expect(run([{ type: 'choose', itemId: 'o1', option: 4 }]).answers).toEqual({});
  });

  it('types a theory answer, cut to the database limit', () => {
    const s = run([{ type: 'goTheory' }, { type: 'type', itemId: 't1', text: 'x'.repeat(ANSWER_TEXT_MAX + 10) }]);
    expect(ANSWER_TEXT_MAX).toBe(4000);
    expect(s.answers.t1).toEqual({ kind: 'theory', text: 'x'.repeat(ANSWER_TEXT_MAX) });
  });

  it('answers for the other section, or for no item, are ignored', () => {
    expect(run([{ type: 'type', itemId: 't1', text: 'early' }]).answers).toEqual({});
    expect(run([{ type: 'choose', itemId: 'zz', option: 0 }]).answers).toEqual({});
    expect(run([{ type: 'choose', itemId: 't1', option: 0 }]).answers).toEqual({});
  });

  it('counts unanswered questions across the paper; an empty or blank text is unanswered', () => {
    const s = run([{ type: 'choose', itemId: 'o1', option: 1 }, { type: 'goTheory' }, { type: 'type', itemId: 't1', text: '   ' }]);
    expect(unansweredCount(ITEMS, s.answers)).toBe(4);
  });
});

describe('going to the theory section (one way)', () => {
  it('asks first; cancel stays where you were', () => {
    const asked = run([{ type: 'next' }, { type: 'askTheory' }]);
    expect(asked.confirm).toBe('theory');
    expect(reduceExam(asked, { type: 'cancel' }, ITEMS)).toMatchObject({ confirm: null, section: 'objective', index: 1 });
  });

  it('going on opens the first theory question', () => {
    expect(run([{ type: 'askTheory' }, { type: 'goTheory' }])).toMatchObject({ section: 'theory', index: 0, confirm: null });
  });

  it('objective answers cannot change after that', () => {
    const s = run([{ type: 'choose', itemId: 'o1', option: 1 }, { type: 'goTheory' }, { type: 'choose', itemId: 'o1', option: 3 }]);
    expect(s.answers.o1).toEqual({ kind: 'objective', option: 1 });
  });

  it('there is no way back to the objective section', () => {
    expect(run([{ type: 'goTheory' }, { type: 'previous' }])).toMatchObject({ section: 'theory', index: 0 });
  });

  it('a paper with no theory items has no theory section to go to', () => {
    const only = [obj(1)];
    expect(reduceExam(initialExam(only), { type: 'askTheory' }, only).confirm).toBeNull();
    expect(reduceExam(initialExam(only), { type: 'goTheory' }, only).section).toBe('objective');
  });
});

describe('handing in', () => {
  it('asks first, with the unanswered count; cancel carries on', () => {
    const asked = run([{ type: 'askHandIn' }]);
    expect(asked.confirm).toBe('handIn');
    expect(reduceExam(asked, { type: 'cancel' }, ITEMS)).toMatchObject({ confirm: null, handIn: 'none' });
  });

  it('confirming starts handing in, by hand', () => {
    expect(run([{ type: 'askHandIn' }, { type: 'handIn' }])).toMatchObject({ handIn: 'handingIn', auto: false, confirm: null });
  });

  it('time up hands in at once, automatically, closing any open question', () => {
    expect(run([{ type: 'askHandIn' }, { type: 'timeUp' }])).toMatchObject({ handIn: 'handingIn', auto: true, confirm: null });
  });

  it('nothing can be answered or moved once handing in has started', () => {
    const s = run([{ type: 'timeUp' }, { type: 'choose', itemId: 'o1', option: 1 }, { type: 'next' }, { type: 'goTheory' }]);
    expect(s).toMatchObject({ answers: {}, index: 0, section: 'objective' });
    expect(canAnswer(s)).toBe(false);
    expect(canAnswer(initialExam(ITEMS))).toBe(true);
  });

  it('time up after a hand-in by hand changes nothing', () => {
    expect(run([{ type: 'handIn' }, { type: 'timeUp' }])).toMatchObject({ handIn: 'handingIn', auto: false });
  });

  it('offline: saved on the phone, then handed in when the network returns', () => {
    const offline = run([{ type: 'handIn' }, { type: 'savedOffline' }]);
    expect(offline.handIn).toBe('savedOffline');
    expect(reduceExam(offline, { type: 'handedIn' }, ITEMS).handIn).toBe('handedIn');
  });

  it('handed in is final', () => {
    const done = run([{ type: 'handIn' }, { type: 'handedIn' }]);
    expect(reduceExam(done, { type: 'savedOffline' }, ITEMS).handIn).toBe('handedIn');
  });

  it('a hand-in result before handing in started is ignored', () => {
    expect(run([{ type: 'handedIn' }]).handIn).toBe('none');
    expect(run([{ type: 'savedOffline' }]).handIn).toBe('none');
  });
});
