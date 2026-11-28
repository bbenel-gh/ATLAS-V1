/**
 * Dev-only forced verdicts (runbook S24 item 1, D-59). Written before
 * src/domain/devForce.ts.
 *
 * A forced kind makes the next check give a chosen result with no AI call.
 * The server kinds build a real CheckResult (kept, so save-attempt and the
 * flags behave as for a real check); fallback and timeout never reach the
 * server.
 */
import { checkResultSchema } from './aiSchemas';
import { FORCE_KINDS, SERVER_FORCE_KINDS, forcedCheck, isServerForce } from './devForce';

const ctx = { segmentCodes: ['1B-M1', '1B-M2'], answerText: 'Iron is strong.', reasonText: 'It is heavy.' };

describe('FORCE_KINDS', () => {
  it('has one button per path the runbook names, in order', () => {
    expect(FORCE_KINDS).toEqual([
      'correctSound',
      'correctWrongReason',
      'wrongSound',
      'wrongWrong',
      'unsureAnswer',
      'unsureReasoning',
      'fallback',
      'timeout',
      'safeguarding',
    ]);
  });

  it('every kind but fallback and timeout goes to the server', () => {
    expect(SERVER_FORCE_KINDS).toEqual(FORCE_KINDS.filter((k) => k !== 'fallback' && k !== 'timeout'));
    expect(isServerForce('correctSound')).toBe(true);
    expect(isServerForce('fallback')).toBe(false);
    expect(isServerForce('timeout')).toBe(false);
  });
});

describe('forcedCheck', () => {
  it.each([
    ['correctSound', 'yes', 'yes', []],
    ['correctWrongReason', 'yes', 'no', ['1B-M1']],
    ['wrongSound', 'no', 'yes', ['1B-M1']],
    ['wrongWrong', 'no', 'no', ['1B-M1']],
    ['unsureAnswer', 'unsure', 'yes', []],
    ['unsureReasoning', 'yes', 'unsure', []],
  ] as const)('%s gives answer %s, reasoning %s, codes %j', (kind, answer, reasoning, codes) => {
    const r = forcedCheck(kind, ctx);
    expect(r).toEqual({
      answerCorrect: answer,
      reasoningSound: reasoning,
      misconceptionCodes: codes,
      readBack: 'You said "Iron is strong" because it is heavy.',
      safeguarding: false,
    });
  });

  it('safeguarding: the flag is set, with no codes', () => {
    expect(forcedCheck('safeguarding', ctx)).toMatchObject({ safeguarding: true, misconceptionCodes: [] });
  });

  it('every server result is a valid check result (the same zod shape as the AI)', () => {
    for (const k of SERVER_FORCE_KINDS) {
      expect(checkResultSchema.safeParse(forcedCheck(k, ctx)).success).toBe(true);
    }
  });

  it('codes come only from this segment; none when the segment has none', () => {
    expect(forcedCheck('wrongWrong', { ...ctx, segmentCodes: [] })?.misconceptionCodes).toEqual([]);
    expect(forcedCheck('wrongWrong', { ...ctx, segmentCodes: ['1A-M3'] })?.misconceptionCodes).toEqual(['1A-M3']);
  });

  it('an empty reason still gives a valid read-back', () => {
    const r = forcedCheck('wrongWrong', { ...ctx, reasonText: '' });
    expect(checkResultSchema.safeParse(r).success).toBe(true);
  });

  it('fallback and timeout give no result (the phone handles them)', () => {
    expect(forcedCheck('fallback', ctx)).toBeNull();
    expect(forcedCheck('timeout', ctx)).toBeNull();
  });
});
