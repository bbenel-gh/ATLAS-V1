/**
 * The shared AI job rule (runbook S25; CLAUDE.md rules 3, 5, 9, 13; D-63).
 * Written before src/domain/aiCall.ts.
 *
 * A fake model stands in for Claude or OpenRouter. The 12 runbook cases are
 * marked "S25 case n".
 */
import { parseCheckOutput, type CheckResult } from './aiSchemas';
import { filterCodes } from './check';
import {
  AI_BUDGET_MS,
  AI_CLIENT_WAIT_MS,
  RETRY_REMINDER,
  classifyOpenRouter,
  runAiJob,
  withDeadline,
  type RawReply,
} from './aiCall';

const GOOD = {
  answer_correct: 'yes',
  reasoning_sound: 'no',
  misconception_codes: ['1B-M1'],
  read_back: 'You said iron is strong because it is heavy.',
  safeguarding: false,
};
const json = (o: unknown) => JSON.stringify(o);
const text = (t: string, model = 'm1'): RawReply => ({ kind: 'text', text: t, finished: true, model });

/** A fake model: answers in order, and advances a fake clock by each answer's time. */
function fakeModel(replies: { reply: RawReply | (() => never); ms?: number }[]) {
  let clock = 1_000;
  const calls: { message: string; remainingMs: number }[] = [];
  const ask = async (message: string, remainingMs: number): Promise<RawReply> => {
    calls.push({ message, remainingMs });
    const next = replies[calls.length - 1];
    if (!next) throw new Error('the fake model was asked too often');
    clock += next.ms ?? 1_000;
    if (typeof next.reply === 'function') next.reply();
    return next.reply as RawReply;
  };
  return { ask, calls, now: () => clock };
}

const run = (m: ReturnType<typeof fakeModel>, extra: Partial<Parameters<typeof runAiJob<CheckResult>>[0]> = {}) =>
  runAiJob<CheckResult>({ userMessage: 'USER', ask: m.ask, parse: parseCheckOutput, now: m.now, ...extra });

describe('constants', () => {
  it('20 seconds on the server across both tries; 22 seconds on the phone', () => {
    expect(AI_BUDGET_MS).toBe(20_000);
    expect(AI_CLIENT_WAIT_MS).toBe(22_000);
  });
});

