/**
 * ai-check: judges a pupil's answer and reason for one segment try
 * (runbook S19; specs/prd.md FR-17; specs/ai-prompts.md ai-check; D-52).
 *
 * POST { pupil_id, segment_code, try_number, question_id, answer_text,
 *        answer_mode, reason_text, reason_mode } with the pupil's own session.
 *   { ok: true, result }            verdicts, codes, read-back, safeguarding (checkResultSchema)
 *   { ok: true, recorded: true }    with record_only (S27): checked and logged, a safeguarding flag and
 *                                   alert if needed, nothing kept for save-attempt
 *   { fallback: true, reason }      no verdict: "bad_output" (twice), "timeout", "api_error" (S25 wrapper)
 *                                   or "daily_cap" / "global_cap" (rule 13, S26); the app offers taps
 *   403 forbidden                   not this pupil, or no consent: nothing sent to the AI
 *   400 bad_input, 401, 500
 *
 * Rules kept here: key in Supabase secrets (1), only the question, references,
 * misconception list and the pupil's two texts go to the AI, never a name or
 * class (2), zod on every output with one retry (3), 20 s limit (5), every AI
 * call logged in ai_calls (9), caps before every call (13), a safeguarding
 * verdict makes a flag (14). Everything about the question is loaded from the
 * database, never taken from the phone. Two taps are judged here with no AI call.
 *
 * This function does not save the attempt: save-attempt does (S20). With an
 * attempt_id it keeps its result in check_results for save-attempt (D-54).
 *
 * S33 (D-71): with recheck: true the question is a re-check item, judged the
 * same way; its result is kept for save-recheck.
 */
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';

import { callAi, finishAiCall, reserveAiCall } from '../_shared/callAi.ts';
import { kickAlerts } from '../_shared/kickAlerts.ts';
import { parseCheckOutput, type CheckReply, type CheckResult } from '../../../src/domain/aiSchemas.ts';
import { pickProvider } from '../../../src/domain/aiProvider.ts';
import {
  buildCheckUserMessage,
  CHECK_MODEL,
  CHECK_SYSTEM_PROMPT,
  checkInputSchema,
  combineCheck,
  filterCodes,
  judgeTapAnswer,
  judgeTapReason,
  tapOnlyRefuses,
  tapReadBack,
  type CheckItem,
  type CheckSegment,
  type TapReason,
} from '../../../src/domain/check.ts';
import { forcedCheck } from '../../../src/domain/devForce.ts';
import type { Verdict } from '../../../src/domain/aiSchemas.ts';

function keyFromEnv(single: string, map: string): string {
  const direct = Deno.env.get(single);
  if (direct) return direct;
  try {
    const keys = JSON.parse(Deno.env.get(map) ?? '{}') as Record<string, string>;
    return keys.default ?? Object.values(keys)[0] ?? '';
  } catch {
    return '';
  }
}

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const openrouterKey = Deno.env.get('OPENROUTER_API_KEY') ?? '';
const provider = pickProvider({ anthropicKey: apiKey, openrouterKey, openrouterModels: Deno.env.get('OPENROUTER_MODELS') });

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
// The 20-second limit is per job, across both tries (S25, callAi).
const anthropic = provider.kind === 'anthropic' ? new Anthropic({ apiKey, maxRetries: 0 }) : null;

