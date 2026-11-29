/**
 * S21 segment screen rules (runbook S21; specs/prd.md FR-14, FR-15, FR-23;
 * specs/video-board.md P9; D-55). Written before src/domain/segmentScreen.ts.
 */
import { ATTEMPT_TIME_MAX_MS } from './attempt';
import { CHECK_TEXT_MAX } from './check';
import {
  canGoNext,
  draftReducer,
  emptyDraft,
  itemForTry,
  journey,
  planTry,
  toAnswerRecord,
  type AnswerDraft,
  type DraftEvent,
} from './segmentScreen';
import { initialSegmentState, type SegmentState } from './tries';

const versions = [
  { label: 'a', misconceptionTags: ['1B-M1'], interestTags: ['football'] },
  { label: 'b', misconceptionTags: ['1B-M2'], interestTags: ['farming'] },
];

const trying = (over: Partial<SegmentState> = {}): SegmentState => ({
  ...initialSegmentState,
  status: 'in_progress',
  phase: 'trying',
  round: 1,
  ...over,
});

describe('planTry', () => {
  it('before the segment starts, try 1 shows the first version by interests', () => {
    expect(planTry(initialSegmentState, versions, ['farming'])).toEqual({ kind: 'video', tryNumber: 1, label: 'b' });
  });

  it('try 1 with no interest match shows version a', () => {
    expect(planTry(trying(), versions, [])).toEqual({ kind: 'video', tryNumber: 1, label: 'a' });
  });

  it('try 2 picks the unseen version that matches the last codes', () => {
    const state = trying({ triesUsed: 1, versionsSeen: ['a'], lastCodes: ['1B-M2'] });
    expect(planTry(state, versions, ['football'])).toEqual({ kind: 'video', tryNumber: 2, label: 'b' });
  });

  it('never shows a seen version again in the round: no unseen version gives the worked example', () => {
    const state = trying({ triesUsed: 2, versionsSeen: ['a', 'b'], lastCodes: ['1B-M1'] });
    expect(planTry(state, versions, [])).toEqual({ kind: 'workedExample', tryNumber: 3 });
  });

  it('the first try of a later round uses the Relearn rule (D-48)', () => {
    const state = trying({ status: 'moved_on', round: 2, triesUsed: 0, versionsSeen: ['a'], lastCodes: [] });
    expect(planTry(state, versions, [])).toEqual({ kind: 'video', tryNumber: 1, label: 'b' });
  });

  it('a later round with every version seen still shows a video', () => {
    const state = trying({ status: 'moved_on', round: 2, triesUsed: 0, versionsSeen: ['a', 'b'], lastCodes: ['1B-M2'] });
    expect(planTry(state, versions, [])).toEqual({ kind: 'video', tryNumber: 1, label: 'b' });
  });

  it('a later round with every version seen and no match picks the one seen longest ago (D-55(4), S23)', () => {
    const state = trying({ status: 'moved_on', round: 2, triesUsed: 0, versionsSeen: ['a', 'b'], lastCodes: [] });
    expect(planTry(state, versions, [], { a: 2000, b: 1000 })).toEqual({ kind: 'video', tryNumber: 1, label: 'b' });
    expect(planTry(state, versions, [], { a: 1000, b: 2000 })).toEqual({ kind: 'video', tryNumber: 1, label: 'a' });
  });

  it('last-seen times never change round 1 or tries 2 and 3', () => {
    expect(planTry(trying(), versions, [], { a: 1, b: 2 })).toEqual({ kind: 'video', tryNumber: 1, label: 'a' });
    const t2 = trying({ triesUsed: 1, versionsSeen: ['a'], lastCodes: [] });
    expect(planTry(t2, versions, [], { a: 1 })).toEqual({ kind: 'video', tryNumber: 2, label: 'b' });
  });

  it('an ended or away round shows the end, not a question', () => {
    expect(planTry(trying({ phase: 'ended', status: 'complete' }), versions, [])).toEqual({ kind: 'ended' });
    expect(planTry(trying({ phase: 'away', status: 'moved_on' }), versions, [])).toEqual({ kind: 'ended' });
  });

  it('gives the same answer every time for the same state (leaving and coming back shows the same version)', () => {
    const state = trying({ triesUsed: 1, versionsSeen: ['b'], lastCodes: [] });
    expect(planTry(state, versions, ['farming'])).toEqual(planTry(state, versions, ['farming']));
  });
});

