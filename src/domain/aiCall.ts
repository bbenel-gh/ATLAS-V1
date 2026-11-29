/**
 * One AI job, the same way for every Edge Function (runbook S25; CLAUDE.md
 * rules 3, 5, 9, 13; D-63). Pure TypeScript: the model call is passed in, so
 * Jest can test every failure with a fake model, and the Edge Functions
 * (supabase/functions/_shared/callAi.ts) run the real one.
 *
 * - The answer is the JSON object in the model's text (plain, inside text or
 *   in code fences), parsed with the job's zod schema (extra fields stripped).
 * - Bad output: one retry, with a short reminder of the shape. Twice bad:
 *   { fallback: true, reason: 'bad_output' }.
 * - 20 seconds across both tries; out of time: reason 'timeout'.
 * - An API error (429, 5xx, any HTTP error) or no network: reason
 *   'api_error' at once, never a retry storm.
 * - Before each try a row is reserved in ai_calls (rule 13, S26, D-64). A
 *   refused reservation gives reason 'daily_cap' (this pupil's 120) or
 *   'global_cap' (the admin's cap), with no call. A reservation that fails is
 *   refused too ('api_error'): never a model call that was not counted.
 * - Every attempt is returned for the ai_calls log (rule 9). The caller
 *   never logs the key or a name.
 */

export const AI_BUDGET_MS = 20_000;
/** The phone waits a little longer than the server, so a server fallback arrives first. */
export const AI_CLIENT_WAIT_MS = 22_000;
export const RETRY_REMINDER = 'Reply with only the JSON object in the shape given. No other text.';
const LOGGED_TEXT_MAX = 2_000;

/** What one model call gave back, before parsing. `model` is what goes in ai_calls.model. */
export type RawReply =
  | { kind: 'text'; text: string; finished: boolean; model: string; meta?: Record<string, unknown> }
  | { kind: 'api_error'; status: number | null; model: string; message?: string | null }
  | { kind: 'timeout'; model: string }
  | { kind: 'error'; model: string };

/** callId: the ai_calls row reserved for this try (S26), when the job reserves. */
export type AttemptLog = { try: number; model: string; ok: boolean; ms: number; logged: Record<string, unknown>; callId?: number };

export type CapReason = 'daily_cap' | 'global_cap';
export type FallbackReason = 'bad_output' | 'timeout' | 'api_error' | CapReason;

/** What reserve_ai_call answered: a counted row for this try, or a cap. */
export type Reservation = { ok: true; id: number } | { ok: false; reason: CapReason };

export type JobResult<T> =
  | { ok: true; output: T; model: string; attempts: AttemptLog[] }
  | { fallback: true; reason: FallbackReason; attempts: AttemptLog[] };

export type AiJob<T> = {
  userMessage: string;
  /** One model call with at most remainingMs. Should not throw; a throw counts as a network error. */
  ask: (message: string, remainingMs: number) => Promise<RawReply>;
  /** The model's text as the job's output, or null (zod, rule 3). */
  parse: (text: string) => T | null;
  /** Optional clean-up of a parsed output, with anything worth logging (dropped codes). */
  clean?: (output: T) => { output: T; logged?: Record<string, unknown> };
  /** Rule 13 (S26): reserve a counted row before try i (0 or 1). A throw refuses the try. */
  reserve?: (i: number) => Promise<Reservation>;
  budgetMs?: number;
  now?: () => number;
};

const MAX_TRIES = 2;

export async function runAiJob<T>(job: AiJob<T>): Promise<JobResult<T>> {
  const now = job.now ?? Date.now;
  const budget = job.budgetMs ?? AI_BUDGET_MS;
  const start = now();
  const attempts: AttemptLog[] = [];
  const fallback = (reason: FallbackReason): JobResult<T> => ({ fallback: true, reason, attempts });

  for (let i = 0; i < MAX_TRIES; i++) {
    if (budget - (now() - start) <= 0) return fallback('timeout');
    let callId: number | undefined;
    if (job.reserve) {
      let r: Reservation;
      try {
        r = await job.reserve(i);
      } catch {
        return fallback('api_error');
      }
      if (!r.ok) return fallback(r.reason);
      callId = r.id;
      if (budget - (now() - start) <= 0) {
        // Reserved but no time left to ask: the row is still closed in the log.
        attempts.push({ try: i + 1, model: 'none', ok: false, ms: 0, logged: { error: 'timeout' }, callId });
        return fallback('timeout');
      }
    }
    const remaining = budget - (now() - start);

    const message = i === 0 ? job.userMessage : `${job.userMessage}\n\n${RETRY_REMINDER}`;
    const t0 = now();
    let reply: RawReply;
    try {
      reply = await job.ask(message, remaining);
    } catch {
      reply = { kind: 'error', model: 'unknown' };
    }
    const ms = now() - t0;
    const log = (ok: boolean, logged: Record<string, unknown>) => attempts.push({ try: i + 1, model: reply.model, ok, ms, logged, ...(callId === undefined ? {} : { callId }) });

    if (reply.kind === 'timeout') {
      log(false, { error: 'timeout' });
      return fallback('timeout');
    }
    if (reply.kind === 'api_error') {
      log(false, { error: 'api_error', status: reply.status, message: reply.message ?? null });
      return fallback('api_error');
    }
    if (reply.kind === 'error') {
      log(false, { error: 'network' });
      return fallback('api_error');
    }

    const parsed = reply.finished ? job.parse(reply.text) : null;
    if (parsed !== null) {
      const cleaned = job.clean ? job.clean(parsed) : { output: parsed };
      log(true, { result: cleaned.output, ...(reply.meta ?? {}), ...(cleaned.logged ?? {}) });
      return { ok: true, output: cleaned.output, model: reply.model, attempts };
    }
    log(false, { error: 'bad_output', text: reply.text.slice(0, LOGGED_TEXT_MAX), ...(reply.meta ?? {}) });
  }
  return fallback('bad_output');
}

type OpenRouterBody = {
  choices?: { message?: { content?: unknown }; finish_reason?: string | null }[];
  usage?: unknown;
  error?: { code?: unknown; message?: unknown };
} | null;

/** An OpenRouter chat completion reply as a RawReply. Any HTTP error is an api_error; no choices is empty text. */
export function classifyOpenRouter(status: number, body: unknown, model: string): RawReply {
  const b = (typeof body === 'object' ? body : null) as OpenRouterBody;
  if (status < 200 || status >= 300) {
    const message = typeof b?.error?.message === 'string' ? b.error.message.slice(0, 300) : null;
    return { kind: 'api_error', status, model, message };
  }
  const choice = b?.choices?.[0];
  const content = choice?.message?.content;
  const meta: Record<string, unknown> = { finish_reason: choice?.finish_reason ?? null };
  if (b?.usage !== undefined) meta.usage = b.usage;
  return {
    kind: 'text',
    text: typeof content === 'string' ? content : '',
    finished: choice?.finish_reason === 'stop',
    model,
    meta,
  };
}

/** The promise's value, or `late` when it takes longer than ms or fails. Never throws (rule 5). */
export function withDeadline<T>(promise: Promise<T>, ms: number, late: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(late), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(late);
      },
    );
  });
}
