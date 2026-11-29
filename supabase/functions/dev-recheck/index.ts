/**
 * dev-recheck: "Make re-check due now" for the signed-in test pupil (runbook
 * S33 item 6; D-71). Dev only: refused unless ATLAS_DEV_FORCE is "true",
 * which is set on atlas-dev only and never on production (as S24, D-59).
 *
 * POST {} with the pupil's own session.
 *   200 { ok: true, changed }   achieved mastery rows with no result, now due
 *   401, 403                    no session, not a pupil, or dev tools off here
 */
import { createClient } from '@supabase/supabase-js';

import { checkPupil, CORS, jsonReply, keyFromEnv } from '../_shared/pupilSession.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const allowDev = Deno.env.get('ATLAS_DEV_FORCE') === 'true';

Deno.serve(async (req) => {
  const started = Date.now();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return jsonReply(405, { error: 'bad_input' }, 'bad_method', started);
  if (!allowDev) return jsonReply(403, { error: 'forbidden' }, 'dev_not_allowed', started);
  try {
    if (!url || !serviceKey) throw new Error('function is not configured');
    const who = await checkPupil(admin, req, null);
    if (!who.ok) return jsonReply(who.status, { error: 'forbidden' }, who.outcome, started);
    const changed = await admin.rpc('dev_make_recheck_due', { p_pupil_id: who.pupilId });
    if (changed.error) throw new Error('could not make the re-check due');
    return jsonReply(200, { ok: true, changed: changed.data }, 'made_due', started, who.pupilId);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return jsonReply(500, { error: 'server' }, 'server_error', started);
  }
});