describe('itemForTry', () => {
  const items = [
    { id: 'q1', tryNumber: 1 },
    { id: 'q2', tryNumber: 2 },
    { id: 'q3', tryNumber: 3 },
  ];

  it('gives the question for exactly that try', () => {
    expect(itemForTry(items, 1)?.id).toBe('q1');
    expect(itemForTry(items, 2)?.id).toBe('q2');
    expect(itemForTry(items, 3)?.id).toBe('q3');
  });

  it('never falls back to another try (no question repeats within 3 tries)', () => {
    expect(itemForTry([{ id: 'q1', tryNumber: 1 }], 2)).toBeNull();
  });
});

describe('journey', () => {
  const codes = ['OV', '1A', '1B', '1C', '1D', '1E'];

  it('counts parts without the overview', () => {
    expect(journey(codes, '1A')).toEqual({ position: 1, total: 5 });
    expect(journey(codes, '1B')).toEqual({ position: 2, total: 5 });
    expect(journey(codes, '1E')).toEqual({ position: 5, total: 5 });
  });

  it('is null for the overview or an unknown code', () => {
    expect(journey(codes, 'OV')).toBeNull();
    expect(journey(codes, '9Z')).toBeNull();
  });
});

const run = (events: DraftEvent[], start: AnswerDraft = emptyDraft): AnswerDraft => events.reduce(draftReducer, start);