describe('runAiJob', () => {
  it('S25 case 1: valid JSON is parsed in one try and logged ok', async () => {
    const m = fakeModel([{ reply: text(json(GOOD)), ms: 1_500 }]);
    const r = await run(m);
    expect(r).toMatchObject({ ok: true, model: 'm1', output: { answerCorrect: 'yes', misconceptionCodes: ['1B-M1'] } });
    expect(m.calls).toEqual([{ message: 'USER', remainingMs: AI_BUDGET_MS }]);
    expect(r.attempts).toEqual([{ try: 1, model: 'm1', ok: true, ms: 1_500, logged: { result: expect.any(Object) } }]);
  });

  it('S25 case 2: JSON inside text is found', async () => {
    const r = await run(fakeModel([{ reply: text(`Here is my answer: ${json(GOOD)} Hope it helps.`) }]));
    expect('ok' in r && r.ok).toBe(true);
  });

  it('S25 case 3: JSON in code fences is found', async () => {
    const r = await run(fakeModel([{ reply: text('```json\n' + json(GOOD) + '\n```') }]));
    expect('ok' in r && r.ok).toBe(true);
  });

  it('S25 case 4: wrong shape, then fixed on the retry with a reminder of the shape', async () => {
    const m = fakeModel([{ reply: text(json({ verdict: 'yes' })) }, { reply: text(json(GOOD), 'm2') }]);
    const r = await run(m);
    expect(r).toMatchObject({ ok: true, model: 'm2' });
    expect(m.calls[1]?.message).toBe(`USER\n\n${RETRY_REMINDER}`);
    expect(r.attempts.map((a) => [a.try, a.ok])).toEqual([
      [1, false],
      [2, true],
    ]);
    expect(r.attempts[0]?.logged).toMatchObject({ error: 'bad_output', text: json({ verdict: 'yes' }) });
  });

  it('S25 case 5: wrong shape twice gives the bad_output fallback', async () => {
    const m = fakeModel([{ reply: text('no json here') }, { reply: text('[1, 2]') }]);
    const r = await run(m);
    expect(r).toMatchObject({ fallback: true, reason: 'bad_output' });
    expect(r.attempts).toHaveLength(2);
    expect(r.attempts.every((a) => !a.ok)).toBe(true);
  });

  it('S25 case 6: missing fields are bad output', async () => {
    const { safeguarding: _dropped, ...missing } = GOOD;
    const r = await run(fakeModel([{ reply: text(json(missing)) }, { reply: text(json(missing)) }]));
    expect(r).toMatchObject({ fallback: true, reason: 'bad_output' });
  });

  it('S25 case 7: extra fields are stripped', async () => {
    const r = await run(fakeModel([{ reply: text(json({ ...GOOD, pupil_name: 'x', confidence: 0.9 })) }]));
    expect('ok' in r && r.output).toEqual({
      answerCorrect: 'yes',
      reasoningSound: 'no',
      misconceptionCodes: ['1B-M1'],
      readBack: 'You said iron is strong because it is heavy.',
      safeguarding: false,
    });
  });

  it('S25 case 8: a misconception code not from this segment is dropped and logged', async () => {
    const r = await run(fakeModel([{ reply: text(json({ ...GOOD, misconception_codes: ['1B-M1', '9Z-M9'] })) }]), {
      clean: (out) => {
        const codes = filterCodes(out.misconceptionCodes, ['1B-M1', '1B-M2']);
        return { output: { ...out, misconceptionCodes: codes.kept }, logged: { dropped_codes: codes.dropped } };
      },
    });
    expect('ok' in r && r.output.misconceptionCodes).toEqual(['1B-M1']);
    expect(r.attempts[0]?.logged).toMatchObject({ dropped_codes: ['9Z-M9'] });
  });

  it('S25 case 9: a timeout gives the timeout fallback with no retry', async () => {
    const m = fakeModel([{ reply: { kind: 'timeout', model: 'm1' }, ms: 20_000 }]);
    const r = await run(m);
    expect(r).toMatchObject({ fallback: true, reason: 'timeout' });
    expect(m.calls).toHaveLength(1);
    expect(r.attempts[0]).toMatchObject({ ok: false, logged: { error: 'timeout' } });
  });

  it('the 20 seconds cover both tries: the retry gets only what is left', async () => {
    const m = fakeModel([{ reply: text('nonsense'), ms: 15_000 }, { reply: text(json(GOOD)), ms: 2_000 }]);
    await run(m);
    expect(m.calls.map((c) => c.remainingMs)).toEqual([20_000, 5_000]);
  });

  it('no time left after a bad first try: the timeout fallback, no second call', async () => {
    const m = fakeModel([{ reply: text('nonsense'), ms: 20_000 }]);
    const r = await run(m);
    expect(r).toMatchObject({ fallback: true, reason: 'timeout' });
    expect(m.calls).toHaveLength(1);
  });

  it('S25 case 10: a 429 gives the api_error fallback at once, no retry storm', async () => {
    const m = fakeModel([{ reply: classifyOpenRouter(429, { error: { code: 429, message: 'rate limited' } }, 'm1') }]);
    const r = await run(m);
    expect(r).toMatchObject({ fallback: true, reason: 'api_error' });
    expect(m.calls).toHaveLength(1);
    expect(r.attempts[0]?.logged).toMatchObject({ error: 'api_error', status: 429 });
  });

  it('S25 case 11: a 500 gives the api_error fallback at once', async () => {
    const m = fakeModel([{ reply: classifyOpenRouter(500, null, 'm1') }]);
    const r = await run(m);
    expect(r).toMatchObject({ fallback: true, reason: 'api_error' });
    expect(m.calls).toHaveLength(1);
  });

  it('S25 case 12: an empty response is bad output and is retried once', async () => {
    const m = fakeModel([{ reply: classifyOpenRouter(200, { choices: [{ message: { content: '' }, finish_reason: 'stop' }] }, 'm1') }, { reply: text('') }]);
    const r = await run(m);
    expect(r).toMatchObject({ fallback: true, reason: 'bad_output' });
    expect(m.calls).toHaveLength(2);
  });

  it('an answer cut off before the end is bad output, even if it parses', async () => {
    const r = await run(fakeModel([{ reply: { kind: 'text', text: json(GOOD), finished: false, model: 'm1' } }, { reply: text(json(GOOD)) }]));
    expect(r.attempts.map((a) => a.ok)).toEqual([false, true]);
  });

  it('a network error gives the api_error fallback, no retry', async () => {
    const m = fakeModel([{ reply: { kind: 'error', model: 'm1' } }]);
    expect(await run(m)).toMatchObject({ fallback: true, reason: 'api_error' });
  });

  it('a model call that throws is a network error, never a crash', async () => {
    const m = fakeModel([
      {
        reply: () => {
          throw new Error('boom');
        },
      },
    ]);
    expect(await run(m)).toMatchObject({ fallback: true, reason: 'api_error' });
  });

  it('S26: a reservation refused before the first try gives daily_cap and asks nothing', async () => {
    const m = fakeModel([]);
    const r = await run(m, { reserve: async () => ({ ok: false, reason: 'daily_cap' }) });
    expect(r).toMatchObject({ fallback: true, reason: 'daily_cap', attempts: [] });
    expect(m.calls).toHaveLength(0);
  });

  it('S26: a reservation refused before the retry gives daily_cap after one logged try', async () => {
    const m = fakeModel([{ reply: text('nonsense') }]);
    const asked: number[] = [];
    const r = await run(m, {
      reserve: async (i) => {
        asked.push(i);
        return i === 0 ? { ok: true, id: 41 } : { ok: false, reason: 'daily_cap' };
      },
    });
    expect(r).toMatchObject({ fallback: true, reason: 'daily_cap' });
    expect(asked).toEqual([0, 1]);
    expect(m.calls).toHaveLength(1);
    expect(r.attempts).toEqual([expect.objectContaining({ try: 1, ok: false, callId: 41 })]);
  });

  it('S26: the global cap passes through as global_cap', async () => {
    const r = await run(fakeModel([]), { reserve: async () => ({ ok: false, reason: 'global_cap' }) });
    expect(r).toMatchObject({ fallback: true, reason: 'global_cap' });
  });

  it('S26: every try carries its own reserved row id', async () => {
    let next = 7;
    const m = fakeModel([{ reply: text('nonsense') }, { reply: text(json(GOOD)) }]);
    const r = await run(m, { reserve: async () => ({ ok: true, id: next++ }) });
    expect(r.attempts.map((a) => a.callId)).toEqual([7, 8]);
  });

  it('S26: a reservation that fails is refused (fail closed), never a model call', async () => {
    const m = fakeModel([]);
    const r = await run(m, {
      reserve: async () => {
        throw new Error('database down');
      },
    });
    expect(r).toMatchObject({ fallback: true, reason: 'api_error', attempts: [] });
    expect(m.calls).toHaveLength(0);
  });

  it('S26: time spent reserving counts against the 20 seconds', async () => {
    const m = fakeModel([{ reply: text(json(GOOD)) }]);
    let clock = 1_000;
    const now = () => clock;
    const ask = async (message: string, remainingMs: number) => {
      clock += 1_000;
      return m.ask(message, remainingMs);
    };
    await runAiJob<CheckResult>({
      userMessage: 'USER',
      ask,
      parse: parseCheckOutput,
      now,
      reserve: async () => {
        clock += 500;
        return { ok: true, id: 1 };
      },
    });
    expect(m.calls[0]?.remainingMs).toBe(AI_BUDGET_MS - 500);
  });

  it('S26: a reservation that uses up the time is closed in the log as a timeout, no call', async () => {
    const m = fakeModel([]);
    let clock = 1_000;
    const r = await runAiJob<CheckResult>({
      userMessage: 'USER',
      ask: m.ask,
      parse: parseCheckOutput,
      now: () => clock,
      reserve: async () => {
        clock += AI_BUDGET_MS;
        return { ok: true, id: 9 };
      },
    });
    expect(r).toMatchObject({ fallback: true, reason: 'timeout' });
    expect(r.attempts).toEqual([{ try: 1, model: 'none', ok: false, ms: 0, logged: { error: 'timeout' }, callId: 9 }]);
    expect(m.calls).toHaveLength(0);
  });

  it('without reserve, attempts have no row id', async () => {
    const r = await run(fakeModel([{ reply: text(json(GOOD)) }]));
    expect(r.attempts[0]?.callId).toBeUndefined();
  });

  it('the model text kept in the log is cut to 2000 characters', async () => {
    const long = 'x'.repeat(5_000);
    const r = await run(fakeModel([{ reply: text(long) }, { reply: text(long) }]));
    expect(String(r.attempts[0]?.logged.text)).toHaveLength(2_000);
  });

  it('runs on the real clock and the default budget when none is given', async () => {
    const calls: number[] = [];
    const r = await runAiJob<CheckResult>({
      userMessage: 'USER',
      ask: async (_m, remaining) => {
        calls.push(remaining);
        return text(json(GOOD));
      },
      parse: parseCheckOutput,
    });
    expect('ok' in r && r.ok).toBe(true);
    expect(calls[0]).toBeGreaterThan(AI_BUDGET_MS - 1_000);
    expect(calls[0]).toBeLessThanOrEqual(AI_BUDGET_MS);
  });

  it('a model reply meta (stop reason, usage) goes into the log', async () => {
    const r = await run(fakeModel([{ reply: { kind: 'text', text: json(GOOD), finished: true, model: 'm1', meta: { stop_reason: 'end_turn' } } }]));
    expect(r.attempts[0]?.logged).toMatchObject({ stop_reason: 'end_turn', result: expect.any(Object) });
  });
});

