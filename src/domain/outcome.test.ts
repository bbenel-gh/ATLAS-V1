/**
 * S23 segment outcomes (runbook S23; specs/prd.md FR-19 to FR-26a;
 * specs/framework.md stage 5; specs/B6.md with D-48). Written before
 * src/domain/outcome.ts.
 */
import { nextPart, outcomeOf, partStatus, returnOnOpen, topicParts } from './outcome';
import type { TryPlan } from './segmentScreen';
import { initialSegmentState, MAX_TRIES, reduceSegment, type SegmentEvent, type SegmentState } from './tries';

const state = (over: Partial<SegmentState>): SegmentState => ({ ...initialSegmentState, ...over });
const video = (tryNumber: number): TryPlan => ({ kind: 'video', tryNumber, label: 'a' });
const worked = (tryNumber: number): TryPlan => ({ kind: 'workedExample', tryNumber });
const ended: TryPlan = { kind: 'ended' };

function run(events: SegmentEvent[]): SegmentState {
  let s = initialSegmentState;
  for (const e of events) {
    const r = reduceSegment(s, e);
    if (!r.ok) throw new Error(r.reason);
    s = r.state;
  }
  return s;
}
const fail: SegmentEvent = { type: 'attemptJudged', versionLabel: 'a', answerCorrect: false, reasoningSound: false, codes: [] };
const pass: SegmentEvent = { type: 'attemptJudged', versionLabel: 'b', answerCorrect: true, reasoningSound: true, codes: [] };

describe('outcomeOf', () => {
  it('try 1 of a round shows no outcome line', () => {
    expect(outcomeOf(state({ phase: 'before' }), video(1))).toEqual({ kind: 'none' });
    expect(outcomeOf(state({ status: 'in_progress', phase: 'trying', round: 1 }), video(1))).toEqual({ kind: 'none' });
  });

  it('try 2 after a failed try 1: another way, with the next video', () => {
    expect(outcomeOf(run([{ type: 'started' }, fail]), video(2))).toEqual({ kind: 'anotherWay' });
  });

  it('try 3 shown as the worked example is also another way', () => {
    expect(outcomeOf(run([{ type: 'started' }, fail, fail]), worked(3))).toEqual({ kind: 'anotherWay' });
  });

  it('complete on try 1, 2 or 3 says which try it was', () => {
    expect(outcomeOf(run([{ type: 'started' }, pass]), ended)).toEqual({ kind: 'complete', tryNumber: 1 });
    expect(outcomeOf(run([{ type: 'started' }, fail, pass]), ended)).toEqual({ kind: 'complete', tryNumber: 2 });
    expect(outcomeOf(run([{ type: 'started' }, fail, fail, pass]), ended)).toEqual({ kind: 'complete', tryNumber: 3 });
  });

  it('three failed tries: come back later', () => {
    const s = run([{ type: 'started' }, fail, fail, fail]);
    expect(s.status).toBe('moved_on');
    expect(outcomeOf(s, ended)).toEqual({ kind: 'comeBack' });
  });

  it('after taking the way forward (away), the same end shows again', () => {
    expect(outcomeOf(run([{ type: 'started' }, fail, fail, fail, { type: 'movedOn' }]), ended)).toEqual({ kind: 'comeBack' });
    expect(outcomeOf(run([{ type: 'started' }, pass, { type: 'movedOn' }]), ended)).toEqual({ kind: 'complete', tryNumber: 1 });
  });

  it('a failed Relearn round on a complete segment is the kind message, never a verdict', () => {
    const s = run([{ type: 'started' }, pass, { type: 'returnedLater' }, fail, fail, fail]);
    expect(s.status).toBe('complete');
    expect(outcomeOf(s, ended)).toEqual({ kind: 'comeBack' });
  });

  it('a returned moved-on segment completed: complete', () => {
    const s = run([{ type: 'started' }, fail, fail, fail, { type: 'returnedLater' }, pass]);
    expect(outcomeOf(s, ended)).toEqual({ kind: 'complete', tryNumber: 1 });
  });

  it('try 1 of a later round shows no outcome line', () => {
    const s = run([{ type: 'started' }, fail, fail, fail, { type: 'returnedLater' }]);
    expect(outcomeOf(s, video(1))).toEqual({ kind: 'none' });
  });

  it('an ended round can never say complete with all tries used', () => {
    expect(outcomeOf(state({ status: 'complete', phase: 'ended', round: 2, triesUsed: MAX_TRIES }), ended)).toEqual({
      kind: 'comeBack',
    });
  });
});