describe('answer draft', () => {
  it('starts in typing mode with nothing to send', () => {
    expect(emptyDraft.mode).toBe('typing');
    expect(canGoNext(emptyDraft)).toBe(false);
    expect(toAnswerRecord(emptyDraft, 1000)).toBeNull();
  });

  it('Next needs some typed text, not only spaces', () => {
    expect(canGoNext(run([{ type: 'typed', text: '   ' }]))).toBe(false);
    expect(canGoNext(run([{ type: 'typed', text: 'iron' }]))).toBe(true);
  });

  it('caps typed text at the check limit', () => {
    const d = run([{ type: 'typed', text: 'x'.repeat(CHECK_TEXT_MAX + 50) }]);
    expect(d.text).toHaveLength(CHECK_TEXT_MAX);
  });

  it('in tap mode, Next needs a chosen option', () => {
    const d = run([{ type: 'showTaps' }]);
    expect(d.mode).toBe('tap');
    expect(canGoNext(d)).toBe(false);
    expect(canGoNext(draftReducer(d, { type: 'tapped', option: 'Iron' }))).toBe(true);
  });

  it('keeps the first time shown, so "Watch again" does not reset the clock', () => {
    const d = run([
      { type: 'shown', at: 1000 },
      { type: 'shown', at: 5000 },
      { type: 'typed', text: 'iron' },
    ]);
    expect(toAnswerRecord(d, 4000)?.time_taken_ms).toBe(3000);
  });

  it('time is 0 if never shown, and clamped between 0 and one day', () => {
    expect(toAnswerRecord(run([{ type: 'typed', text: 'a' }]), 5000)?.time_taken_ms).toBe(0);
    expect(toAnswerRecord(run([{ type: 'shown', at: 5000 }, { type: 'typed', text: 'a' }]), 1000)?.time_taken_ms).toBe(0);
    expect(
      toAnswerRecord(run([{ type: 'shown', at: 0 }, { type: 'typed', text: 'a' }]), ATTEMPT_TIME_MAX_MS + 10)?.time_taken_ms,
    ).toBe(ATTEMPT_TIME_MAX_MS);
  });

  it('a typed answer is sent trimmed, in typing mode', () => {
    expect(toAnswerRecord(run([{ type: 'typed', text: '  iron is hard ' }]), 0)).toEqual({
      answer_text: 'iron is hard',
      answer_mode: 'typing',
      changed_answer: false,
      time_taken_ms: 0,
    });
  });

  it('typing and fixing typos before leaving the field is not a change', () => {
    const d = run([
      { type: 'typed', text: 'irn' },
      { type: 'typed', text: 'ir' },
      { type: 'typed', text: 'iron' },
      { type: 'blurred' },
    ]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(false);
  });

  it('editing the typed answer after leaving the field is a change', () => {
    const d = run([
      { type: 'typed', text: 'iron' },
      { type: 'blurred' },
      { type: 'typed', text: 'wood' },
    ]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(true);
  });

  it('a different text in the end counts even without leaving the field again', () => {
    const d = run([{ type: 'typed', text: 'iron' }, { type: 'blurred' }, { type: 'typed', text: 'iron and wood' }]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(true);
  });

  it('editing back to the same words is not a change; case and spacing are ignored', () => {
    const d = run([
      { type: 'typed', text: 'Iron' },
      { type: 'blurred' },
      { type: 'typed', text: 'Iro' },
      { type: 'typed', text: ' iron  ' },
      { type: 'blurred' },
    ]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(false);
  });

  it('leaving an empty field settles nothing', () => {
    const d = run([{ type: 'blurred' }, { type: 'typed', text: 'iron' }]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(false);
  });

  it('choosing a different tap option is a change; the same one again is not', () => {
    const same = run([{ type: 'showTaps' }, { type: 'tapped', option: 'Iron' }, { type: 'tapped', option: 'Iron' }]);
    expect(toAnswerRecord(same, 0)).toEqual({ answer_text: 'Iron', answer_mode: 'tap', changed_answer: false, time_taken_ms: 0 });
    const other = run([{ type: 'showTaps' }, { type: 'tapped', option: 'Iron' }, { type: 'tapped', option: 'Wood' }]);
    expect(toAnswerRecord(other, 0)).toMatchObject({ answer_text: 'Wood', changed_answer: true });
  });

  it('switching mode keeps both answers; the answer sent is the one in the current mode', () => {
    const d = run([
      { type: 'typed', text: 'iron' },
      { type: 'showTaps' },
      { type: 'tapped', option: 'Wood' },
      { type: 'showTyping' },
    ]);
    expect(d.text).toBe('iron');
    expect(d.tap).toBe('Wood');
    expect(toAnswerRecord(d, 0)).toMatchObject({ answer_text: 'iron', answer_mode: 'typing' });
  });

  it('switching mode with an answer and then giving a different answer is a change', () => {
    const d = run([{ type: 'typed', text: 'iron' }, { type: 'blurred' }, { type: 'showTaps' }, { type: 'tapped', option: 'Wood' }]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(true);
  });

  it('switching mode and giving the same answer is not a change', () => {
    const d = run([{ type: 'showTaps' }, { type: 'tapped', option: 'Iron' }, { type: 'showTyping' }, { type: 'typed', text: 'iron' }]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(false);
  });

  it('a change stays a change', () => {
    const d = run([
      { type: 'showTaps' },
      { type: 'tapped', option: 'Iron' },
      { type: 'tapped', option: 'Wood' },
      { type: 'tapped', option: 'Iron' },
    ]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(true);
  });

  it('switching to the mode already shown changes nothing', () => {
    expect(draftReducer(emptyDraft, { type: 'showTyping' })).toBe(emptyDraft);
    const taps = run([{ type: 'showTaps' }]);
    expect(draftReducer(taps, { type: 'showTaps' })).toBe(taps);
  });

  it('switching mode settles a typed answer even before the field was left', () => {
    const d = run([{ type: 'typed', text: 'iron' }, { type: 'showTaps' }, { type: 'tapped', option: 'Wood' }]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(true);
  });

  it('leaving the field in tap mode settles nothing', () => {
    const d = run([{ type: 'showTaps' }, { type: 'blurred' }, { type: 'tapped', option: 'Wood' }]);
    expect(toAnswerRecord(d, 0)?.changed_answer).toBe(false);
  });
});
