/**
 * A third input mode, "photo" (runbook S40 items 1 and 4; D-78): the text a
 * pupil confirmed from a photo of their writing. Once confirmed it is typed
 * text in every rule (checked by the AI, tie-broken, queued, borderline), and
 * it is stored as input_mode "handwriting". Written before the code.
 */
import type { CheckResult } from './aiSchemas';
import { toInputMode } from './attempt';
import { checkInputSchema, isTypedMode, tapOnlyRefuses } from './check';
import { shouldQueueCheck } from './checkQueue';
import { draftReducer, emptyDraft, toAnswerRecord } from './segmentScreen';
import { sidesToAsk } from './tieBreak';
import { initialWhy, reasonOf, reduceWhy } from './whyFlow';

const unsure: CheckResult = {
  answerCorrect: 'unsure',
  reasoningSound: 'unsure',
  misconceptionCodes: [],
  readBack: 'You said metal carries heat.',
  safeguarding: false,
};

describe('isTypedMode', () => {
  it('typing and photo are words the pupil wrote; a tap is not', () => {
    expect(isTypedMode('typing')).toBe(true);
    expect(isTypedMode('photo')).toBe(true);
    expect(isTypedMode('tap')).toBe(false);
  });
});

describe('check input and tap-only', () => {
  const input = {
    pupil_id: '11111111-1111-4111-8111-111111111111',
    segment_code: '1B',
    try_number: 1,
    question_id: '22222222-2222-4222-8222-222222222222',
    answer_text: 'Metal conducts heat',
    answer_mode: 'photo',
    reason_text: 'because it got hot',
    reason_mode: 'photo',
  };

  it('ai-check takes photo as a mode', () => {
    expect(checkInputSchema.safeParse(input).success).toBe(true);
  });

  it('a tap-only question refuses photo text like typed text', () => {
    expect(tapOnlyRefuses(true, 'photo', 'tap')).toBe(true);
    expect(tapOnlyRefuses(true, 'tap', 'photo')).toBe(true);
    expect(tapOnlyRefuses(false, 'photo', 'photo')).toBe(false);
  });
});

describe('the database mode', () => {
  it('photo is stored as handwriting', () => {
    expect(toInputMode('photo')).toBe('handwriting');
    expect(toInputMode('typing')).toBe('typed');
    expect(toInputMode('tap')).toBe('tap');
  });
});

describe('tie-break and the check queue', () => {
  it('an unsure check on photo text asks for the tap, as for typed text', () => {
    expect(sidesToAsk(unsure, 'photo', 'photo')).toEqual({ answer: true, reason: true, why: 'unsure' });
    expect(sidesToAsk(null, 'photo', 'tap')).toEqual({ answer: true, reason: false, why: 'fallback' });
  });

  it('photo text is queued for a later check', () => {
    expect(shouldQueueCheck('photo', 'tap')).toBe(true);
    expect(shouldQueueCheck('tap', 'tap')).toBe(false);
  });
});

describe('the answer draft', () => {
  it('confirmed photo text fills the answer, in photo mode, and counts as settled', () => {
    const d = draftReducer({ ...emptyDraft, shownAt: 1000 }, { type: 'photoText', text: 'Metal conducts heat' });
    expect(d.mode).toBe('photo');
    expect(d.text).toBe('Metal conducts heat');
    expect(toAnswerRecord(d, 5000)).toEqual({ answer_text: 'Metal conducts heat', answer_mode: 'photo', changed_answer: false, time_taken_ms: 4000 });
  });

  it('editing the confirmed text keeps photo mode; switching to typing makes it typed', () => {
    let d = draftReducer(emptyDraft, { type: 'photoText', text: 'Metal' });
    d = draftReducer(d, { type: 'typed', text: 'Metal conducts' });
    expect(d.mode).toBe('photo');
    expect(toAnswerRecord(d, 0)?.answer_text).toBe('Metal conducts');
    d = draftReducer(d, { type: 'showTyping' });
    expect(d.mode).toBe('typing');
    expect(d.text).toBe('Metal conducts');
  });

  it('a photo answer different from an earlier settled one is a change', () => {
    let d = draftReducer(emptyDraft, { type: 'typed', text: 'Wood' });
    d = draftReducer(d, { type: 'blurred' });
    d = draftReducer(d, { type: 'photoText', text: 'Metal' });
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(true);
  });

  it('blurring a photo answer settles it, as for typing', () => {
    let d = draftReducer(emptyDraft, { type: 'photoText', text: 'Metal' });
    d = draftReducer(d, { type: 'typed', text: 'Plastic' });
    d = draftReducer(d, { type: 'blurred' });
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(true);
  });

  it('photo text is cut to the check limit', () => {
    expect(draftReducer(emptyDraft, { type: 'photoText', text: 'a'.repeat(900) }).text).toHaveLength(600);
  });
});

describe('the reason draft', () => {
  it('confirmed photo text becomes the reason, in photo mode', () => {
    let s = initialWhy('att-1', 'typing');
    s = reduceWhy(s, { type: 'sure', sure: true });
    s = reduceWhy(s, { type: 'reasonPhoto', text: 'because heat moves through metal' });
    expect(reasonOf(s)).toEqual({ text: 'because heat moves through metal', mode: 'photo' });
  });

  it('only while the reason can be edited', () => {
    const s = reduceWhy(initialWhy('att-1', 'typing'), { type: 'reasonPhoto', text: 'x' });
    expect(reasonOf(s)).toBeNull();
  });
});
