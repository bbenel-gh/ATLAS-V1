/**
 * S22 steps after "Next" (runbook S22 items 1 to 6; specs/prd.md FR-15 to
 * FR-18, FR-22; CLAUDE.md rules 3, 5, 14; D-56). Written before
 * src/domain/whyFlow.ts.
 *
 * Sure or not sure (required), "Why do you think so?" every time, the check,
 * the read-back with one edit, and the tie-break or fallback taps. An event
 * that does not fit the step changes nothing.
 */
import type { CheckResult } from './aiSchemas';
import {
  canFinishPick,
  canSubmit,
  initialWhy,
  reasonOf,
  reduceWhy,
  type WhyEvent,
  type WhyState,
} from './whyFlow';

const ID = '11111111-1111-4111-8111-111111111111';
const ID2 = '22222222-2222-4222-8222-222222222222';

const ai = (over: Partial<CheckResult> = {}): CheckResult => ({
  answerCorrect: 'yes',
  reasoningSound: 'no',
  misconceptionCodes: ['1B-M1'],
  readBack: 'You said that iron is strong because it is heavy.',
  safeguarding: false,
  ...over,
});

const run = (s: WhyState, ...events: WhyEvent[]) => events.reduce(reduceWhy, s);
const typedReason = (s: WhyState) => run(s, { type: 'sure', sure: true }, { type: 'reasonTyped', text: 'because it is heavy' });

describe('sure or not sure', () => {
  it('starts on the sure step with nothing chosen', () => {
    const s = initialWhy(ID, 'typing');
    expect(s.step).toBe('sure');
    expect(s.sure).toBeNull();
    expect(s.attemptId).toBe(ID);
    expect(s.reason).toEqual({ mode: 'typing', text: '', tap: null });
  });

  it('moves to the reason once the pupil taps Sure or Not sure', () => {
    expect(run(initialWhy(ID, 'typing'), { type: 'sure', sure: false })).toMatchObject({ step: 'reason', sure: false });
  });

  it('may still be changed while giving the reason', () => {
    expect(run(initialWhy(ID, 'typing'), { type: 'sure', sure: false }, { type: 'sure', sure: true }).sure).toBe(true);
  });

  it('cannot be skipped: no reason or check before it', () => {
    const s = run(initialWhy(ID, 'typing'), { type: 'reasonTyped', text: 'x' }, { type: 'submit' });
    expect(s.step).toBe('sure');
    expect(s.reason.text).toBe('');
  });
});

describe('the reason', () => {
  it('types by default and can switch to the 3 reason options and back', () => {
    let s = typedReason(initialWhy(ID, 'typing'));
    expect(reasonOf(s)).toEqual({ text: 'because it is heavy', mode: 'typing' });
    s = run(s, { type: 'reasonMode', mode: 'tap' });
    expect(reasonOf(s)).toBeNull();
    s = run(s, { type: 'reasonTapped', option: 'Heavy things are always strong' });
    expect(reasonOf(s)).toEqual({ text: 'Heavy things are always strong', mode: 'tap' });
    s = run(s, { type: 'reasonMode', mode: 'typing' });
    expect(reasonOf(s)).toEqual({ text: 'because it is heavy', mode: 'typing' });
  });

  it('needs words before "Check my thinking"', () => {
    const s = run(initialWhy(ID, 'typing'), { type: 'sure', sure: true }, { type: 'reasonTyped', text: '   ' });
    expect(canSubmit(s)).toBe(false);
    expect(run(s, { type: 'submit' }).step).toBe('reason');
    expect(canSubmit(typedReason(initialWhy(ID, 'typing')))).toBe(true);
  });

  it('keeps at most 600 characters', () => {
    const s = run(initialWhy(ID, 'typing'), { type: 'sure', sure: true }, { type: 'reasonTyped', text: 'a'.repeat(700) });
    expect(s.reason.text).toHaveLength(600);
  });

  it('goes to checking on submit', () => {
    expect(run(typedReason(initialWhy(ID, 'typing')), { type: 'submit' }).step).toBe('checking');
  });
});

