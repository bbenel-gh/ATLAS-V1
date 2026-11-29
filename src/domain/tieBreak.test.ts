/**
 * S22 tie-break and fallback rules (runbook S22 items 3 and 5; specs/prd.md
 * FR-17, FR-18, FR-22; CLAUDE.md rules 3, 5, 14; D-56).
 * Written before src/domain/tieBreak.ts.
 *
 * The phone shows the outcome by the same rule the server saves (resolveAttempt,
 * D-29). The phone never holds the accepted answers (D-55): only which tap
 * option is correct (D-56).
 */
import type { CheckResult } from './aiSchemas';
import { phoneItem, sidesToAsk, finalVerdict, twoTapCheck, type PhoneCheckItem } from './tieBreak';

const item: PhoneCheckItem = {
  tapOptions: ['It is hard', 'It is shiny', 'It is heavy'],
  tapCorrect: [true, false, false],
  reasonOptions: [
    { text: 'Hard things keep their shape when hit', code: null },
    { text: 'Heavy things are always strong', code: '1B-M1' },
    { text: 'Shiny things are metal', code: '1B-M2' },
  ],
};

const ai = (over: Partial<CheckResult> = {}): CheckResult => ({
  answerCorrect: 'yes',
  reasoningSound: 'yes',
  misconceptionCodes: [],
  readBack: 'You said that iron is hard.',
  safeguarding: false,
  ...over,
});

const typed = {
  answerText: 'iron is strong',
  answerMode: 'typing' as const,
  reasonText: 'because it is heavy',
  reasonMode: 'typing' as const,
};

describe('phoneItem', () => {
  it('takes the accepted answers from the correct-tap flags only', () => {
    const p = phoneItem(item);
    expect(p.acceptedAnswers).toEqual(['It is hard']);
    expect(p.tapOptions).toEqual(item.tapOptions);
    expect(p.reasonOptions).toEqual(item.reasonOptions);
  });

  it('has no accepted answer when the flags are missing or short', () => {
    expect(phoneItem({ ...item, tapCorrect: [] }).acceptedAnswers).toEqual([]);
  });
});

describe('sidesToAsk', () => {
  it('asks nothing when both verdicts are firm', () => {
    expect(sidesToAsk(ai(), 'typing', 'typing')).toEqual({ answer: false, reason: false, why: null });
    expect(sidesToAsk(ai({ answerCorrect: 'no', reasoningSound: 'no' }), 'typing', 'typing')).toEqual({
      answer: false,
      reason: false,
      why: null,
    });
  });

  it('asks only the reason when only the reasoning is unsure', () => {
    expect(sidesToAsk(ai({ reasoningSound: 'unsure' }), 'typing', 'typing')).toEqual({ answer: false, reason: true, why: 'unsure' });
  });

  it('asks only the answer when only the answer is unsure', () => {
    expect(sidesToAsk(ai({ answerCorrect: 'unsure' }), 'typing', 'typing')).toEqual({ answer: true, reason: false, why: 'unsure' });
  });

  it('asks both when both are unsure', () => {
    expect(sidesToAsk(ai({ answerCorrect: 'unsure', reasoningSound: 'unsure' }), 'typing', 'typing')).toEqual({
      answer: true,
      reason: true,
      why: 'unsure',
    });
  });

  it('never asks a side the pupil already tapped', () => {
    expect(sidesToAsk(ai({ answerCorrect: 'unsure', reasoningSound: 'unsure' }), 'tap', 'typing')).toEqual({
      answer: false,
      reason: true,
      why: 'unsure',
    });
    expect(sidesToAsk(ai({ answerCorrect: 'unsure', reasoningSound: 'unsure' }), 'tap', 'tap')).toEqual({
      answer: false,
      reason: false,
      why: null,
    });
  });

  it('asks nothing after a safeguarding check (rule 14)', () => {
    expect(sidesToAsk(ai({ answerCorrect: 'unsure', reasoningSound: 'unsure', safeguarding: true }), 'typing', 'typing')).toEqual({
      answer: false,
      reason: false,
      why: null,
    });
  });

  it('on a fallback asks every typed side (rule 5)', () => {
    expect(sidesToAsk(null, 'typing', 'typing')).toEqual({ answer: true, reason: true, why: 'fallback' });
    expect(sidesToAsk(null, 'tap', 'typing')).toEqual({ answer: false, reason: true, why: 'fallback' });
    expect(sidesToAsk(null, 'typing', 'tap')).toEqual({ answer: true, reason: false, why: 'fallback' });
    expect(sidesToAsk(null, 'tap', 'tap')).toEqual({ answer: false, reason: false, why: null });
  });
});

