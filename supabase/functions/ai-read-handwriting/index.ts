/**
 * ai-read-handwriting: reads a photo of a pupil's handwritten answer or
 * reason (runbook S40; specs/B12.md; specs/ai-prompts.md; D-78).
 *
 * POST { pupil_id, segment_code, question_id, field, image_base64, media_type }
 * with the pupil's own session in Authorization.
 *   { ok: true, text, confidence }   the words read; the pupil confirms or edits them before any check
 *   { unreadable: true }             the phone asks the pupil to type instead
 *   { safeguarding: true }           rule 14: the phone shows a neutral message; a flag goes to the admin
 *   { fallback: true }               no answer from the AI or a cap reached: the phone asks to type
 *   403 forbidden                    not this pupil, no consent, or the admin switch is off
 *   400 bad_input, 401, 500
 *
 * The photo is never kept: it is read from the request, sent to the model
 * and dropped. Not in Storage, not in a table, not in ai_calls (the log holds
 * the question, the box, the photo's size and its SHA-256, and the output).
 * Rules: the key is a secret (1), no name goes to the AI (2), zod with one
 * retry (3), every call logged (9), caps before every call (13), safeguarding
 * makes a flag (14). Through callAi like every AI job (S25, S26).
 */
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';

import { callAi } from '../_shared/callAi.ts';
import { kickAlerts } from '../_shared/kickAlerts.ts';
import { checkPupil, CORS, jsonReply, keyFromEnv } from '../_shared/pupilSession.ts';
import { pickProvider } from '../../../src/domain/aiProvider.ts';
import {
  base64Bytes,
  buildHandwritingUserMessage,
  HANDWRITING_MODEL,
  HANDWRITING_SYSTEM_PROMPT,
  handwritingInputSchema,
  type HandwritingOutput,
  type HandwritingReply,
  parseHandwritingOutput,
} from '../../../src/domain/handwriting.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const apiKey = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const openrouterKey = Deno.env.get('OPENROUTER_API_KEY') ?? '';
// The stand-in chain needs a model that reads images (D-78); OPENROUTER_VISION_MODELS when set.
const provider = pickProvider({
  anthropicKey: apiKey,
  openrouterKey,
  openrouterModels: Deno.env.get('OPENROUTER_VISION_MODELS') ?? Deno.env.get('OPENROUTER_MODELS'),
});
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const anthropic = provider.kind === 'anthropic' ? new Anthropic({ apiKey, maxRetries: 0 }) : null;

const reply = (status: number, body: HandwritingReply, outcome: string, started: number, pupilId?: string) =>
  jsonReply(status, body, outcome, started, pupilId);

async function sha256(b64: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(b64));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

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
  const parsed = handwritingInputSchema.safeParse(body);
  if (!parsed.success) return reply(400, { error: 'bad_input' }, 'bad_input', started);
  const input = parsed.data;

  try {
    if (!url || !serviceKey) throw new Error('function is not configured');
    const who = await checkPupil(admin, req, input.pupil_id);
    if (!who.ok) return reply(who.status, { error: 'forbidden' }, who.outcome, started);
    const pupilId = who.pupilId;

    // The admin switch (B12 is first to cut). Read here too, so a phone that missed the change cannot use it.
    const on = await admin.rpc('handwriting_enabled');
    if (on.error) throw new Error('switch lookup failed');
    if (on.data !== true) return reply(403, { error: 'forbidden' }, 'switch_off', started, pupilId);

    // The question comes from the database, never from the phone. Segment check items only, never tap-only.
    const item = await admin.from('check_items').select('id, segment_id, question, tap_only').eq('id', input.question_id).maybeSingle();
    if (item.error) throw new Error('check item lookup failed');
    if (!item.data) return reply(400, { error: 'bad_input' }, 'unknown_question', started, pupilId);
    if (item.data.tap_only) return reply(400, { error: 'bad_input' }, 'photo_on_tap_only', started, pupilId);
    const seg = await admin.from('segments').select('code').eq('id', item.data.segment_id).maybeSingle();
    if (seg.error) throw new Error('segment lookup failed');
    if (!seg.data || seg.data.code !== input.segment_code) return reply(400, { error: 'bad_input' }, 'wrong_segment', started, pupilId);

    const userMessage = buildHandwritingUserMessage(item.data.question, input.field);
    const job = await callAi<HandwritingOutput>({
      admin,
      job: 'handwriting',
      provider,
      anthropic,
      openrouterKey,
      model: HANDWRITING_MODEL,
      system: HANDWRITING_SYSTEM_PROMPT,
      userMessage,
      image: { mediaType: input.media_type, base64: input.image_base64 },
      // Rule 9 without the photo: what was asked, and which photo by size and hash only.
      loggedInput: {
        question: item.data.question,
        field: input.field,
        segment_code: input.segment_code,
        image_bytes: base64Bytes(input.image_base64),
        image_sha256: await sha256(input.image_base64),
      },
      pupilId,
      effort: 'low',
      maxTokens: 1000,
      parse: parseHandwritingOutput,
    });
    if ('fallback' in job) return reply(200, { fallback: true }, job.reason, started, pupilId);
    const out = job.output;

    if (out.safeguarding) {
      // Rule 14: no text back to the pupil; a flag, with the words kept for the admin (D-78).
      const flag = await admin
        .from('flags')
        .insert({ pupil_id: pupilId, kind: 'safeguarding', segment_id: item.data.segment_id, note: `Handwriting photo, part ${input.segment_code}, ${input.field}` })
        .select('id')
        .single();
      if (flag.error) throw new Error('could not create the safeguarding flag');
      const words = await admin.from('check_results').insert({
        attempt_id: crypto.randomUUID(),
        pupil_id: pupilId,
        check_item_id: item.data.id,
        answer_text: input.field === 'answer' ? out.text : '',
        answer_mode: 'photo',
        reason_text: input.field === 'reason' ? out.text : '',
        reason_mode: 'photo',
        result: { job: 'read_handwriting', safeguarding: true, model: job.model },
        flag_id: flag.data.id,
      });
      if (words.error) console.error(JSON.stringify({ outcome: 'words_not_kept', pupil_id: pupilId }));
      kickAlerts(url, serviceKey);
      return reply(200, { safeguarding: true }, 'safeguarding', started, pupilId);
    }
    if (!out.readable) return reply(200, { unreadable: true }, 'unreadable', started, pupilId);
    return reply(200, { ok: true, text: out.text, confidence: out.confidence }, 'read', started, pupilId);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return reply(500, { error: 'server' }, 'server_error', started);
  }
});