describe('the check and the read-back', () => {
  const checking = () => run(typedReason(initialWhy(ID, 'typing')), { type: 'submit' });

  it('shows the read-back after a check', () => {
    const s = run(checking(), { type: 'checked', result: ai() });
    expect(s.step).toBe('readBack');
    expect(s.check).toEqual(ai());
  });

  it('"Yes" confirms and finishes when nothing is unsure', () => {
    const s = run(checking(), { type: 'checked', result: ai() }, { type: 'readBackYes' });
    expect(s).toMatchObject({ step: 'done', readBackConfirmed: true });
  });

  it('"Not quite" allows one edit and one re-check with the same attempt id', () => {
    let s = run(checking(), { type: 'checked', result: ai() }, { type: 'readBackNotQuite' });
    expect(s).toMatchObject({ step: 'edit', edited: true });
    expect(reasonOf(s)?.text).toBe('because it is heavy');
    s = run(s, { type: 'reasonTyped', text: 'it does not bend easily' }, { type: 'submit' });
    expect(s.step).toBe('checking');
    s = run(s, { type: 'checked', result: ai({ reasoningSound: 'yes', misconceptionCodes: [] }) });
    // The second result is accepted: no second "Is that right?".
    expect(s).toMatchObject({ step: 'done', readBackConfirmed: false, attemptId: ID });
    expect(s.check?.reasoningSound).toBe('yes');
  });

  it('never allows a second edit', () => {
    const s = run(
      checking(),
      { type: 'checked', result: ai() },
      { type: 'readBackNotQuite' },
      { type: 'submit' },
      { type: 'checked', result: ai() },
      { type: 'readBackNotQuite' },
    );
    expect(s.step).toBe('done');
  });

  it('ignores a check result when not checking', () => {
    const s = typedReason(initialWhy(ID, 'typing'));
    expect(run(s, { type: 'checked', result: ai() })).toBe(s);
    expect(run(s, { type: 'fallback', attemptId: ID2 })).toBe(s);
    expect(run(s, { type: 'readBackYes' })).toBe(s);
  });
});

describe('unsure: the tie-break (FR-22)', () => {
  const unsure = (over: Partial<CheckResult>, answerMode: 'typing' | 'tap' = 'typing') =>
    run(typedReason(initialWhy(ID, answerMode)), { type: 'submit' }, { type: 'checked', result: ai(over) }, { type: 'readBackYes' });

  it('asks the unsure reasoning with the reason options', () => {
    const s = unsure({ reasoningSound: 'unsure' });
    expect(s.step).toBe('pick');
    expect(s.ask).toEqual({ answer: false, reason: true, why: 'unsure' });
    expect(canFinishPick(s)).toBe(false);
    const done = run(s, { type: 'pickReason', option: 'Hard things keep their shape when hit' }, { type: 'pickDone' });
    expect(done).toMatchObject({ step: 'done', tapReason: 'Hard things keep their shape when hit', tapAnswer: null });
  });

  it('asks the unsure answer with the answer options too', () => {
    const s = unsure({ answerCorrect: 'unsure', reasoningSound: 'unsure' });
    expect(s.ask).toEqual({ answer: true, reason: true, why: 'unsure' });
    const half = run(s, { type: 'pickAnswer', option: 'It is hard' }, { type: 'pickDone' });
    expect(half.step).toBe('pick');
    const done = run(half, { type: 'pickReason', option: 'Shiny things are metal' }, { type: 'pickDone' });
    expect(done).toMatchObject({ step: 'done', tapAnswer: 'It is hard', tapReason: 'Shiny things are metal' });
  });

  it('does not ask a tapped answer again', () => {
    expect(unsure({ answerCorrect: 'unsure' }, 'tap').step).toBe('done');
  });

  it('ignores a pick for a side that is not asked', () => {
    const s = unsure({ reasoningSound: 'unsure' });
    expect(run(s, { type: 'pickAnswer', option: 'It is hard' }).tapAnswer).toBeNull();
  });
});

