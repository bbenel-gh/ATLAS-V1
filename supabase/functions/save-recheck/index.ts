/**
 * save-recheck: saves one re-check answer and, after the last item, the
 * outcome (runbook S33 items 2 to 5; specs/prd.md FR-35; D-71).
 *
 * POST saveRecheckInputSchema (src/domain/recheck.ts) with the pupil's own session.
 *   200 { ok: true, duplicate?, judged, complete, passed? }   passed only once complete; never a score
 *   400 bad_input   (bad shape, unknown item, not this topic, a fake tap)
 *   401, 403        (no session, not this pupil, no consent)
 *   409 not_due     (no open re-check for this topic)
 *   500 server
 *
 * The only writer of recheck_answers. The verdicts are decided here by
 * resolveAttempt from the ai-check result kept for this answer id and the
 * taps (the phone never sends a verdict); the first answer to an item
 * stands. Once every item of the sitting has an answer, recheckSitting
 * decides pass or miss and finish_recheck writes it on the mastery row.
 */
import { createClient } from '@supabase/supabase-js';

import { checkPupil, CORS, jsonReply, keyFromEnv } from '../_shared/pupilSession.ts';
import type { CheckResult } from '../../../src/domain/aiSchemas.ts';
import { checkMatchesAttempt, resolveAttempt, toInputMode } from '../../../src/domain/attempt.ts';
import type { CheckItem } from '../../../src/domain/check.ts';
import { recheckSitting, saveRecheckInputSchema } from '../../../src/domain/recheck.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