describe('twoTapCheck', () => {
  it('judges two taps on the phone with a read-back made from the chosen texts', () => {
    const r = twoTapCheck(item, 'It is hard', 'tap', 'Hard things keep their shape when hit', 'tap');
    expect(r).toEqual({
      answerCorrect: 'yes',
      reasoningSound: 'yes',
      misconceptionCodes: [],
      readBack: 'You said "It is hard" because hard things keep their shape when hit.',
      safeguarding: false,
    });
  });

  it('gives the tap reason its misconception code', () => {
    const r = twoTapCheck(item, 'It is heavy', 'tap', 'Heavy things are always strong', 'tap');
    expect(r?.answerCorrect).toBe('no');
    expect(r?.reasoningSound).toBe('no');
    expect(r?.misconceptionCodes).toEqual(['1B-M1']);
  });

  it('returns null when either side was typed, so the AI checks it', () => {
    expect(twoTapCheck(item, 'iron', 'typing', 'Hard things keep their shape when hit', 'tap')).toBeNull();
    expect(twoTapCheck(item, 'It is hard', 'tap', 'it is hard', 'typing')).toBeNull();
  });

  it('returns null for a tap that is not one of the options', () => {
    expect(twoTapCheck(item, 'It is soft', 'tap', 'Hard things keep their shape when hit', 'tap')).toBeNull();
    expect(twoTapCheck(item, 'It is hard', 'tap', 'Because', 'tap')).toBeNull();
  });
});

describe('finalVerdict', () => {
  it('passes firm AI verdicts and codes through', () => {
    const v = finalVerdict({
      item,
      ...typed,
      check: ai({ answerCorrect: 'yes', reasoningSound: 'no', misconceptionCodes: ['1B-M1'] }),
      tapAnswer: null,
      tapReason: null,
    });
    expect(v).toEqual({ kind: 'judged', answerCorrect: true, reasoningSound: false, codes: ['1B-M1'], borderline: false });
  });

  it('lets the tapped reason decide an unsure reasoning, and marks it borderline (FR-22)', () => {
    const sound = finalVerdict({
      item,
      ...typed,
      check: ai({ reasoningSound: 'unsure' }),
      tapAnswer: null,
      tapReason: 'Hard things keep their shape when hit',
    });
    expect(sound).toEqual({ kind: 'judged', answerCorrect: true, reasoningSound: true, codes: [], borderline: true });

    const wrong = finalVerdict({
      item,
      ...typed,
      check: ai({ reasoningSound: 'unsure' }),
      tapAnswer: null,
      tapReason: 'Shiny things are metal',
    });
    expect(wrong).toEqual({ kind: 'judged', answerCorrect: true, reasoningSound: false, codes: ['1B-M2'], borderline: true });
  });

  it('lets the tapped answer decide an unsure answer', () => {
    const v = finalVerdict({ item, ...typed, check: ai({ answerCorrect: 'unsure' }), tapAnswer: 'It is shiny', tapReason: null });
    expect(v).toEqual({ kind: 'judged', answerCorrect: false, reasoningSound: true, codes: [], borderline: true });
  });

  it('judges fallback taps on the phone, never borderline (no AI result)', () => {
    const v = finalVerdict({ item, ...typed, check: null, tapAnswer: 'It is hard', tapReason: 'Heavy things are always strong' });
    expect(v).toEqual({ kind: 'judged', answerCorrect: true, reasoningSound: false, codes: ['1B-M1'], borderline: false });
  });

  it('judges the pupil own taps without any check', () => {
    const v = finalVerdict({
      item,
      answerText: 'It is hard',
      answerMode: 'tap',
      reasonText: 'Hard things keep their shape when hit',
      reasonMode: 'tap',
      check: null,
      tapAnswer: null,
      tapReason: null,
    });
    expect(v).toEqual({ kind: 'judged', answerCorrect: true, reasoningSound: true, codes: [], borderline: false });
  });

  it('gives no verdict after a safeguarding check (rule 14)', () => {
    const v = finalVerdict({ item, ...typed, check: ai({ safeguarding: true }), tapAnswer: null, tapReason: null });
    expect(v).toEqual({ kind: 'unjudged', safeguarding: true });
  });

  it('gives no verdict while a side is still unsure with no tap', () => {
    const v = finalVerdict({ item, ...typed, check: ai({ reasoningSound: 'unsure' }), tapAnswer: null, tapReason: null });
    expect(v).toEqual({ kind: 'unjudged', safeguarding: false });
  });

  it('refuses a tap that is not one of the options', () => {
    const v = finalVerdict({ item, ...typed, check: null, tapAnswer: 'It is soft', tapReason: 'Shiny things are metal' });
    expect(v).toEqual({ kind: 'invalid' });
  });

  it('never returns unsure', () => {
    const all = ['yes', 'no', 'unsure'] as const;
    for (const a of all) {
      for (const r of all) {
        const v = finalVerdict({
          item,
          ...typed,
          check: ai({ answerCorrect: a, reasoningSound: r }),
          tapAnswer: 'It is hard',
          tapReason: 'Shiny things are metal',
        });
        expect(v.kind).toBe('judged');
        if (v.kind === 'judged') {
          expect(typeof v.answerCorrect).toBe('boolean');
          expect(typeof v.reasoningSound).toBe('boolean');
        }
      }
    }
  });
});
