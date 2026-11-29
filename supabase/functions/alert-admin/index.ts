/**
 * alert-admin: emails the admin about every safeguarding flag (runbook S27
 * item 1; CLAUDE.md rule 14; specs/prd.md section 10; D-65).
 *
 * POST {} with either the service role key (ai-check and ai-overview, right
 * after making a flag) or the x-atlas-cron secret (pg_cron, every minute).
 * Anyone else: 401. It claims the due alerts, sends one email each through
 * Resend to SAFEGUARDING_EMAIL, and records every try. A failure is retried at
 * 2, 5 and 10 minutes after the flag, then marked failed (src/domain/alert.ts).
 *
 * The email holds the time and the class name only: never a pupil's name or
 * words (rule 2). Secrets: RESEND_API_KEY, SAFEGUARDING_EMAIL, optional
 * ALERT_FROM (default onboarding@resend.dev, which Resend only delivers to the
 * account owner until a domain is verified). A missing secret is a failed try
 * ("not_configured"), so an alert is never lost quietly.
 */
import { createClient } from '@supabase/supabase-js';

import { jsonReply, keyFromEnv } from '../_shared/pupilSession.ts';
import { afterAlertFailure, alertEmail } from '../../../src/domain/alert.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = keyFromEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const resendKey = Deno.env.get('RESEND_API_KEY') ?? '';
const to = Deno.env.get('SAFEGUARDING_EMAIL') ?? '';
const from = Deno.env.get('ALERT_FROM') || 'ATLAS <onboarding@resend.dev>';
const SEND_TIMEOUT_MS = 10_000;

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

type Claimed = { alert_id: string; tries: number; flagged_at: string; class_name: string | null };

async function send(a: Claimed): Promise<string | null> {
  if (!resendKey || !to) return 'not_configured';
  const email = alertEmail({ flaggedAt: a.flagged_at, className: a.class_name });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SEND_TIMEOUT_MS);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject: email.subject, text: email.text }),
      signal: ctrl.signal,
    });
    await res.body?.cancel();
    return res.ok ? null : `http_${res.status}`;
  } catch (e) {
    return e instanceof DOMException && e.name === 'AbortError' ? 'timeout' : 'network';
  } finally {
    clearTimeout(timer);
  }
}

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
    if (!(await allowed(req))) return jsonReply(401, { error: 'forbidden' }, 'not_allowed', started);

    const claim = await admin.rpc('claim_safeguarding_alerts', { p_limit: 20 });
    if (claim.error) throw new Error('claim failed');
    const due = (claim.data ?? []) as Claimed[];
    let sent = 0;
    let failed = 0;
    for (const a of due) {
      const error = await send(a);
      const tries = a.tries + 1;
      const next = error ? afterAlertFailure({ tries, createdAt: a.flagged_at }) : null;
      const rec = await admin.rpc('record_safeguarding_alert', {
        p_alert_id: a.alert_id,
        p_status: error ? next!.status : 'sent',
        p_next_try_at: next && next.status === 'pending' ? next.nextTryAt : null,
        p_error: error,
      });
      if (rec.error) console.error(JSON.stringify({ outcome: 'record_failed', alert_id: a.alert_id }));
      if (error) {
        failed++;
        // Rule 2: the alert id, the try and the error code only.
        console.error(JSON.stringify({ outcome: 'alert_failed', alert_id: a.alert_id, try: tries, error, next: next?.status }));
      } else {
        sent++;
      }
    }
    return jsonReply(200, { ok: true, due: due.length, sent, failed }, 'alerts_run', started);
  } catch (e) {
    console.error(JSON.stringify({ outcome: 'server_error', reason: e instanceof Error ? e.message : 'unknown' }));
    return jsonReply(500, { error: 'server' }, 'server_error', started);
  }
});
