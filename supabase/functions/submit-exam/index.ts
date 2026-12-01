/**
 * submit-exam: hands in a pupil's paper and marks the objective answers
 * (runbook S29 items 7, 8 and 10; specs/prd.md FR-29 and FR-30; D-28, D-67).
 *
 * POST { pupil_id, attempt_id, auto } with the pupil's own session.
 *   200 { ok: true }        handed in (or already handed in: a second call changes nothing)
 *   403 forbidden           not this pupil's paper, or no consent
 *   400 bad_input, 401, 500
 *
 * The paper is closed first, so no answer can be saved while it is marked.
 * submitted_at is the moment time ran out when that was earlier than now (a
 * paper handed in late because the phone was offline keeps its true time).
 * Objective answers are marked with src/domain/scoring.ts against the key,
 * which never leaves the server. Marking is repeated on a second call for any
 * answer still unmarked, so a call that failed half way is put right by the next.
 *
 * S30 (D-68): then the total is worked out (recompute_exam_total), the reply
 * goes, and the theory answers are marked in the background (waitUntil), so
 * the phone never waits for the AI. If that run dies, pg_cron's sweep calls
 * ai-mark-theory within a few minutes.
 *
 * S38 (D-76): a paper started offline also sends handed_in_at, the phone's
 * time. It counts only for a paper marked started_offline, clamped by
 * offlineHandInAt (src/domain/examOffline.ts): not before the start, not
 * after the time ran out, not after now.
 *
 * BL-17 (D-80): steps 2 and 3 live in _shared/markHandedIn.ts, shared with
 * close-abandoned-exams.
 */
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { markHandedIn } from '../_shared/markHandedIn.ts';
import { checkPupil, CORS, jsonReply, keyFromEnv } from '../_shared/pupilSession.ts';
import { offlineHandInAt } from '../../../src/domain/examOffline.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

const inputSchema = z.strictObject({
  pupil_id: z.uuid(),
  attempt_id: z.uuid(),
  auto: z.boolean(),
  handed_in_at: z.iso.datetime({ offset: true }).optional(),
});

Deno.serve(async (req) => {
  const started = Date.now();
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return jsonReply(405, { error: 'bad_input' }, 'bad_method', started);
  let input: z.infer<typeof inputSchema>;
  try {
    input = inputSchema.parse(await req.json());
  } catch {
    return jsonReply(400, { error: 'bad_input' }, 'bad_input', started);
  }
  try {
    if (!url || !serviceKey) throw new Error('function is not configured');
    const who = await checkPupil(admin, req, input.pupil_id);
    if (!who.ok) return jsonReply(who.status, { error: 'forbidden' }, who.outcome, started);
    const pupilId = who.pupilId;

    const attempt = await admin
      .from('exam_attempts')
      .select('id, pupil_id, paper_id, started_at, duration_seconds, submitted_at, started_offline')
      .eq('id', input.attempt_id)
      .maybeSingle();
    if (attempt.error) throw new Error('attempt lookup failed');
    if (!attempt.data || attempt.data.pupil_id !== pupilId) return jsonReply(403, { error: 'forbidden' }, 'not_their_paper', started, pupilId);

    // 1. Close the paper (once). After this, save_exam_answer refuses.
    let outcome = 'already_handed_in';
    if (!attempt.data.submitted_at) {
      const at = offlineHandInAt({
        phoneHandedInAt: attempt.data.started_offline ? (input.handed_in_at ?? null) : null,
        startedAt: attempt.data.started_at,
        durationSeconds: attempt.data.duration_seconds,
        now: Date.now(),
      });
      const closed = await admin
        .from('exam_attempts')
        .update({ submitted_at: at, auto_submitted: input.auto, status: 'submitted' })
        .eq('id', input.attempt_id)
        .is('submitted_at', null)
        .select('id');
      if (closed.error) throw new Error('could not hand in the paper');
      if (closed.data.length > 0) outcome = input.auto ? 'handed_in_auto' : 'handed_in';
    }

    // 2 and 3. Objective marks, the total, then theory marking after the reply (S30). Shared with close-abandoned-exams (BL-17).
    const { theory: marking } = await markHandedIn(admin, input.attempt_id, attempt.data.paper_id as string, url, serviceKey);
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(marking);
    else await marking;
    return jsonReply(200, { ok: true }, outcome, started, pupilId);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return jsonReply(500, { error: 'server' }, 'server_error', started);
  }
});
