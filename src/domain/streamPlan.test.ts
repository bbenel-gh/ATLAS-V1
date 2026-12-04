import {
  boardWait,
  canRewatch,
  preloadTarget,
  resumeAt,
  WAIT_AFTER_MS,
  type PreloadInput,
  type TryStage,
} from './streamPlan';
import type { RoutableVersion } from './routing';

/**
 * D-82 (Bright, 4 Dec 2026): lessons stream live, nothing is saved, only the
 * next video that is already decided is preloaded, and a version is not
 * rewatched once the answer and reason are in.
 */

const v = (label: string, misconceptionTags: string[] = [], interestTags: string[] = []): RoutableVersion => ({
  label,
  misconceptionTags,
  interestTags,
});

describe('canRewatch', () => {
  it.each<TryStage>(['watching', 'question', 'sure', 'reason'])('allows "Watch again" at %s (the reason is not sent yet)', (stage) => {
    expect(canRewatch(stage)).toBe(true);
  });

  it.each<TryStage>(['checking', 'readBack', 'edit', 'pick', 'safeguarding', 'done'])(
    'stops "Watch again" and back seek at %s (answer and reason are in)',
    (stage) => {
      expect(canRewatch(stage)).toBe(false);
    },
  );
});

describe('preloadTarget', () => {
  const versions = [v('a', ['1B-M1'], ['farming']), v('b', ['1B-M2'], ['market'])];
  const base: PreloadInput = {
    stage: 'watching',
    check: null,
    versions,
    seen: ['a'],
    tryNumber: 1,
    interests: [],
    nextPart: { segmentCode: '1C', versions: [v('a', [], ['market']), v('b', [], ['farming'])] },
  };

  it('while the pupil watches and answers, warms the next part\'s first version (already decided by interests)', () => {
    expect(preloadTarget({ ...base, interests: ['farming'] })).toEqual({ kind: 'nextPart', segmentCode: '1C', label: 'b' });
  });

  it.each<TryStage>(['watching', 'question', 'sure', 'reason', 'checking'])(
    'before a check result at %s, never guesses the next try\'s version',
    (stage) => {
      expect(preloadTarget({ ...base, stage })).toEqual({ kind: 'nextPart', segmentCode: '1C', label: 'a' });
    },
  );

  it('after a check that is not sound, warms the version routing picks for the next try', () => {
    const t = preloadTarget({
      ...base,
      stage: 'readBack',
      check: { answerCorrect: 'no', reasoningSound: 'no', misconceptionCodes: ['1B-M2'] },
    });
    expect(t).toEqual({ kind: 'nextTry', label: 'b' });
  });

  it('after a check where the answer is right but the reasoning is not, still warms the next try', () => {
    const t = preloadTarget({
      ...base,
      stage: 'pick',
      check: { answerCorrect: 'yes', reasoningSound: 'unsure', misconceptionCodes: [] },
    });
    expect(t).toEqual({ kind: 'nextTry', label: 'b' });
  });

  it('after a sound check, keeps warming the next part', () => {
    const t = preloadTarget({
      ...base,
      stage: 'readBack',
      check: { answerCorrect: 'yes', reasoningSound: 'yes', misconceptionCodes: [] },
    });
    expect(t).toEqual({ kind: 'nextPart', segmentCode: '1C', label: 'a' });
  });

  it('after a failed try 3 there is no next try, so it warms the next part', () => {
    const t = preloadTarget({
      ...base,
      tryNumber: 3,
      stage: 'readBack',
      check: { answerCorrect: 'no', reasoningSound: 'no', misconceptionCodes: [] },
    });
    expect(t).toEqual({ kind: 'nextPart', segmentCode: '1C', label: 'a' });
  });

  it('warms nothing when the next try is the worked-example card (no unseen version left)', () => {
    const t = preloadTarget({
      ...base,
      seen: ['a', 'b'],
      tryNumber: 2,
      stage: 'readBack',
      check: { answerCorrect: 'no', reasoningSound: 'no', misconceptionCodes: [] },
    });
    expect(t).toBeNull();
  });

  it('warms nothing after the last part (the exam is text, not video)', () => {
    expect(preloadTarget({ ...base, nextPart: null })).toBeNull();
  });

  it('warms nothing when the next part has no versions', () => {
    expect(preloadTarget({ ...base, nextPart: { segmentCode: '1C', versions: [] } })).toBeNull();
  });
});

describe('resumeAt', () => {
  it('carries on from the same point', () => {
    expect(resumeAt(42.5, 60)).toBe(42.5);
  });

  it('never goes below the start', () => {
    expect(resumeAt(-3, 60)).toBe(0);
  });

  it('never goes past the end', () => {
    expect(resumeAt(75, 60)).toBe(60);
  });

  it('starts at 0 when the time is unknown', () => {
    expect(resumeAt(Number.NaN, 60)).toBe(0);
  });

  it('keeps the time when the length is not known yet', () => {
    expect(resumeAt(12, 0)).toBe(12);
    expect(resumeAt(12, Number.NaN)).toBe(12);
  });
});

describe('boardWait', () => {
  it('shows nothing while the video plays or is ready', () => {
    expect(boardWait({ status: 'readyToPlay', loadingForMs: 0 })).toBe('none');
    expect(boardWait({ status: 'idle', loadingForMs: 0 })).toBe('none');
  });

  it('shows nothing for a short load (normal buffering)', () => {
    expect(boardWait({ status: 'loading', loadingForMs: WAIT_AFTER_MS - 1 })).toBe('none');
  });

  it('shows the calm waiting line once loading lasts', () => {
    expect(boardWait({ status: 'loading', loadingForMs: WAIT_AFTER_MS })).toBe('waiting');
  });

  it('shows the calm waiting line, never a raw error, when the stream fails', () => {
    expect(boardWait({ status: 'error', loadingForMs: 0 })).toBe('waiting');
  });

  it('waits about 3 seconds before saying anything', () => {
    expect(WAIT_AFTER_MS).toBe(3000);
  });
});
