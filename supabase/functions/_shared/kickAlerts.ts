/**
 * Asks alert-admin to send the safeguarding email now (runbook S27, D-65),
 * without making the pupil wait: the call runs after the reply, through the
 * Edge Runtime's waitUntil. If it fails, pg_cron's run within the minute
 * sends it instead.
 */
export function kickAlerts(url: string, serviceKey: string): void {
  const call = fetch(`${url}/functions/v1/alert-admin`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
    .then((r) => r.body?.cancel())
    .catch(() => console.error(JSON.stringify({ outcome: 'alert_kick_failed' })));
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  runtime?.waitUntil?.(call);
}
