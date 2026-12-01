/**
 * close-abandoned-exams (BL-17, D-80).
 *
 * POST {}  hands in up to 20 open papers 7 days past their time
 *          (src/domain/examAbandoned.ts), automatically, at the moment the
 *          time ran out, then marks them as submit-exam does
 *          (_shared/markHandedIn.ts).
 *          Also marks papers already handed in whose objective answers are
 *          still unmarked (a hand-in that failed half way).
 *   200 { ok: true, found, handed_in, marked, failed }
 *   401 not the service role key nor the cron secret; 400 bad_input; 500
 *
 * Never called by a phone. pg_cron calls it through kick_abandoned_exams()
 * (migration *_close_abandoned_exams.sql) with the alert secret (S27).
 * A pupil who signs in again never needs it: the phone hands in an open
 * paper whose time is up (S29). This is for the pupil who never returns.
 */
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { markHandedIn } from '../_shared/markHandedIn.ts';
import { jsonReply, keyFromEnv } from '../_shared/pupilSession.ts';
import { isAbandoned } from '../../../src/domain/examAbandoned.ts';
import { offlineHandInAt } from '../../../src/domain/examOffline.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

const inputSchema = z.strictObject({});

async function allowed(req: Request): Promise<boolean> {
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (serviceKey && bearer === serviceKey) return true;
  const cron = req.headers.get('x-atlas-cron') ?? '';
  if (!cron) return false;
  const { data, error } = await admin.rpc('alert_cron_secret_ok', { p_secret: cron });
  return !error && data === true;
}

type Open = { id: string; paper_id: string; started_at: string; duration_seconds: number; submitted_at: string | null };

Deno.serve(async (req) => {
  const started = Date.now();
  if (req.method !== 'POST') return jsonReply(405, { error: 'bad_input' }, 'bad_method', started);
  try {
    if (!url || !serviceKey) throw new Error('function is not configured');
    if (!(await allowed(req))) return jsonReply(401, { error: 'unauthorised' }, 'unauthorised', started);
    try {
      inputSchema.parse(await req.json());
    } catch {
      return jsonReply(400, { error: 'bad_input' }, 'bad_input', started);
    }
    const due = await admin.rpc('abandoned_exam_papers', { p_limit: 20 });
    if (due.error) throw new Error('abandoned_exam_papers failed');
    const now = Date.now();
    const rows = (due.data ?? []) as Open[];
    let handedIn = 0;
    let marked = 0;
    let failed = 0;
    for (const p of rows) {
      try {
        if (p.submitted_at === null) {
          // The database picks with the same 7 days; the domain rule has the last word.
          if (!isAbandoned({ startedAt: p.started_at, durationSeconds: p.duration_seconds, submittedAt: null }, now)) continue;
          const at = offlineHandInAt({ phoneHandedInAt: null, startedAt: p.started_at, durationSeconds: p.duration_seconds, now });
          const closed = await admin
            .from('exam_attempts')
            .update({ submitted_at: at, auto_submitted: true, status: 'submitted' })
            .eq('id', p.id)
            .is('submitted_at', null)
            .select('id');
          if (closed.error) throw new Error('could not hand in the paper');
          if (closed.data.length === 0) continue; // the phone came back first
          handedIn += 1;
        } else {
          marked += 1; // handed in already, objective answers left unmarked
        }
        const { theory } = await markHandedIn(admin, p.id, p.paper_id, url, serviceKey);
        await theory;
      } catch (e) {
        failed += 1;
        console.error(JSON.stringify({ outcome: 'close_failed', reason: e instanceof Error ? e.message : 'unknown' }));
      }
    }
    return jsonReply(200, { ok: true, found: rows.length, handed_in: handedIn, marked, failed }, failed > 0 ? 'closed_some_failed' : 'closed', started);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return jsonReply(500, { error: 'server' }, 'server_error', started);
  }
});