/** The model's answer for Claude structured outputs; parseCheckOutput still checks it. */
const OUTPUT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    answer_correct: { type: 'string', enum: ['yes', 'no', 'unsure'] },
    reasoning_sound: { type: 'string', enum: ['yes', 'no', 'unsure'] },
    misconception_codes: { type: 'array', items: { type: 'string' } },
    read_back: { type: 'string' },
    safeguarding: { type: 'boolean' },
  },
  required: ['answer_correct', 'reasoning_sound', 'misconception_codes', 'read_back', 'safeguarding'],
  additionalProperties: false,
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** Logs only the outcome, the pupil id and the time: never the pupil's words. */
function reply(status: number, body: CheckReply, outcome: string, started: number, pupilId?: string): Response {
  console.log(JSON.stringify({ outcome, pupil_id: pupilId ?? null, ms: Date.now() - started }));
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

/** S24 (D-59): forced verdicts for the path checklist. Set on atlas-dev only, never on production. */
const allowForce = Deno.env.get('ATLAS_DEV_FORCE') === 'true';

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

Deno.serve(async (req) => {
  const started = Date.now();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'bad_input' }, 'bad_method', started);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'bad_input' }, 'bad_json', started);
  }
  const parsed = checkInputSchema.safeParse(body);
  if (!parsed.success) return reply(400, { error: 'bad_input' }, 'bad_input', started);
  const input = parsed.data;
  if (input.force && !allowForce) return reply(403, { error: 'forbidden' }, 'force_not_allowed', started);

  try {
    if (!url || !serviceKey) throw new Error('function is not configured');

    // The caller must be this pupil (verify_jwt is off; the token is checked here, D-36).
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const user = token ? await admin.auth.getUser(token) : null;
    if (!user || user.error || !user.data.user) return reply(401, { error: 'forbidden' }, 'no_session', started);
    const pupil = await admin.from('pupils').select('id, status').eq('user_id', user.data.user.id).maybeSingle();
    if (pupil.error) throw new Error('pupil lookup failed');
    if (!pupil.data || pupil.data.id !== input.pupil_id || pupil.data.status !== 'active') {
      return reply(403, { error: 'forbidden' }, 'not_this_pupil', started);
    }
    const pupilId = pupil.data.id;

    const consent = await admin.from('consents').select('id').eq('pupil_id', pupilId).is('withdrawn_at', null).limit(1);
    if (consent.error) throw new Error('consent lookup failed');
    if (consent.data.length === 0) return reply(403, { error: 'forbidden' }, 'no_consent', started, pupilId);

    // Everything about the question comes from the database, never from the phone.
    // S33 (D-71): a re-check item comes from recheck_items; it is always try 1 and never tap-only.
    const row = input.recheck
      ? await admin
          .from('recheck_items')
          .select('id, segment_id, question, accepted_answers, tap_options, reason_options, reference_reasoning')
          .eq('id', input.question_id)
          .maybeSingle()
          .then((r) => ({ ...r, data: r.data ? { ...r.data, try_number: 1, tap_only: false } : null }))
      : await admin
          .from('check_items')
          .select('id, segment_id, try_number, question, accepted_answers, tap_options, reason_options, reference_reasoning, tap_only')
          .eq('id', input.question_id)
          .maybeSingle();
    if (row.error) throw new Error('check item lookup failed');
    if (row.data && tapOnlyRefuses(row.data.tap_only, input.answer_mode, input.reason_mode)) {
      // S27 (D-65): a tap-only question is never typed, so nothing goes to the AI.
      return reply(400, { error: 'bad_input' }, 'typed_on_tap_only', started, pupilId);
    }
    if (!row.data || row.data.try_number !== input.try_number) {
      return reply(400, { error: 'bad_input' }, 'unknown_question', started, pupilId);
    }
    const seg = await admin
      .from('segments')
      .select('id, code, reference_meaning, misconceptions')
      .eq('id', row.data.segment_id)
      .maybeSingle();
    if (seg.error) throw new Error('segment lookup failed');
    if (!seg.data || seg.data.code !== input.segment_code) {
      return reply(400, { error: 'bad_input' }, 'wrong_segment', started, pupilId);
    }

    const item: CheckItem = {
      question: row.data.question,
      acceptedAnswers: row.data.accepted_answers,
      tapOptions: asStrings(row.data.tap_options),
      reasonOptions: (Array.isArray(row.data.reason_options) ? row.data.reason_options : []).flatMap((o) => {
        const r = o as { text?: unknown; code?: unknown };
        return typeof r.text === 'string' ? [{ text: r.text, code: typeof r.code === 'string' ? r.code : null }] : [];
      }),
      referenceReasoning: row.data.reference_reasoning,
    };
    const segment: CheckSegment = {
      code: seg.data.code,
      referenceMeaning: seg.data.reference_meaning,
      misconceptions: (Array.isArray(seg.data.misconceptions) ? seg.data.misconceptions : []).flatMap((m) => {
        const x = m as { code?: unknown; text?: unknown };
        return typeof x.code === 'string' && typeof x.text === 'string' ? [{ code: x.code, text: x.text }] : [];
      }),
    };
    const segmentCodes = segment.misconceptions.map((m) => m.code);

    // Taps are judged without AI. A "tap" that is not one of the options is refused.
    let tapAnswer: Verdict | undefined;
    let tapReason: TapReason | undefined;
    if (input.answer_mode === 'tap') {
      const v = judgeTapAnswer(input.answer_text, item.tapOptions, item.acceptedAnswers);
      if (v === 'invalid') return reply(400, { error: 'bad_input' }, 'bad_tap_answer', started, pupilId);
      tapAnswer = v;
    }
    if (input.reason_mode === 'tap') {
      const v = judgeTapReason(input.reason_text, item.reasonOptions);
      if (v === 'invalid') return reply(400, { error: 'bad_input' }, 'bad_tap_reason', started, pupilId);
      tapReason = v;
    }
    // S20 (D-54): with an attempt id, the result is kept on the server so
    // save-attempt can decide the verdicts without trusting the phone.
    const checkItemId = row.data.id;
    // S27: a record-only check answers only that it was recorded.
    const answer = (result: CheckResult): CheckReply => (input.record_only ? { ok: true, recorded: true } : { ok: true, result });
    const keep = async (result: CheckResult, flagId: string | null) => {
      // S27: a record-only check (an answer checked later) never touches the saved attempt (D-56, D-65).
      if (!input.attempt_id || input.record_only) return;
      const kept = await admin.from('check_results').insert({
        attempt_id: input.attempt_id,
        pupil_id: pupilId,
        ...(input.recheck ? { recheck_item_id: checkItemId } : { check_item_id: checkItemId }),
        answer_text: input.answer_text,
        answer_mode: input.answer_mode,
        reason_text: input.reason_text,
        reason_mode: input.reason_mode,
        result,
        flag_id: flagId,
      });
      if (kept.error) throw new Error('could not keep the check result');
    };

    // Rule 14: a flag for the admin. The app shows only the neutral message (S21, S22). S27 adds the alert email.
    const raiseSafeguarding = async (): Promise<string> => {
      const flag = await admin
        .from('flags')
        .insert({
          pupil_id: pupilId,
          kind: 'safeguarding',
          segment_id: seg.data.id,
          note: input.recheck
            ? `Re-check answer, segment ${input.segment_code}, question ${input.question_id}`
            : `Check answer, segment ${input.segment_code}, try ${input.try_number}, question ${input.question_id}`,
        })
        .select('id')
        .single();
      if (flag.error) throw new Error('could not create the safeguarding flag');
      // S27: the email goes now; pg_cron sends it within the minute if this call fails.
      kickAlerts(url, serviceKey);
      return flag.data.id;
    };

    // S24 (D-59): a dev-forced result, no model call. Kept and flagged like a real check,
    // logged with model "dev-forced". The pupil's taps still decide their side.
    // S26: it counts as a call and is capped like one (the cap test uses it, D-64).
    if (input.force) {
      const forced = forcedCheck(input.force, { segmentCodes, answerText: input.answer_text, reasonText: input.reason_text });
      if (!forced) return reply(400, { error: 'bad_input' }, 'bad_force', started, pupilId);
      const reserved = await reserveAiCall(admin, {
        pupilId,
        job: 'check',
        model: 'dev-forced',
        input: {
          segment_code: input.segment_code,
          try_number: input.try_number,
          question_id: input.question_id,
          answer_mode: input.answer_mode,
          reason_mode: input.reason_mode,
          force: input.force,
        },
      });
      if (!reserved.ok) return reply(200, { fallback: true, reason: reserved.reason }, reserved.reason, started, pupilId);
      await finishAiCall(admin, { callId: reserved.id, model: 'dev-forced', output: forced, ok: true, ms: 0, job: 'check', pupilId });
      const result = combineCheck({ ai: forced, tapAnswer, tapReason });
      await keep(result, result.safeguarding ? await raiseSafeguarding() : null);
      return reply(200, answer(result), 'checked_forced', started, pupilId);
    }

    if (tapAnswer && tapReason) {
      const result = combineCheck({ ai: null, tapAnswer, tapReason, readBack: tapReadBack(input.answer_text, input.reason_text) });
      await keep(result, null);
      return reply(200, answer(result), 'tap_only', started, pupilId);
    }

    // Rule 2: the question, the references, the misconception list and the pupil's two texts only.
    const userMessage = buildCheckUserMessage(item, segment, input.answer_text, input.reason_text);
    const loggedInput = JSON.parse(userMessage) as Record<string, unknown>;

    // S25: one shared AI wrapper (callAi): one retry with a reminder of the shape, 20 seconds
    // across both tries, no retry on an API error, every attempt logged in ai_calls (rule 9).
    // S26: callAi reserves each try in the database first (rule 13).
    const job = await callAi<CheckResult>({
      admin,
      job: 'check',
      provider,
      anthropic,
      openrouterKey,
      model: CHECK_MODEL,
      system: CHECK_SYSTEM_PROMPT,
      userMessage,
      loggedInput: {
        ...loggedInput,
        segment_code: input.segment_code,
        try_number: input.try_number,
        question_id: input.question_id,
        answer_mode: input.answer_mode,
        reason_mode: input.reason_mode,
      },
      pupilId,
      effort: 'low',
      maxTokens: 4000,
      jsonSchema: OUTPUT_JSON_SCHEMA,
      parse: parseCheckOutput,
      // Only this segment's codes go on; unknown ones are dropped and logged.
      clean: (out) => {
        const codes = filterCodes(out.misconceptionCodes, segmentCodes);
        if (codes.dropped.length > 0) console.log(JSON.stringify({ outcome: 'codes_dropped', pupil_id: pupilId, codes: codes.dropped }));
        return { output: { ...out, misconceptionCodes: codes.kept }, logged: { dropped_codes: codes.dropped } };
      },
    });
    if ('fallback' in job) {
      const outcome = job.reason === 'daily_cap' || job.reason === 'global_cap' ? job.reason : `ai_${job.reason}`;
      return reply(200, { fallback: true, reason: job.reason }, outcome, started, pupilId);
    }
    const ai = job.output;

    const result = combineCheck({ ai, tapAnswer, tapReason });

    await keep(result, result.safeguarding ? await raiseSafeguarding() : null);

    return reply(200, answer(result), result.safeguarding ? 'checked_safeguarding' : 'checked', started, pupilId);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return reply(500, { error: 'server' }, 'server_error', started);
  }
});
