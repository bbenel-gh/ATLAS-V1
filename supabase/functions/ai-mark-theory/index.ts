/**
 * ai-mark-theory (runbook S30; specs/prd.md FR-30 and section 8; D-68).
 *
 * POST { attempt_id }  marks that handed-in paper's unmarked theory answers.
 * POST {}              the pg_cron sweep: up to 5 papers with an answer left unmarked.
 *   200 { ok: true, papers, claimed, saved, ai_calls, safeguarding, failed }
 *   401 not the service role key nor the cron secret; 400 bad_input; 500
 *
 * Never called by a phone. submit-exam marks in the background right after a
 * hand-in; this function is the second chance when that run died. The marking
 * itself is _shared/markTheory.ts.
 */
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { markTheoryAnswers } from '../_shared/markTheory.ts';
import { jsonReply, keyFromEnv } from '../_shared/pupilSession.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

const inputSchema = z.strictObject({ attempt_id: z.uuid().optional() });

async function allowed(req: Request): Promise<boolean> {
  const bearer = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (serviceKey && bearer === serviceKey) return true;
  const cron = req.headers.get('x-atlas-cron') ?? '';
  if (!cron) return false;
  const { data, error } = await admin.rpc('alert_cron_secret_ok', { p_secret: cron });
  return !error && data === true;
}

Deno.serve(async (req) => {
  const started = Date.now();
  if (req.method !== 'POST') return jsonReply(405, { error: 'bad_input' }, 'bad_method', started);
  try {
    if (!url || !serviceKey) throw new Error('function is not configured');
    if (!(await allowed(req))) return jsonReply(401, { error: 'unauthorised' }, 'unauthorised', started);
    let input: z.infer<typeof inputSchema>;
    try {
      input = inputSchema.parse(await req.json());
    } catch {
      return jsonReply(400, { error: 'bad_input' }, 'bad_input', started);
    }
    let papers: string[];
    if (input.attempt_id) {
      papers = [input.attempt_id];
    } else {
      const due = await admin.rpc('theory_marking_due', { p_limit: 5 });
      if (due.error) throw new Error('theory_marking_due failed');
      papers = ((due.data ?? []) as { attempt_id: string }[]).map((d) => d.attempt_id);
    }
    const total = { claimed: 0, saved: 0, ai_calls: 0, safeguarding: 0, failed: 0 };
    for (const id of papers) {
      const s = await markTheoryAnswers(admin, id, url, serviceKey);
      total.claimed += s.claimed;
      total.saved += s.saved;
      total.ai_calls += s.aiCalls;
      total.safeguarding += s.safeguarding;
      total.failed += s.failed;
    }
    return jsonReply(200, { ok: true, papers: papers.length, ...total }, total.failed > 0 ? 'marked_some_failed' : 'marked', started);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return jsonReply(500, { error: 'server' }, 'server_error', started);
  }
});