describe('nextPart', () => {
  const codes = ['OV', '1A', '1B', '1C', '1D', '1E'];

  it('goes to the next segment in lesson order', () => {
    expect(nextPart(codes, '1A')).toEqual({ kind: 'segment', code: '1B' });
    expect(nextPart(codes, '1D')).toEqual({ kind: 'segment', code: '1E' });
  });

  it('after the last segment (1E): the exam', () => {
    expect(nextPart(codes, '1E')).toEqual({ kind: 'exam' });
  });

  it('skips the overview', () => {
    expect(nextPart(['1A', 'OV', '1B'], '1A')).toEqual({ kind: 'segment', code: '1B' });
  });

  it('an unknown code goes back to the topic', () => {
    expect(nextPart(codes, 'ZZ')).toEqual({ kind: 'topic' });
    expect(nextPart(codes, 'OV')).toEqual({ kind: 'topic' });
  });
});

describe('returnOnOpen (a segment opened from Recommended)', () => {
  it('opens a fresh round when the last round has ended or the pupil moved away', () => {
    expect(returnOnOpen(state({ status: 'moved_on', phase: 'ended', round: 1, triesUsed: 3 }), true)).toBe(true);
    expect(returnOnOpen(state({ status: 'moved_on', phase: 'away', round: 1, triesUsed: 3 }), true)).toBe(true);
  });

  it('never when not opened from Recommended', () => {
    expect(returnOnOpen(state({ status: 'moved_on', phase: 'away', round: 1, triesUsed: 3 }), false)).toBe(false);
  });

  it('never when a round is open or not started (the pupil carries on)', () => {
    expect(returnOnOpen(state({ status: 'moved_on', phase: 'trying', round: 2 }), true)).toBe(false);
    expect(returnOnOpen(state({ phase: 'before' }), true)).toBe(false);
  });

  it('never for a complete segment (it is not in Recommended)', () => {
    expect(returnOnOpen(state({ status: 'complete', phase: 'away', round: 1 }), true)).toBe(false);
  });
});

describe('partStatus', () => {
  it('says each status quietly', () => {
    expect(partStatus('complete')).toBe('done');
    expect(partStatus('in_progress')).toBe('inProgress');
    expect(partStatus('moved_on')).toBe('waiting');
    expect(partStatus('not_started')).toBe('notStarted');
    expect(partStatus(undefined)).toBe('notStarted');
  });
});

describe('topicParts', () => {
  const topic = {
    code: 'B7-SCI-MATERIALS',
    title: 'Materials',
    subject: 'Integrated Science',
    classLevel: 'B7',
    prerequisites: [],
    segments: [
      { id: 's2', code: '1B', title: 'Metals', sortOrder: 2 },
      { id: 's0', code: 'OV', title: 'Overview', sortOrder: 0 },
      { id: 's1', code: '1A', title: 'Living and non-living', sortOrder: 1 },
      { id: 's3', code: '1C', title: 'Plastics', sortOrder: 3 },
    ],
  };

  it('lists the parts in order, without the overview, each with its status', () => {
    expect(topicParts(topic, { s1: 'complete', s2: 'moved_on' })).toEqual([
      { code: '1A', title: 'Living and non-living', status: 'done' },
      { code: '1B', title: 'Metals', status: 'waiting' },
      { code: '1C', title: 'Plastics', status: 'notStarted' },
    ]);
  });
});