describe('fallback (rule 5)', () => {
  it('asks every typed side, with a fresh attempt id and no read-back', () => {
    const s = run(typedReason(initialWhy(ID, 'typing')), { type: 'submit' }, { type: 'fallback', attemptId: ID2 });
    expect(s).toMatchObject({
      step: 'pick',
      fallback: true,
      check: null,
      attemptId: ID2,
      readBackConfirmed: null,
      ask: { answer: true, reason: true, why: 'fallback' },
    });
  });

  it('after an edit keeps "Not quite" on record', () => {
    const s = run(
      typedReason(initialWhy(ID, 'tap')),
      { type: 'submit' },
      { type: 'checked', result: ai() },
      { type: 'readBackNotQuite' },
      { type: 'submit' },
      { type: 'fallback', attemptId: ID2 },
    );
    expect(s).toMatchObject({ step: 'pick', readBackConfirmed: false, ask: { answer: false, reason: true, why: 'fallback' } });
  });

  it('an ordinary fallback is not a cap', () => {
    const s = run(typedReason(initialWhy(ID, 'typing')), { type: 'submit' }, { type: 'fallback', attemptId: ID2 });
    expect(s.capped).toBe(false);
  });

  it('S26: a daily cap fallback is marked capped and asks the same picks (rule 13)', () => {
    const s = run(typedReason(initialWhy(ID, 'typing')), { type: 'submit' }, { type: 'fallback', attemptId: ID2, capped: true });
    expect(s).toMatchObject({ step: 'pick', fallback: true, capped: true, ask: { answer: true, reason: true, why: 'fallback' } });
  });

  it('a tapped answer and a tapped reason never need the fallback picks', () => {
    const s = run(
      initialWhy(ID, 'tap'),
      { type: 'sure', sure: true },
      { type: 'reasonMode', mode: 'tap' },
      { type: 'reasonTapped', option: 'Shiny things are metal' },
      { type: 'submit' },
      { type: 'fallback', attemptId: ID2 },
    );
    expect(s.step).toBe('done');
  });
});

describe('events out of step change nothing', () => {
  it('ignores sure and reason changes once checking', () => {
    const s = run(typedReason(initialWhy(ID, 'typing')), { type: 'submit' });
    for (const e of [
      { type: 'sure', sure: false },
      { type: 'reasonTyped', text: 'other' },
      { type: 'reasonTapped', option: 'Shiny things are metal' },
      { type: 'reasonMode', mode: 'tap' },
      { type: 'submit' },
      { type: 'pickAnswer', option: 'It is hard' },
      { type: 'pickReason', option: 'Shiny things are metal' },
      { type: 'pickDone' },
    ] as WhyEvent[]) {
      expect(reduceWhy(s, e)).toBe(s);
    }
  });

  it('ignores a pick for the reason when only the answer is asked', () => {
    const s = run(
      typedReason(initialWhy(ID, 'typing')),
      { type: 'submit' },
      { type: 'checked', result: ai({ answerCorrect: 'unsure', reasoningSound: 'no' }) },
      { type: 'readBackYes' },
    );
    expect(s.ask).toEqual({ answer: true, reason: false, why: 'unsure' });
    expect(run(s, { type: 'pickReason', option: 'Shiny things are metal' }).tapReason).toBeNull();
  });
});

describe('safeguarding (rule 14)', () => {
  it('shows only the neutral step, with no read-back or tie-break', () => {
    const s = run(
      typedReason(initialWhy(ID, 'typing')),
      { type: 'submit' },
      { type: 'checked', result: ai({ safeguarding: true, reasoningSound: 'unsure' }) },
    );
    expect(s.step).toBe('safeguarding');
    expect(run(s, { type: 'readBackYes' })).toBe(s);
    expect(run(s, { type: 'readBackNotQuite' })).toBe(s);
  });
});

describe('the re-check: read-back shown, no edit (runbook S33 item 2)', () => {
  const checking = () => run(typedReason(initialWhy(ID, 'typing', { readBackEdit: false })), { type: 'submit' });

  it('the segment loop keeps the edit by default', () => {
    expect(initialWhy(ID, 'typing').readBackEdit).toBe(true);
  });

  it('still shows the read-back after a check', () => {
    expect(run(checking(), { type: 'checked', result: ai() }).step).toBe('readBack');
  });

  it('"Not quite" changes nothing', () => {
    const s = run(checking(), { type: 'checked', result: ai() });
    expect(run(s, { type: 'readBackNotQuite' })).toBe(s);
  });

  it('going on from the read-back finishes as "Yes" does', () => {
    const s = run(checking(), { type: 'checked', result: ai() }, { type: 'readBackYes' });
    expect(s).toMatchObject({ step: 'done', readBackConfirmed: true, edited: false });
  });

  it('an unsure verdict still asks for the tie-break taps', () => {
    const s = run(checking(), { type: 'checked', result: ai({ answerCorrect: 'unsure' }) }, { type: 'readBackYes' });
    expect(s.step).toBe('pick');
  });
});