describe('classifyOpenRouter', () => {
  it('a finished answer is text, with the model that served it', () => {
    expect(classifyOpenRouter(200, { model: 'x/y:free', choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }], usage: { t: 1 } }, 'm1'))
      .toEqual({ kind: 'text', text: 'hi', finished: true, model: 'm1', meta: { finish_reason: 'stop', usage: { t: 1 } } });
  });

  it('an unfinished answer is marked so', () => {
    expect(classifyOpenRouter(200, { choices: [{ message: { content: 'hi' }, finish_reason: 'length' }] }, 'm1')).toMatchObject({ finished: false });
  });

  it('a reply with no choices, or content that is not text, is empty text', () => {
    expect(classifyOpenRouter(200, { choices: [] }, 'm1')).toMatchObject({ kind: 'text', text: '' });
    expect(classifyOpenRouter(200, { choices: [{ message: { content: 42 } }] }, 'm1')).toMatchObject({ kind: 'text', text: '' });
    expect(classifyOpenRouter(200, null, 'm1')).toMatchObject({ kind: 'text', text: '' });
    expect(classifyOpenRouter(200, 'not json', 'm1')).toMatchObject({ kind: 'text', text: '', finished: false });
  });

  it('any HTTP error is an api_error with its status and a short message', () => {
    expect(classifyOpenRouter(503, { error: { code: 'x', message: 'm'.repeat(500) } }, 'm1')).toEqual({
      kind: 'api_error',
      status: 503,
      model: 'm1',
      message: 'm'.repeat(300),
    });
    expect(classifyOpenRouter(401, {}, 'm1')).toMatchObject({ kind: 'api_error', status: 401, message: null });
  });
});

describe('withDeadline', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives the answer when it comes in time', async () => {
    await expect(withDeadline(Promise.resolve('ok'), 1_000, 'late')).resolves.toBe('ok');
  });

  it('gives the late value when the time runs out', async () => {
    const p = withDeadline(new Promise<string>(() => undefined), 1_000, 'late');
    jest.advanceTimersByTime(1_000);
    await expect(p).resolves.toBe('late');
  });

  it('gives the late value when the promise fails, never throws', async () => {
    await expect(withDeadline(Promise.reject(new Error('x')), 1_000, 'late')).resolves.toBe('late');
  });
});