Deno.serve(async (req) => {
  const started = Date.now();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return jsonReply(405, { error: 'bad_input' }, 'bad_method', started);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonReply(400, { error: 'bad_input' }, 'bad_json', started);
  }
  const parsed = saveRecheckInputSchema.safeParse(body);
  if (!parsed.success) return jsonReply(400, { error: 'bad_input' }, 'bad_input', started);
  const input = parsed.data;

  try {
    if (!url || !serviceKey) throw new Error('function is not configured');
    const who = await checkPupil(admin, req, input.pupil_id);
    if (!who.ok) return jsonReply(who.status, { error: 'forbidden' }, who.outcome, started);
    const pupilId = who.pupilId;

    const topic = await admin.from('topics').select('id, code').eq('code', input.topic_code).maybeSingle();
    if (topic.error) throw new Error('topic lookup failed');
    if (!topic.data) return jsonReply(400, { error: 'bad_input' }, 'unknown_topic', started, pupilId);
    const topicId = topic.data.id as string;

    // Every item of this topic's re-check, from the database, never from the phone.
    const itemsRead = await admin
      .from('recheck_items')
      .select('id, topic_id, segment_id, question, accepted_answers, tap_options, reason_options, reference_reasoning')
      .eq('topic_id', topicId);
    if (itemsRead.error) throw new Error('re-check items lookup failed');
    const items = itemsRead.data;
    const row = items.find((i) => i.id === input.item_id);
    if (!row) return jsonReply(400, { error: 'bad_input' }, 'unknown_item', started, pupilId);
    const segs = await admin.from('segments').select('id, code, topic_id').eq('topic_id', topicId);
    if (segs.error) throw new Error('segment lookup failed');
    const codeOf = new Map(segs.data.map((s) => [s.id as string, s.code as string]));

    // The open sitting: an achieved mastery row with no result yet.
    const m = await admin
      .from('mastery')
      .select('id, pupil_id, topic_id, status, recheck_due_at, recheck_result')
      .eq('pupil_id', pupilId)
      .eq('topic_id', topicId)
      .maybeSingle();
    if (m.error) throw new Error('mastery lookup failed');
    const open = !!m.data && m.data.status === 'achieved' && m.data.recheck_result === null && m.data.recheck_due_at !== null;

    // A resend: answer from the saved row, change nothing.
    const existing = await admin
      .from('recheck_answers')
      .select('id, pupil_id, answer_verdict, reasoning_verdict')
      .eq('id', input.answer_id)
      .maybeSingle();
    if (existing.error) throw new Error('answer lookup failed');
    if (existing.data) {
      if (existing.data.pupil_id !== pupilId) return jsonReply(409, { error: 'not_due' }, 'id_taken', started, pupilId);
      const judged = existing.data.answer_verdict !== null && existing.data.reasoning_verdict !== null;
      return jsonReply(200, { ok: true, duplicate: true, judged, complete: !open }, 'duplicate', started, pupilId);
    }
    if (!open || !m.data) return jsonReply(409, { error: 'not_due' }, 'not_due', started, pupilId);
    const masteryId = m.data.id as string;
    const dueAt = m.data.recheck_due_at as string;
    if (new Date(dueAt).getTime() > Date.now()) return jsonReply(409, { error: 'not_due' }, 'not_due_yet', started, pupilId);

    // The latest check ai-check kept for this answer id, if it matches what is being saved.
    const kept = await admin
      .from('check_results')
      .select('answer_text, answer_mode, reason_text, reason_mode, result, flag_id')
      .eq('attempt_id', input.answer_id)
      .eq('pupil_id', pupilId)
      .eq('recheck_item_id', row.id)
      .order('created_at', { ascending: false })
      .limit(1);
    if (kept.error) throw new Error('check lookup failed');
    const latest = kept.data[0];
    const texts = { answerText: input.answer_text, answerMode: input.answer_mode, reasonText: input.reason_text, reasonMode: input.reason_mode };
    const matches =
      latest !== undefined &&
      checkMatchesAttempt(
        { answerText: latest.answer_text, answerMode: latest.answer_mode, reasonText: latest.reason_text, reasonMode: latest.reason_mode },
        texts,
      );
    const check = matches ? (latest.result as CheckResult) : null;
    const item: CheckItem = {
      question: row.question,
      acceptedAnswers: row.accepted_answers,
      tapOptions: asStrings(row.tap_options),
      reasonOptions: (Array.isArray(row.reason_options) ? row.reason_options : []).flatMap((o) => {
        const r = o as { text?: unknown; code?: unknown };
        return typeof r.text === 'string' ? [{ text: r.text, code: typeof r.code === 'string' ? r.code : null }] : [];
      }),
      referenceReasoning: row.reference_reasoning,
    };
    const verdict = resolveAttempt({ ...texts, item, check, tapAnswer: input.tap_answer, tapReason: input.tap_reason });
    if (!verdict.ok) return jsonReply(400, { error: 'bad_input' }, 'bad_tap', started, pupilId);
    // Rule 14: a safeguarding answer is not saved as an answer; the phone asks the same item again.
    if (verdict.safeguarding) return jsonReply(200, { ok: true, judged: false, complete: false }, 'safeguarding_not_saved', started, pupilId);

    const insert = await admin.from('recheck_answers').insert({
      id: input.answer_id,
      pupil_id: pupilId,
      mastery_id: masteryId,
      due_at: dueAt,
      recheck_item_id: row.id,
      segment_id: row.segment_id,
      answer: input.answer_text,
      input_mode: toInputMode(input.answer_mode),
      reason: input.reason_text,
      reason_input_mode: toInputMode(input.reason_mode),
      sure: input.sure,
      time_taken_ms: input.time_taken_ms,
      answer_verdict: verdict.answerVerdict,
      reasoning_verdict: verdict.reasoningVerdict,
      misconception_codes: verdict.codes,
      read_back: check?.readBack ?? null,
      read_back_confirmed: input.read_back_confirmed,
      ai_fallback: verdict.aiFallback,
      tap_answer: input.tap_answer,
      tap_reason: input.tap_reason,
      client_created_at: input.client_created_at,
    });
    // 23505: a send at the same moment saved this id, or this item already has its answer (the first stands).
    if (insert.error && insert.error.code !== '23505') throw new Error(`answer insert failed: ${insert.error.code}`);

    const answers = await admin
      .from('recheck_answers')
      .select('recheck_item_id, segment_id, answer_verdict, reasoning_verdict, created_at')
      .eq('mastery_id', masteryId)
      .eq('due_at', dueAt)
      .order('created_at', { ascending: true });
    if (answers.error) throw new Error('answers lookup failed');
    const sitting = recheckSitting(
      items.map((i) => i.id as string),
      answers.data.map((a) => ({
        itemId: a.recheck_item_id as string,
        segmentCode: codeOf.get(a.segment_id as string) ?? '',
        answerCorrect: a.answer_verdict === 'yes',
        reasoningSound: a.reasoning_verdict === 'yes',
      })),
    );
    if (!sitting.complete) {
      return jsonReply(200, { ok: true, judged: verdict.judged, complete: false }, insert.error ? 'item_answered_before' : 'saved', started, pupilId);
    }
    const done = await admin.rpc('finish_recheck', {
      p_mastery_id: masteryId,
      p_due_at: dueAt,
      p_passed: sitting.passed,
      p_missed_segment_codes: sitting.missedSegmentCodes,
    });
    if (done.error) throw new Error('could not finish the re-check');
    return jsonReply(200, { ok: true, judged: verdict.judged, complete: true, passed: sitting.passed }, sitting.passed ? 'passed' : 'missed', started, pupilId);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return jsonReply(500, { error: 'server' }, 'server_error', started);
  }
});
